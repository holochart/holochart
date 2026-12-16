import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const SHARE_EVENTS = [
  'link-made',
  'published',
  'embed-load',
  'preview-serve',
  'attribution-click',
  'playground-open',
] as const;
export type ShareEvent = (typeof SHARE_EVENTS)[number];
type Counts = Partial<Record<ShareEvent, number>>;
type DailyCounts = Counts & { date: string };
export interface ShareStats {
  increment(events: readonly ShareEvent[], timestamp: number): Promise<void>;
  recent(timestamp: number): Promise<DailyCounts[]>;
}

const day = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10);

/** Single-process adapter. Stored rows contain only a UTC date and integer event totals. */
export function fileShareStats(directory: string): ShareStats {
  let tail = Promise.resolve();
  async function read(date: string): Promise<Counts> {
    try {
      return JSON.parse(await readFile(join(directory, `${date}.json`), 'utf8')) as Counts;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
      throw error;
    }
  }
  return {
    increment(events, timestamp) {
      const date = day(timestamp);
      const work = tail.then(async () => {
        const value = await read(date);
        for (const event of events) value[event] = (value[event] ?? 0) + 1;
        await mkdir(directory, { recursive: true, mode: 0o700 });
        const temporary = join(directory, `.${randomUUID()}.tmp`);
        try {
          await writeFile(temporary, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
          await rename(temporary, join(directory, `${date}.json`));
        } finally {
          await unlink(temporary).catch(() => undefined);
        }
      });
      tail = work.catch(() => undefined);
      return work;
    },
    async recent(timestamp) {
      await tail;
      const dates = Array.from({ length: 30 }, (_, i) => day(timestamp - (29 - i) * 86_400_000));
      return Promise.all(
        dates.map(async (date) => {
          const value = await read(date);
          return {
            date,
            ...Object.fromEntries(SHARE_EVENTS.map((event) => [event, value[event] ?? 0])),
          };
        }),
      );
    },
  };
}
