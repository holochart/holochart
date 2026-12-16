import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
type Hook = {
  indexedPoint(): Promise<void>;
  objectLine(): Promise<void>;
  singlePoint(): Promise<void>;
  camera(orthographic: boolean, dpr: number): Promise<void>;
  mode(mode: number, attenuated?: boolean, cover?: boolean): Promise<void>;
  project(x: number, y: number, z?: number): { x: number; y: number };
  pick(x: number, y: number): Promise<{ traceIndex: number; pointIndex: number; kind: string }[]>;
};
test('native points and all line topologies match visible pixels, cropped picks and occlusion', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?example=_dev/interaction-native-pick&size=meta');
  await page.waitForFunction(() =>
    Boolean((window as unknown as { __nativePick?: Hook }).__nativePick),
  );
  for (const mode of [0, 1, 2, 3]) {
    await page.evaluate(
      (mode) => (window as unknown as { __nativePick: Hook }).__nativePick.mode(mode),
      mode,
    );
    const p = await page.evaluate(
      (mode) =>
        (window as unknown as { __nativePick: Hook }).__nativePick.project(
          mode === 0 ? -0.6 : 0,
          0,
        ),
      mode,
    );
    const hits = await page.evaluate(
      (p) => (window as unknown as { __nativePick: Hook }).__nativePick.pick(p.x, p.y),
      p,
    );
    expect(hits).toEqual([
      { traceIndex: mode + 1, pointIndex: mode === 0 ? 0 : 1, kind: 'vertex' },
    ]);
  }
  for (const [orthographic, dpr, attenuated] of [
    [false, 1, false],
    [false, 2, true],
    [true, 2, true],
  ] as const) {
    await page.evaluate(
      async ([o, d]) => (window as unknown as { __nativePick: Hook }).__nativePick.camera(o, d),
      [orthographic, dpr] as const,
    );
    await page.evaluate(
      (a) => (window as unknown as { __nativePick: Hook }).__nativePick.mode(0, a),
      attenuated,
    );
    await page.evaluate(() =>
      (window as unknown as { __nativePick: Hook }).__nativePick.singlePoint(),
    );
    const p = await page.evaluate(() =>
      (window as unknown as { __nativePick: Hook }).__nativePick.project(-0.6, 0),
    );
    const image = PNG.sync.read(await page.screenshot());
    for (const dx of [0, 5, 25]) {
      const x = Math.round(p.x) + dx,
        y = Math.round(p.y),
        i = (y * image.width + x) * 4;
      const red = image.data[i]! > image.data[i + 1]! * 1.4;
      const hits = await page.evaluate(
        ({ x, y }) => (window as unknown as { __nativePick: Hook }).__nativePick.pick(x, y),
        { x, y },
      );
      expect(hits.length > 0, `point footprint dx=${dx}, attenuated=${attenuated}`).toBe(red);
    }
    await page.evaluate(
      (a) => (window as unknown as { __nativePick: Hook }).__nativePick.mode(0, a, true),
      attenuated,
    );
    expect(
      await page.evaluate(
        (p) => (window as unknown as { __nativePick: Hook }).__nativePick.pick(p.x, p.y),
        p,
      ),
    ).toEqual([]);
  }
  await page.evaluate(async () => {
    const h = (window as unknown as { __nativePick: Hook }).__nativePick;
    await h.camera(false, 1);
    await h.mode(3);
  });
  const closing = await page.evaluate(() =>
    (window as unknown as { __nativePick: Hook }).__nativePick.project(0, 0.3),
  );
  expect(
    await page.evaluate(
      (p) => (window as unknown as { __nativePick: Hook }).__nativePick.pick(p.x, p.y),
      closing,
    ),
  ).toEqual([{ traceIndex: 4, pointIndex: 0, kind: 'vertex' }]);
  await page.evaluate(() => (window as unknown as { __nativePick: Hook }).__nativePick.mode(1));
  expect(
    await page.evaluate(
      (p) => (window as unknown as { __nativePick: Hook }).__nativePick.pick(p.x, p.y),
      closing,
    ),
  ).toEqual([]);
  expect(errors).toEqual([]);
  await page.evaluate(async () => {
    const h = (window as unknown as { __nativePick: Hook }).__nativePick;
    await h.mode(0);
    await h.indexedPoint();
  });
  const indexed = await page.evaluate(() =>
    (window as unknown as { __nativePick: Hook }).__nativePick.project(0.6, 0),
  );
  expect(
    await page.evaluate(
      (p) => (window as unknown as { __nativePick: Hook }).__nativePick.pick(p.x, p.y),
      indexed,
    ),
  ).toEqual([{ traceIndex: 1, pointIndex: 1, kind: 'vertex' }]);
  await page.evaluate(async () => {
    const h = (window as unknown as { __nativePick: Hook }).__nativePick;
    await h.mode(1);
    await h.objectLine();
  });
  expect(
    await page.evaluate(
      (p) => (window as unknown as { __nativePick: Hook }).__nativePick.pick(p.x, p.y),
      indexed,
    ),
  ).toEqual([{ traceIndex: 2, pointIndex: -1, kind: 'object' }]);
  expect(errors).toEqual([]);
});
