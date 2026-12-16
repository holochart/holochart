import { scanText } from './text.ts';
import { serveSource, type Input } from './worker-session.ts';

serveSource<Input & { format: 'csv' | 'tsv' | 'json' }>(
  ({ blob, format }, header, visit, progress) => scanText(blob, format, header, visit, progress),
);
