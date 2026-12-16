/**
 * JSON Pointers (RFC 6901) for issue paths, and the subset of JSON Patch (RFC 6902) that issue
 * fixes use: `add`, `remove`, `replace` and `move` (backlogv3 V3-AG5).
 */
import { isPlainObject } from '../util/objects.ts';
import type { PatchOp } from './issues.ts';

/** Escape one key for a JSON Pointer: `~` → `~0`, `/` → `~1`. */
export function escapePointerToken(key: string | number): string {
  return String(key).replace(/~/g, '~0').replace(/\//g, '~1');
}

/**
 * The JSON Pointer of an issue path: `data[0].marker.size` → `/data/0/marker/size`. Keys of an
 * issue path are attribute names, which never hold `.` or `[`; for a key that might (an unknown
 * one), build the pointer with {@link childPointer} from its parent instead.
 */
export function toPointer(path: string): string {
  if (path === '') return '';
  let out = '';
  for (const part of path.split('.')) {
    const m = /^([^[]*)((?:\[\d+\])*)$/.exec(part);
    if (!m) {
      out += `/${escapePointerToken(part)}`;
      continue;
    }
    if (m[1] !== '') out += `/${escapePointerToken(m[1] as string)}`;
    for (const index of (m[2] as string).matchAll(/\[(\d+)\]/g)) out += `/${index[1]}`;
  }
  return out;
}

/** The pointer of `key` inside the value at issue path `parent`. */
export function childPointer(parent: string, key: string | number): string {
  return `${toPointer(parent)}/${escapePointerToken(key)}`;
}

/** Split a JSON Pointer into its unescaped tokens. */
export function parsePointer(pointer: string): string[] {
  if (pointer === '') return [];
  if (!pointer.startsWith('/')) throw new Error(`not a JSON Pointer: '${pointer}'`);
  return pointer
    .slice(1)
    .split('/')
    .map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~'));
}

function hasOwn(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

/** An own property, set without ever invoking a `__proto__` setter. */
function setOwn(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

function arrayIndex(list: unknown[], token: string, forAdd: boolean): number {
  if (forAdd && token === '-') return list.length;
  if (!/^(0|[1-9]\d*)$/.test(token)) throw new Error(`'${token}' is not an array index`);
  const i = Number(token);
  if (i > list.length || (!forAdd && i === list.length)) {
    throw new Error(`index ${i} is out of range`);
  }
  return i;
}

/** The container a pointer's last token is in, and that token. */
function parentOf(doc: unknown, pointer: string): [Record<string, unknown> | unknown[], string] {
  const tokens = parsePointer(pointer);
  if (tokens.length === 0) throw new Error('the patch cannot replace the whole figure');
  let node: unknown = doc;
  for (const token of tokens.slice(0, -1)) {
    if (Array.isArray(node)) node = node[arrayIndex(node, token, false)];
    else if (isPlainObject(node) && hasOwn(node, token)) node = node[token];
    else throw new Error(`no value at '${pointer}'`);
  }
  if (!Array.isArray(node) && !isPlainObject(node)) throw new Error(`no value at '${pointer}'`);
  return [node, tokens[tokens.length - 1] as string];
}

function read(doc: unknown, pointer: string): unknown {
  const [parent, key] = parentOf(doc, pointer);
  if (Array.isArray(parent)) return parent[arrayIndex(parent, key, false)];
  if (!hasOwn(parent, key)) throw new Error(`no value at '${pointer}'`);
  return parent[key];
}

function remove(doc: unknown, pointer: string): unknown {
  const [parent, key] = parentOf(doc, pointer);
  if (Array.isArray(parent)) return parent.splice(arrayIndex(parent, key, false), 1)[0];
  if (!hasOwn(parent, key)) throw new Error(`no value at '${pointer}'`);
  const value = parent[key];
  // Own keys only (checked above): an own `__proto__` from JSON.parse is removed like any other
  // key, and the prototype is never reached.
  Reflect.deleteProperty(parent, key);
  return value;
}

function add(doc: unknown, pointer: string, value: unknown, replace: boolean): void {
  const [parent, key] = parentOf(doc, pointer);
  if (Array.isArray(parent)) {
    const i = arrayIndex(parent, key, !replace);
    if (replace) parent[i] = value;
    else parent.splice(i, 0, value);
    return;
  }
  if (replace && !hasOwn(parent, key)) throw new Error(`no value at '${pointer}'`);
  setOwn(parent, key, value);
}

/**
 * Apply JSON Patch operations to `doc` in place, in order. Throws on the first operation that
 * does not apply (a missing path, an index out of range); the operations before it stay applied.
 *
 * @example
 * ```ts
 * const figure = { data: [{ type: 'scatter', colr: 'red' }] };
 * applyPatch(figure, [{ op: 'move', from: '/data/0/colr', path: '/data/0/color' }]);
 * ```
 */
export function applyPatch<T>(doc: T, ops: readonly PatchOp[]): T {
  for (const op of ops) {
    switch (op.op) {
      case 'add':
        add(doc, op.path, op.value, false);
        break;
      case 'replace':
        add(doc, op.path, op.value, true);
        break;
      case 'remove':
        remove(doc, op.path);
        break;
      case 'move': {
        if (op.path === op.from) break;
        if (op.path.startsWith(`${op.from}/`)) throw new Error('cannot move a value into itself');
        read(doc, op.from);
        add(doc, op.path, remove(doc, op.from), false);
        break;
      }
      default:
        throw new Error(`unsupported patch operation '${(op as { op: string }).op}'`);
    }
  }
  return doc;
}
