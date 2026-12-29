/** LZ4 decoding: Arrow's Feather files use its frames by default, and some Parquet files its blocks. */

/** Decode one block into `out` from `at`, and return where it ended. */
function block(input: Uint8Array, out: Uint8Array, at: number): number {
  let i = 0;
  // A length of 15 goes on in the bytes that follow, until one is not 255.
  const length = (start: number): number => {
    let n = start;
    if (start === 15) {
      let byte: number;
      do {
        if (i >= input.length) throw new Error('its LZ4 data ends early');
        byte = input[i++]!;
        n += byte;
      } while (byte === 255);
    }
    return n;
  };
  while (i < input.length) {
    const token = input[i++]!;
    const literals = length(token >> 4);
    if (i + literals > input.length || at + literals > out.length)
      throw new Error('its LZ4 data is damaged');
    out.set(input.subarray(i, i + literals), at);
    i += literals;
    at += literals;
    if (i >= input.length) break; // The last sequence has no match.
    const offset = input[i]! | (input[i + 1]! << 8);
    i += 2;
    const end = at + length(token & 15) + 4;
    if (offset === 0 || offset > at || end > out.length) throw new Error('its LZ4 data is damaged');
    // Byte by byte: a match can overlap what it writes.
    for (; at < end; at++) out[at] = out[at - offset]!;
  }
  return at;
}

/** Decode a block whose decoded size is known (Parquet's `LZ4_RAW`). */
export function lz4Block(input: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size);
  block(input, out, 0);
  return out;
}

/** Decode an LZ4 frame whose decoded size is known (Arrow's `LZ4_FRAME`). */
export function lz4Frame(input: Uint8Array, size: number): Uint8Array {
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  if (view.getUint32(0, true) !== 0x184d2204) throw new Error('its LZ4 data is damaged');
  const flags = input[4]!;
  const blockChecksum = flags & 0x10 ? 4 : 0;
  // Magic, flags, block size and header checksum, with the content size and dictionary id if set.
  let i = 7 + (flags & 0x08 ? 8 : 0) + (flags & 0x01 ? 4 : 0);
  const out = new Uint8Array(size);
  let at = 0;
  for (;;) {
    const header = view.getUint32(i, true);
    i += 4;
    if (header === 0) return out;
    const end = i + (header & 0x7fffffff);
    const bytes = input.subarray(i, end);
    // The top bit marks a block stored as it is.
    if (header >>> 31) {
      out.set(bytes, at);
      at += bytes.length;
    } else at = block(bytes, out, at);
    i = end + blockChecksum;
  }
}
