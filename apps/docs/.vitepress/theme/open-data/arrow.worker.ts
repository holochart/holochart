import { RecordBatchReader } from 'apache-arrow';
import { serveSource } from './worker-session.ts';

serveSource(async ({ blob }, header, visit, progress) => {
  // Read IPC in batches, so a wide Arrow stream never becomes a JS array of rows.
  const reader = await RecordBatchReader.from(blob.stream());
  let rows = 0;
  let found = false;
  for await (const batch of reader) {
    if (!found) {
      header(batch.schema.fields.map((field) => field.name));
      found = true;
    }
    const vectors = batch.schema.fields.map((field, i) => ({
      vector: batch.getChildAt(i),
      temporal: field.type.typeId === 8 || field.type.typeId === 10,
    }));
    for (let i = 0; i < batch.numRows; i++) {
      visit((c) => {
        const { vector, temporal } = vectors[c]!;
        const value: unknown = vector?.get(i);
        return temporal && typeof value === 'number' ? new Date(value) : value;
      });
    }
    rows += batch.numRows;
    progress(rows);
  }
  if (!found) throw new Error('The Arrow file has no record batches.');
});
