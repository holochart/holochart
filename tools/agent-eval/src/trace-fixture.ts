import type { Dataset, EvalTask, Family } from './tasks.ts';

type Scalar = string | number | boolean;
type Option = Scalar | Options | readonly Option[];
type Options = { readonly [key: string]: Option };

interface TraceFixture {
  readonly id: string;
  readonly family: Family;
  readonly request: string;
  readonly dataset: Dataset;
  readonly type: string;
  readonly columns: NonNullable<EvalTask['expect']['columns']>;
  readonly trace?: Options;
  readonly layout?: Options;
  readonly config?: Options;
  readonly insight?: EvalTask['expect']['insight'];
}

function optionPaths(
  value: Option | undefined,
  path: string,
  output: Record<string, Scalar>,
): void {
  if (typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) optionPaths(child, `${path}.${key}`, output);
  } else if (value !== undefined) output[path] = value;
}

/** Bind columns after collecting the figure options explicitly requested by the task. */
export function traceFixture({
  columns,
  type,
  trace,
  layout,
  config,
  insight,
  ...task
}: TraceFixture): EvalTask {
  const properties: Record<string, Scalar> = {};
  optionPaths(trace, 'data.0', properties);
  optionPaths(layout, 'layout', properties);
  optionPaths(config, 'config', properties);

  const data: Record<string, unknown> = { type, ...structuredClone(trace) };
  for (const [attribute, column] of Object.entries(columns)) {
    const parts = attribute.split('.');
    const key = parts.pop()!;
    let target = data;
    for (const [index, part] of parts.entries()) {
      const next = parts[index + 1] ?? key;
      target[part] ??= /^\d+$/.test(next) ? [] : {};
      target = target[part] as Record<string, unknown>;
    }
    target[key] = task.dataset.columns[column];
  }
  return {
    ...task,
    expect: { types: [type], columns, properties, ...(insight && { insight }) },
    reference: { data: [data], ...(layout && { layout }), ...(config && { config }) },
  };
}
