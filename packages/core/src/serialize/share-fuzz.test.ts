import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64 } from './typed-array.ts';
import { createSharePayload, decodeShareFragment, encodeShareFragment } from './share.ts';

// A share fragment comes from whoever wrote the link. Whatever its bytes, decoding must settle
// with a payload or the codec's own Error: no hang, no other thrown value, no change to shared
// prototypes.

const SEED = 0x5eed;
const CASES = 400;

function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const base64url = (bytes: Uint8Array) =>
  bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64url = (text: string) => base64ToBytes(text.replace(/-/g, '+').replace(/_/g, '/'));

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const output = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}

/** Flip, overwrite, insert, delete or truncate a few bytes. */
function mutate(bytes: Uint8Array, next: () => number): Uint8Array {
  let out = Array.from(bytes);
  const edits = 1 + Math.floor(next() * 4);
  for (let i = 0; i < edits; i++) {
    const at = Math.floor(next() * (out.length + 1));
    const value = Math.floor(next() * 256);
    switch (Math.floor(next() * 5)) {
      case 0:
        if (at < out.length) out[at] = out[at]! ^ (1 << Math.floor(next() * 8));
        break;
      case 1:
        if (at < out.length) out[at] = value;
        break;
      case 2:
        out.splice(at, 0, value);
        break;
      case 3:
        out.splice(at, 1);
        break;
      default:
        out = out.slice(0, at);
    }
  }
  return Uint8Array.from(out);
}

const prototypes = [Object.prototype, Array.prototype, Function.prototype];
const before = prototypes.map((proto) => Object.getOwnPropertyNames(proto).sort().join());

async function settles(fragment: string): Promise<'ok' | 'rejected'> {
  try {
    const payload = await decodeShareFragment(fragment);
    expect(payload.v).toBe(1);
    return 'ok';
  } catch (error) {
    // A viewer shows this message, so it must come from the codec and say something.
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/^Holochart share: \w/);
    return 'rejected';
  }
}

describe('share fragment fuzzing', () => {
  it('settles every mutated fragment and envelope with a payload or an Error', async () => {
    const payload = createSharePayload(
      {
        data: [
          { type: 'scatter', x: new Float64Array([1, 2, 3]), y: new Int32Array([4, 5, 6]) },
          { type: 'bar', y: [1, 2], name: 'b' },
        ],
        layout: { title: { text: 'fuzz' } },
      },
      { holochart: '0.1.0', view: { frame: 'a' }, theme: { mode: 'auto' } },
    );
    const { fragment } = await encodeShareFragment(payload);
    const compressed = fromBase64url(fragment.slice(4));
    const envelope = await through(compressed, new DecompressionStream('deflate'));
    const next = random(SEED);
    const outcomes = { ok: 0, rejected: 0 };
    for (let i = 0; i < CASES; i++) {
      // Even cases damage the deflate stream; odd cases re-deflate a damaged envelope, which
      // reaches the envelope reader with valid compression.
      const candidate =
        i % 2 === 0
          ? `hc1.${base64url(mutate(compressed, next))}`
          : `hc1.${base64url(await through(mutate(envelope, next), new CompressionStream('deflate')))}`;
      outcomes[await settles(candidate)]++;
    }
    expect(outcomes.ok + outcomes.rejected).toBe(CASES);
    expect(outcomes.rejected).toBeGreaterThan(CASES / 2);
    expect(prototypes.map((proto) => Object.getOwnPropertyNames(proto).sort().join())).toEqual(
      before,
    );
  });
});
