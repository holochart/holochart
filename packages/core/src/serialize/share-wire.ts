/** Fragment transport is loaded only when a module consumer makes or opens a link. */
import { isPlainObject } from '../util/objects.ts';
import { base64ToBytes, bytesToBase64, isTypedArraySpec } from './typed-array.ts';
import { checkShape, fail, MAX_DEPTH, walk, type Path } from './share-structure.ts';
import {
  decodeSharePayload,
  type ShareFragment,
  type ShareLink,
  type SharePayload,
} from './share.ts';

// Transport limits, not the product limit for links that will survive chat or email. Both
// compressed input and inflated bytes are bounded even when a fragment is supplied by a stranger.
const MAX_FRAGMENT = 1024 * 1024;
const MAX_BODY = 16 * 1024 * 1024;
const PREFIX = 'hc1.';

class ShareSizeError extends Error {}

function tooLarge(message: string): never {
  throw new ShareSizeError(`Holochart share: ${message}`);
}

/** The binary envelope is a u32 big-endian JSON length, JSON, then raw typed-array bytes. */
function pack(payload: SharePayload): Uint8Array<ArrayBuffer> {
  const buffers: { path: Path; size: number }[] = [];
  const data: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  const figure = walk(payload.figure, [], (record, path) => {
    if (!isTypedArraySpec(record)) return undefined;
    checkShape(record.shape);
    const bytes =
      typeof record.bdata === 'string' ? base64ToBytes(record.bdata) : new Uint8Array(record.bdata);
    length += bytes.length;
    if (length > MAX_BODY) tooLarge('payload is too large');
    buffers.push({ path, size: bytes.length });
    data.push(bytes);
    return { ...record, bdata: null };
  });
  const header = new TextEncoder().encode(
    JSON.stringify({ payload: { ...payload, figure }, buffers }),
  );
  if (4 + header.length + length > MAX_BODY) tooLarge('payload is too large');
  const body = new Uint8Array(4 + header.length + length);
  new DataView(body.buffer).setUint32(0, header.length);
  body.set(header, 4);
  let offset = 4 + header.length;
  for (const bytes of data) {
    body.set(bytes, offset);
    offset += bytes.length;
  }
  return body;
}

function unpack(body: Uint8Array<ArrayBuffer>): SharePayload {
  if (body.length < 4) fail('truncated envelope');
  const headerEnd = 4 + new DataView(body.buffer, body.byteOffset).getUint32(0);
  if (headerEnd > body.length) fail('truncated envelope header');
  let header: unknown;
  try {
    header = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(body.subarray(4, headerEnd)),
    );
  } catch {
    fail('invalid envelope header');
  }
  if (!isPlainObject(header) || !Array.isArray(header['buffers'])) fail('invalid envelope header');
  const payload = decodeSharePayload(header['payload']);
  let offset = headerEnd;
  for (const entry of header['buffers'] as unknown[]) {
    if (!isPlainObject(entry)) fail('invalid array buffer descriptor');
    const { path, size } = entry;
    if (
      !Array.isArray(path) ||
      path.length > MAX_DEPTH ||
      typeof size !== 'number' ||
      !Number.isSafeInteger(size) ||
      size < 0 ||
      size > body.length - offset
    )
      fail('invalid array buffer size or path');
    let target: unknown = payload.figure;
    for (const key of path as unknown[]) {
      if (
        Array.isArray(target) &&
        typeof key === 'number' &&
        Number.isInteger(key) &&
        key >= 0 &&
        key < target.length
      )
        target = target[key];
      else if (isPlainObject(target) && typeof key === 'string' && Object.hasOwn(target, key))
        target = target[key];
      else fail('array buffer path not found');
    }
    if (!isPlainObject(target) || target['bdata'] !== null) fail('invalid array buffer target');
    const bytes = body.subarray(offset, offset + size);
    const spec = { ...target, bdata: bytesToBase64(bytes) };
    if (!isTypedArraySpec(spec)) fail('invalid array buffer dtype or shape');
    checkShape(spec.shape);
    target['bdata'] = spec.bdata;
    offset += size;
  }
  if (offset !== body.length) fail('unexpected trailing array bytes');
  return payload;
}

async function boundedBytes(stream: ReadableStream<Uint8Array<ArrayBuffer>>, limit: number) {
  const reader = stream.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) {
        await reader.cancel();
        tooLarge('payload exceeds its size limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

/** Deflate the envelope and report the final fragment's byte length before sharing. */
export async function encodeShareFragment(payload: SharePayload): Promise<ShareFragment> {
  const body = pack(decodeSharePayload(payload));
  const stream = new Blob([body]).stream().pipeThrough(new CompressionStream('deflate'));
  const compressed = await boundedBytes(
    stream,
    Math.floor(((MAX_FRAGMENT - PREFIX.length) * 3) / 4),
  );
  const fragment =
    PREFIX + bytesToBase64(compressed).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return { fragment, bytes: fragment.length };
}

/** Attach the snapshot to a viewer URL's fragment only. Never returns a link over `limit`. */
export async function createShareLink(
  payload: SharePayload,
  viewer: string | URL,
  limit: number,
): Promise<ShareLink> {
  if (!Number.isSafeInteger(limit) || limit < 1) fail('invalid URL size limit');
  const url = new URL(viewer);
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password)
    fail('expected an HTTP(S) viewer URL without credentials');
  try {
    url.hash = (await encodeShareFragment(payload)).fragment;
  } catch (error) {
    if (error instanceof ShareSizeError) return { kind: 'too-large', limit };
    throw error;
  }
  const bytes = new TextEncoder().encode(url.href).length;
  return bytes > limit
    ? { kind: 'too-large', bytes, limit }
    : { kind: 'link', url: url.href, bytes, limit };
}

/** Inflate a fragment locally; no requests or renderer execution. Accepts a leading `#`. */
export async function decodeShareFragment(fragment: string): Promise<SharePayload> {
  const input = fragment.startsWith('#') ? fragment.slice(1) : fragment;
  if (input.length > MAX_FRAGMENT) fail('fragment is too large');
  if (!input.startsWith(PREFIX)) fail('unsupported fragment version');
  const base64 = input.slice(PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(base64)) fail('invalid fragment encoding');
  const stream = new Blob([base64ToBytes(base64)])
    .stream()
    .pipeThrough(new DecompressionStream('deflate'));
  let body: Uint8Array<ArrayBuffer>;
  try {
    body = await boundedBytes(stream, MAX_BODY);
  } catch (error) {
    // The browser's inflate error may have no message; say what is wrong with the link.
    if (error instanceof ShareSizeError) throw error;
    fail('the link is damaged or incomplete');
  }
  return unpack(body);
}
