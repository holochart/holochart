/**
 * PL-M1: attribute a CPU profile's self time to source files and packages through the source
 * maps of the scripts it ran, so a page-load regression can be traced to the code that grew.
 * A profiled load is slower than a plain one (the sampler interrupts the main thread), so read
 * the shares, not the milliseconds.
 */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export interface SourceMapLike {
  sources: readonly string[];
  mappings: string;
}

/** Per generated line: `[generated column, source index]` pairs in column order (-1: unmapped). */
export type DecodedLines = readonly (readonly (readonly [number, number])[])[];

/** Decodes the `mappings` of a source map (version 3) to generated column and source index. */
export function decodeMappings(mappings: string): DecodedLines {
  return Array.from(decodeSourceMappings(mappings), (line) =>
    line.map(([column, source]): [number, number] => [column, source]),
  );
}

/** Stream the generated column, source index and original line of each mapped span. */
export function* decodeSourceMappings(mappings: string): Generator<[number, number, number][]> {
  let source = 0;
  let originalLine = 0;
  for (const line of mappings.split(';')) {
    const segments: [number, number, number][] = [];
    let column = 0;
    for (const segment of line ? line.split(',') : []) {
      const values: number[] = [];
      let value = 0;
      let shift = 0;
      for (const char of segment) {
        let digit = B64.indexOf(char);
        if (digit < 0) throw new Error(`Invalid source map segment: ${segment}`);
        const more = digit & 32;
        digit &= 31;
        value += digit << shift;
        if (more) shift += 5;
        else {
          values.push(value & 1 ? -(value >>> 1) : value >>> 1);
          value = 0;
          shift = 0;
        }
      }
      column += values[0] ?? 0;
      if (values.length > 1) {
        source += values[1]!;
        originalLine += values[2]!;
      }
      segments.push([column, values.length > 1 ? source : -1, originalLine]);
    }
    yield segments;
  }
}

/** The source file at a 0-based generated line and column, or undefined when unmapped. */
export function sourceAt(
  map: SourceMapLike,
  lines: DecodedLines,
  line: number,
  column: number,
): string | undefined {
  const segments = lines[line] ?? [];
  let lo = 0;
  let hi = segments.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid]![0] <= column) {
      best = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  const index = best < 0 ? -1 : segments[best]![1];
  return index < 0 ? undefined : map.sources[index];
}

/**
 * The package a source path belongs to: the npm package for `node_modules` paths, the workspace
 * package directory for `packages/<dir>/` and `../../<dir>/src/` paths, `holochart` for the
 * full bundle's own `../src/` files.
 */
export function packageOf(source: string): string {
  const normalized = source.replaceAll('\\', '/');
  const modules = normalized.lastIndexOf('node_modules/');
  if (modules >= 0) {
    const rest = normalized.slice(modules + 'node_modules/'.length).split('/');
    return rest[0]?.startsWith('@') ? `${rest[0]}/${rest[1]}` : (rest[0] ?? source);
  }
  const workspace = /(?:^|\/)packages\/([^/]+)\//.exec(normalized);
  if (workspace) return workspace[1]!;
  const relative = /^(?:\.\.\/)+([^/]+)\/(?:src|dist|generated)\//.exec(normalized);
  if (relative) return relative[1]!;
  if (/^(?:\.\.\/)?src\//.test(normalized)) return 'holochart';
  return normalized;
}

/** A source path without leading `../` and the pnpm store prefix, for reports. */
export function shortSource(source: string): string {
  const normalized = source.replaceAll('\\', '/');
  const modules = normalized.lastIndexOf('node_modules/');
  if (modules >= 0) return normalized.slice(modules + 'node_modules/'.length);
  return normalized.replace(/^(?:\.\.\/)+/, '').replace(/^.*?packages\//, '');
}

export interface CpuProfile {
  nodes: readonly {
    id: number;
    callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number };
  }[];
  samples?: readonly number[];
  timeDeltas?: readonly number[];
}

export interface Attribution {
  /** Total sampled time, ms. */
  totalMs: number;
  /** Self time per package, V8 pseudo-frame (`(program)`, `(idle)`, …) or unmapped script. */
  packages: Map<string, number>;
  /** Self time per source file. */
  files: Map<string, number>;
}

/**
 * Self time of a CPU profile per package and source file. `maps` gives the source map of each
 * script URL that has one; frames of other scripts count under their URL's file name.
 */
export function attribute(
  profile: CpuProfile,
  maps: ReadonlyMap<string, SourceMapLike>,
): Attribution {
  const decoded = new Map<string, DecodedLines>();
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const selfMs = new Map<number, number>();
  const samples = profile.samples ?? [];
  const deltas = profile.timeDeltas ?? [];
  // Each sample's time runs until the next sample.
  for (let i = 0; i < samples.length; i++) {
    const ms = (deltas[i + 1] ?? 0) / 1000;
    selfMs.set(samples[i]!, (selfMs.get(samples[i]!) ?? 0) + ms);
  }
  const packages = new Map<string, number>();
  const files = new Map<string, number>();
  let totalMs = 0;
  const add = (into: Map<string, number>, key: string, ms: number) =>
    into.set(key, (into.get(key) ?? 0) + ms);
  for (const [id, ms] of selfMs) {
    const frame = nodes.get(id)?.callFrame;
    if (!frame || ms <= 0) continue;
    totalMs += ms;
    const map = frame.url ? maps.get(frame.url) : undefined;
    if (map) {
      let lines = decoded.get(frame.url);
      if (!lines) decoded.set(frame.url, (lines = decodeMappings(map.mappings)));
      const source = sourceAt(map, lines, frame.lineNumber, frame.columnNumber);
      const file = source === undefined ? '(unmapped)' : shortSource(source);
      add(files, file, ms);
      add(packages, source === undefined ? '(unmapped)' : packageOf(source), ms);
    } else if (frame.url) {
      const file = frame.url.replace(/^[a-z]+:\/\/[^/]+\//, '').replace(/[?#].*$/, '');
      add(files, file, ms);
      add(packages, frame.url.startsWith('blob:') ? '(blob script)' : file, ms);
    } else {
      const name = frame.functionName || '(anonymous)';
      add(files, name, ms);
      add(packages, name.startsWith('(') ? name : '(native)', ms);
    }
  }
  return { totalMs, packages, files };
}

/** The `limit` largest entries of a map, largest first. */
export function top(values: ReadonlyMap<string, number>, limit: number): [string, number][] {
  return [...values].sort((a, b) => b[1] - a[1]).slice(0, limit);
}
