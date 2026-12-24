/** Version comparison shared by the site and its scripts. Safe in the browser: no Node imports. */

export interface ParsedVersion {
  /** `[major, minor, patch]`. */
  core: number[];
  /** Prerelease parts, e.g. `['alpha', 1]`. Empty for a stable version. */
  pre: (string | number)[];
}

/** The parts of a version, or `undefined` when the text is not one. */
export function parseVersion(version: string): ParsedVersion | undefined {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(version);
  if (!m) return undefined;
  const pre = (m[4] ?? '').split('.').filter((p) => p !== '');
  return {
    core: [Number(m[1]), Number(m[2]), Number(m[3])],
    pre: pre.map((p) => (/^\d+$/.test(p) ? Number(p) : p)),
  };
}

/** Semver precedence, newest first. Strings that are not versions sort last, by name. */
export function compareVersionsDesc(a: string, b: string): number {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  if (!va || !vb) return va ? -1 : vb ? 1 : a.localeCompare(b);
  for (let i = 0; i < 3; i++) {
    const d = (vb.core[i] as number) - (va.core[i] as number);
    if (d !== 0) return d;
  }
  // A version without a prerelease tag is newer than the same version with one.
  if (va.pre.length === 0 || vb.pre.length === 0) return va.pre.length - vb.pre.length;
  for (let i = 0; i < Math.max(va.pre.length, vb.pre.length); i++) {
    const pa = va.pre[i];
    const pb = vb.pre[i];
    if (pa === undefined) return 1;
    if (pb === undefined) return -1;
    if (pa === pb) continue;
    if (typeof pa === 'number' && typeof pb === 'number') return pb - pa;
    if (typeof pa === 'number') return 1;
    if (typeof pb === 'number') return -1;
    return pb.localeCompare(pa);
  }
  return 0;
}
