import { aggregateScan, type AggregatePlan, type AggregateResult, type Row } from './aggregate.ts';
import { Profile, type OpenTable } from './model.ts';

export type Input = { blob: Blob; plan?: AggregatePlan };
export type WorkerResult<T> = { progress: number } | { result: T } | { error: string };
type ScanSource<T> = (
  input: T,
  header: (names: readonly string[]) => void,
  visit: (row: Row) => void,
  progress: (rows: number) => void,
) => Promise<void>;

/** Profiling and aggregation use the same reader, so their interpretation of a source agrees. */
export function serveSource<T extends Input>(read: ScanSource<T>): void {
  self.addEventListener('message', (event: MessageEvent<T>) => {
    const input = event.data;
    const send = (message: WorkerResult<OpenTable | AggregateResult>) => self.postMessage(message);
    const started = performance.now();
    let reported = 0;
    let profile: Profile | undefined;
    const progress = (rows: number) => {
      if (rows < reported) reported = 0;
      if (rows - reported >= 25_000) {
        reported = rows;
        send({ progress: rows });
      }
    };
    const result = input.plan
      ? aggregateScan((visit) => read(input, () => {}, visit, progress), input.plan)
      : read(
          input,
          (names) => {
            profile = new Profile(names);
          },
          (row) => profile!.add(row),
          progress,
        ).then(() => {
          if (!profile) throw new Error('The file has no chartable rows.');
          return profile.finish(performance.now() - started);
        });
    void result.then(
      (value) => send({ result: value }),
      (error: unknown) => send({ error: error instanceof Error ? error.message : String(error) }),
    );
  });
}
