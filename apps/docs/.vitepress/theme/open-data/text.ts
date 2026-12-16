import { fromCSV, parseCSVRecords } from '@mk7s/holochart-express';
import type { Row } from './aggregate.ts';
import { checkWidth, Profile, type OpenTable } from './model.ts';

const SMALL_TEXT = 2 * 1024 * 1024;
const MAX_JSON = 32 * 1024 * 1024;
const MAX_RECORD = 4 * 1024 * 1024;

function objectRow(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Feed complete records into Express's parser. The scanner retains only the incomplete tail. */
export async function streamDelimited(
  chunks: AsyncIterable<string> | Iterable<string>,
  delimiter: string,
  progress: (rows: number) => void = () => {},
): Promise<OpenTable> {
  const start = performance.now();
  const profile = await profileRows((header, visit) =>
    scanDelimited(chunks, delimiter, header, visit, progress),
  );
  return profile.finish(performance.now() - start);
}

type Header = (names: readonly string[]) => void;

async function scanDelimited(
  chunks: AsyncIterable<string> | Iterable<string>,
  delimiter: string,
  header: Header,
  visit: (row: Row) => void,
  progress: (rows: number) => void,
): Promise<void> {
  let pending = '';
  let read = 0;
  let quoted = false;
  let width: number | undefined;
  let count = 0;

  function accept(text: string) {
    for (const record of parseCSVRecords(text, delimiter)) {
      if (width === undefined) {
        width = record.length;
        checkWidth(width);
        header(record);
      } else {
        if (record.length > width)
          throw new Error(`Record ${count + 2} has more fields than the header.`);
        visit((i) => record[i]);
        count++;
      }
    }
  }

  for await (const chunk of chunks) {
    pending += chunk;
    let complete = 0;
    // Leave the last character unread until the next chunk, so CRLF is never cut in half.
    while (read < pending.length - 1) {
      const ch = pending[read++];
      if (ch === '"') quoted = !quoted;
      if (!quoted && (ch === '\n' || ch === '\r')) {
        if (ch === '\r' && pending[read] === '\n') read++;
        complete = read;
      }
    }
    if (complete) {
      accept(pending.slice(0, complete));
      pending = pending.slice(complete);
      read -= complete;
      progress(count);
    }
    if (pending.length > MAX_RECORD)
      throw new Error('A delimited record is too large or has an unclosed quote.');
  }
  if (pending) accept(pending);
  if (width === undefined) throw new Error('The file is empty.');
}

export async function profileRows(
  scan: (header: Header, visit: (row: Row) => void) => Promise<void>,
): Promise<Profile> {
  let profile: Profile | undefined;
  await scan(
    (names) => {
      profile = new Profile(names);
    },
    (row) => profile!.add(row),
  );
  if (!profile) throw new Error('The file has no chartable rows.');
  return profile;
}

export async function scanText(
  blob: Blob,
  format: 'csv' | 'tsv' | 'json',
  header: Header,
  visit: (row: Row) => void,
  progress: (rows: number) => void = () => {},
): Promise<void> {
  if (format === 'json') {
    if (blob.size > MAX_JSON)
      throw new Error('For JSON over 32 MiB, export as CSV, Arrow or Parquet.');
    const input: unknown = JSON.parse(await blob.text());
    if (!Array.isArray(input) || !input.length || !input.every(objectRow)) {
      throw new Error('JSON must be a non-empty array of record objects.');
    }
    const all = new Set<string>();
    for (const row of input)
      for (const name of Object.keys(row)) {
        all.add(name);
        checkWidth(all.size);
      }
    const names = [...all];
    header(names);
    for (const row of input) visit((i) => (Object.hasOwn(row, names[i]!) ? row[names[i]!] : null));
    return;
  }
  const delimiter = format === 'tsv' ? '\t' : ',';
  if (blob.size > SMALL_TEXT)
    return scanDelimited(
      blob.stream().pipeThrough(new TextDecoderStream()),
      delimiter,
      header,
      visit,
      progress,
    );
  const table = fromCSV(await blob.text(), { delimiter, typed: false });
  header(table.names);
  const columns = table.names.map((name) => table.column(name));
  for (let i = 0; i < table.length; i++) visit((c) => columns[c]![i]);
}

export async function readText(
  blob: Blob,
  format: 'csv' | 'tsv' | 'json',
  progress: (rows: number) => void,
): Promise<OpenTable> {
  const start = performance.now();
  const profile = await profileRows((header, visit) =>
    scanText(blob, format, header, visit, progress),
  );
  return profile.finish(performance.now() - start);
}
