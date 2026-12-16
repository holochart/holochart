import { expect, it, vi } from 'vitest';
import { createDensityReader, type DensityCount, type DensityRead } from './density-reader.ts';

function setup() {
  const requests: ((value: DensityCount | undefined) => void)[] = [];
  const read = vi.fn(
    (_request: DensityRead) =>
      new Promise<DensityCount | undefined>((resolve) => requests.push(resolve)),
  );
  const refresh = vi.fn();
  const reader = createDensityReader(read);
  const bin = (x: number, frame = 'frame-1') => ({ x, y: 2, frame, refresh });
  async function finish(index: number, count: number) {
    requests[index]!({ count, limited: false });
    await Promise.resolve();
  }
  return { reader, refresh, read, bin, finish };
}

it('reads the latest pixel once and serves the completion on the hover retry', async () => {
  const { reader, refresh, read, bin, finish } = setup();
  expect(reader.get(bin(1))).toBeUndefined();
  expect(reader.get(bin(2))).toBeUndefined();
  expect(reader.get(bin(3))).toBeUndefined();
  expect(reader.get(bin(3))).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(1);
  await finish(0, 1);
  expect(refresh).not.toHaveBeenCalled();
  expect(read).toHaveBeenNthCalledWith(2, bin(3));
  await finish(1, 3);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(reader.get(bin(3))).toEqual({ count: 3, limited: false });
  expect(read).toHaveBeenCalledTimes(2);
});

it('does not reuse a pixel from an old frame or deliver results after disposal', async () => {
  const { reader, refresh, read, bin, finish } = setup();
  reader.get(bin(1));
  await finish(0, 1);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(reader.get(bin(1, 'frame-2'))).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(2);
  reader.dispose();
  await finish(1, 2);
  expect(refresh).toHaveBeenCalledTimes(1);
});

it('cancels pending work and can be used again after reactivation', async () => {
  const { reader, refresh, bin, finish } = setup();
  reader.get(bin(1));
  reader.cancel();
  reader.get(bin(1, 'frame-2'));
  await finish(0, 1);
  expect(refresh).not.toHaveBeenCalled();
  await finish(1, 4);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(reader.get(bin(1, 'frame-2'))).toEqual({ count: 4, limited: false });
});
