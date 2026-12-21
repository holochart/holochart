/**
 * Print the newest stable version of an npm package that is at most its `latest` tag and was
 * published at least `days` ago, for the `three (latest)` CI job:
 * `node tests/three/newest.ts three 7`.
 *
 * Exact, because pnpm keeps a locked version that satisfies a range (`>=0.186.0` tested 0.186.0
 * for weeks after 0.187.0 shipped). At least a week old, for pnpm's `minimumReleaseAge`
 * (ADR-016), which refuses a release from the same day. At most `latest`, because three has a
 * stray `1.58.1` from 2013.
 */
import { execFileSync } from 'node:child_process';

const [name, days = '7'] = process.argv.slice(2);
if (!name) throw new Error('usage: node tests/three/newest.ts <package> [days]');

/** `npm view … --json`; npm 11 wraps the object in an array. */
function view(field: string): Record<string, string> {
  const json = JSON.parse(
    execFileSync('npm', ['view', name!, field, '--json'], { encoding: 'utf8' }),
  ) as Record<string, string> | Record<string, string>[];
  return Array.isArray(json) ? (json[0] ?? {}) : json;
}

const parse = (v: string): number[] => v.split('.').map(Number);
const compare = (a: string, b: string): number => {
  const [x, y] = [parse(a), parse(b)];
  return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]!;
};

const latest = view('dist-tags')['latest'];
if (!latest) throw new Error(`${name} has no latest tag`);
const cutoff = Date.now() - Number(days) * 86_400_000;
const newest = Object.entries(view('time'))
  .filter(([v]) => /^\d+\.\d+\.\d+$/.test(v) && compare(v, latest) <= 0)
  .filter(([, t]) => Date.parse(t) <= cutoff)
  .map(([v]) => v)
  .sort(compare)
  .at(-1);
if (!newest) throw new Error(`no stable ${name} release up to ${latest} is ${days} days old`);
console.log(newest);
