import { randomUUID } from 'node:crypto';
import { link, mkdir, mkdtemp, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SharePayload } from '../../packages/core/src/serialize/share.ts';

export interface PublishedChart {
  readonly kind: 'live';
  readonly payload: SharePayload;
  readonly deleteDigest: string;
  readonly createdAt: number;
  readonly expiresAt?: number;
  readonly preview?: string;
  readonly description?: string;
}

export type StoredChart = PublishedChart | { readonly kind: 'gone' };

/** Creation must be exclusive. Revocation replaces payload and preview with one tombstone. */
export interface ShareStore {
  read(id: string): Promise<StoredChart | undefined>;
  create(id: string, chart: PublishedChart): Promise<boolean>;
  revoke(id: string): Promise<void>;
}

export const SHARE_ID = /^[A-Za-z0-9_-]{43}$/;
const GONE = { kind: 'gone' } as const;

/** Fail at startup if the mounted directory cannot perform the adapter's atomic writes. */
export async function verifyShareVolume(directory: string, useHardLinks: boolean): Promise<void> {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const staging = await mkdtemp(join(directory, '.startup-'));
  try {
    const temporary = join(staging, 'temporary');
    const target = join(staging, 'record');
    await writeFile(temporary, 'probe', { flag: 'wx', mode: 0o600 });
    if (useHardLinks) {
      await link(temporary, target);
      await unlink(temporary);
      await writeFile(temporary, 'probe', { flag: 'wx', mode: 0o600 });
    }
    await rename(temporary, target);
    await readFile(target);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

/** Durable reference adapter for one local filesystem. Records are private to the service. */
export function fileShareStore(directory: string): ShareStore {
  function path(id: string) {
    if (!SHARE_ID.test(id)) throw new TypeError('Invalid chart id.');
    return join(directory, `${id}.json`);
  }

  async function stage(value: StoredChart) {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const temporary = join(directory, `.${randomUUID()}.tmp`);
    await writeFile(temporary, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
    return temporary;
  }

  return {
    async read(id) {
      try {
        return JSON.parse(await readFile(path(id), 'utf8')) as StoredChart;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
        throw error;
      }
    },
    async create(id, chart) {
      const target = path(id);
      const temporary = await stage(chart);
      try {
        // Unlike writing the destination directly, readers cannot see a partially written object.
        await link(temporary, target);
        return true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
        throw error;
      } finally {
        await unlink(temporary);
      }
    },
    async revoke(id) {
      const target = path(id);
      const temporary = await stage(GONE);
      try {
        await rename(temporary, target);
      } finally {
        await unlink(temporary).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
      }
    },
  };
}
