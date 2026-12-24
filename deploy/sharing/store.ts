import { randomUUID } from 'node:crypto';
import {
  link,
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises';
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
  /** Throws `StoreFullError` if a chart of this size can't be stored, before work is spent on it. */
  checkRoom?(bytes: number): Promise<void>;
}

/** The storage limit, or the disk itself, has no room for another chart. */
export class StoreFullError extends Error {}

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

/** File systems allocate whole blocks, so even a tombstone of a few bytes takes one. */
const BLOCK = 4096;
const onDisk = (bytes: number) => Math.ceil(bytes / BLOCK) * BLOCK;
const code = (error: unknown) => (error as NodeJS.ErrnoException).code;

interface Usage {
  total: number;
  readonly charts: Map<string, { bytes: number; expiresAt?: number | undefined }>;
}

/** `create` writes a record's times before its chart, so reading them doesn't read the chart. */
async function readExpiry(file: string): Promise<number | undefined> {
  const handle = await open(file);
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(128), 0, 128, 0);
    const head = buffer.toString('latin1', 0, bytesRead);
    if (head === JSON.stringify(GONE)) return undefined;
    const times = /^\{"kind":"live","createdAt":\d+,(?:"expiresAt":(\d+),)?/.exec(head);
    if (times) return times[1] === undefined ? undefined : Number(times[1]);
  } finally {
    await handle.close();
  }
  // Written before the times came first.
  const chart = JSON.parse(await readFile(file, 'utf8')) as StoredChart;
  return chart.kind === 'live' ? chart.expiresAt : undefined;
}

async function measure(directory: string): Promise<Usage> {
  const usage: Usage = { total: 0, charts: new Map() };
  const entries = await readdir(directory, { withFileTypes: true }).catch((error: unknown) => {
    if (code(error) === 'ENOENT') return [];
    throw error;
  });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const file = join(directory, entry.name);
    const bytes = onDisk((await stat(file)).size);
    usage.total += bytes;
    const id = entry.name.replace(/\.json$/, '');
    if (SHARE_ID.test(id)) usage.charts.set(id, { bytes, expiresAt: await readExpiry(file) });
  }
  return usage;
}

export interface FileShareStoreOptions {
  /** Refuse new charts once the records take this many bytes. No limit by default. */
  readonly maxBytes?: number | undefined;
  readonly now?: () => number;
}

/**
 * Durable reference adapter for one local filesystem. Records are private to the service. The
 * limit relies on this being the directory's only writer: usage is measured once, then counted.
 */
export function fileShareStore(
  directory: string,
  { maxBytes, now = Date.now }: FileShareStoreOptions = {},
): ShareStore {
  let measured: Promise<Usage> | undefined;

  function path(id: string) {
    if (!SHARE_ID.test(id)) throw new TypeError('Invalid chart id.');
    return join(directory, `${id}.json`);
  }

  async function stage(content: string) {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const temporary = join(directory, `.${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, content, { flag: 'wx', mode: 0o600 });
    } catch (error) {
      // A full disk leaves a partial file, which would keep the disk full.
      await unlink(temporary).catch(() => undefined);
      throw error;
    }
    return temporary;
  }

  /** What the records take up, or undefined when there is no limit to compare it with. */
  async function usage(): Promise<Usage | undefined> {
    if (maxBytes === undefined) return undefined;
    measured ??= measure(directory);
    try {
      return await measured;
    } catch (error) {
      measured = undefined;
      throw error;
    }
  }

  async function revoke(id: string) {
    const target = path(id);
    const used = await usage();
    const temporary = await stage(JSON.stringify(GONE));
    try {
      await rename(temporary, target);
    } finally {
      await unlink(temporary).catch((error: unknown) => {
        if (code(error) !== 'ENOENT') throw error;
      });
    }
    if (!used) return;
    used.total += BLOCK - (used.charts.get(id)?.bytes ?? 0);
    used.charts.set(id, { bytes: BLOCK });
  }

  /** Expired charts are otherwise removed only when someone opens them. */
  async function makeRoom(used: Usage, bytes: number) {
    const time = now();
    if (used.total + bytes > maxBytes!)
      for (const [id, { expiresAt }] of used.charts)
        if (expiresAt !== undefined && expiresAt <= time) await revoke(id);
    if (used.total + bytes > maxBytes!) throw new StoreFullError('The chart store is full.');
    // Reserved in the same step as the check, so charts published at once can't share the last room.
    used.total += bytes;
  }

  return {
    async read(id) {
      try {
        return JSON.parse(await readFile(path(id), 'utf8')) as StoredChart;
      } catch (error) {
        if (code(error) === 'ENOENT') return undefined;
        throw error;
      }
    },
    async checkRoom(bytes) {
      const used = await usage();
      if (!used) return;
      await makeRoom(used, onDisk(bytes));
      used.total -= onDisk(bytes);
    },
    async create(id, chart) {
      const target = path(id);
      const { kind, createdAt, expiresAt, ...rest } = chart;
      // readExpiry depends on this order.
      const content = JSON.stringify({ kind, createdAt, expiresAt, ...rest });
      const bytes = onDisk(Buffer.byteLength(content));
      const used = await usage();
      if (used) await makeRoom(used, bytes);
      let created = false;
      try {
        const temporary = await stage(content);
        try {
          // Unlike writing the destination directly, readers cannot see a partially written object.
          await link(temporary, target);
          created = true;
          used?.charts.set(id, { bytes, expiresAt });
        } finally {
          await unlink(temporary);
        }
      } catch (error) {
        if (code(error) === 'ENOSPC') throw new StoreFullError('The disk is full.');
        if (code(error) !== 'EEXIST') throw error;
      } finally {
        if (used && !created) used.total -= bytes;
      }
      return created;
    },
    revoke,
  };
}
