import { expect, test } from '@playwright/test';
type Hook = {
  cull(
    name: 'cone' | 'bar3d',
    outside: boolean,
    origin?: number,
    opacity?: number,
  ): Promise<{ draws: number; culled: boolean }>;
};
for (const family of ['cone', 'bar3d'] as const)
  test(`${family}: instance bounds cull off-camera draws and resume inside`, async ({ page }) => {
    await page.goto('/?example=_dev/interaction-scene-clip&size=meta');
    await page.waitForFunction(() =>
      Boolean((window as unknown as { __sceneClip?: Hook }).__sceneClip),
    );
    for (const [origin, opacity] of [
      [0, 1],
      [1e12, 0.5],
    ] as const)
      for (const outside of [false, true, false]) {
        const result = await page.evaluate(
          ([name, off, origin, opacity]) =>
            (window as unknown as { __sceneClip: Hook }).__sceneClip.cull(
              name,
              off,
              origin,
              opacity,
            ),
          [family, outside, origin, opacity] as const,
        );
        expect(result.culled).toBe(true);
        if (outside) expect(result.draws).toBe(0);
        else expect(result.draws).toBeGreaterThan(0);
      }
  });
