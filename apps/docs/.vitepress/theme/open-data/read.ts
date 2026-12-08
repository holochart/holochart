import type { AggregatePlan, AggregateResult } from './aggregate.ts';
import { fileFormat, type OpenTable } from './model.ts';
import type { WorkerResult } from './worker-session.ts';

export async function openFile(
  file: File,
  signal: AbortSignal,
  progress: (rows: number) => void,
  extensionRepo?: URL,
): Promise<OpenTable> {
  signal.throwIfAborted();
  const format = fileFormat(file.name);
  if (format === 'parquet') {
    const { readParquet } = await import('./parquet.ts');
    return readParquet(file, signal, extensionRepo);
  }
  return runWorker<OpenTable>(file, format, signal, progress);
}

export async function aggregateFile(
  file: File,
  plan: AggregatePlan,
  signal: AbortSignal,
  progress: (rows: number) => void,
  extensionRepo?: URL,
): Promise<AggregateResult> {
  signal.throwIfAborted();
  const format = fileFormat(file.name);
  if (format === 'parquet') {
    const { aggregateParquet } = await import('./parquet.ts');
    return aggregateParquet(file, plan, signal, extensionRepo);
  }
  return runWorker<AggregateResult>(file, format, signal, progress, plan);
}

function runWorker<T>(
  file: File,
  format: 'arrow' | 'csv' | 'tsv' | 'json',
  signal: AbortSignal,
  progress: (rows: number) => void,
  plan?: AggregatePlan,
): Promise<T> {
  const worker =
    format === 'arrow'
      ? new Worker(new URL('./arrow.worker.ts', import.meta.url), { type: 'module' })
      : new Worker(new URL('./text.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    const done = () => {
      worker.terminate();
      signal.removeEventListener('abort', abort);
    };
    const abort = () => {
      done();
      reject(signal.reason);
    };
    worker.onmessage = (event: MessageEvent<WorkerResult<T>>) => {
      const message = event.data;
      if ('progress' in message) {
        progress(message.progress);
        return;
      }
      done();
      if ('result' in message) resolve(message.result);
      else reject(new Error(message.error));
    };
    worker.onerror = (event) => {
      done();
      reject(new Error(event.message || 'The file worker stopped.'));
    };
    worker.onmessageerror = () => {
      done();
      reject(new Error('The file worker returned unreadable data.'));
    };
    signal.addEventListener('abort', abort, { once: true });
    worker.postMessage({ blob: file, format, plan });
  });
}

export async function fileFromUrl(
  input: string,
  signal: AbortSignal,
  nameHint = '',
): Promise<File> {
  const url = new URL(input);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Enter an HTTP or HTTPS file URL without credentials.');
  }
  const name = nameHint.trim() || decodeURIComponent(url.pathname.split('/').at(-1) ?? '');
  fileFormat(name);
  const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`The file server returned HTTP ${response.status}.`);
  return new File([await response.blob()], name);
}
