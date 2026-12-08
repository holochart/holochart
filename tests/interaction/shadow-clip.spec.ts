import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { writeFile } from 'node:fs/promises';

type Hook = {
  mode(
    light: string,
    mode: string,
    origin: number,
    material: string,
  ): Promise<{ shadow: boolean; depth: boolean; distance: boolean }>;
};

function changed(a: Buffer, b: Buffer): number {
  const left = PNG.sync.read(a);
  const right = PNG.sync.read(b);
  let count = 0;
  for (let i = 0; i < left.data.length; i += 4) {
    if (Math.max(...[0, 1, 2].map((k) => Math.abs(left.data[i + k]! - right.data[i + k]!))) > 8)
      count++;
  }
  return count;
}

for (const light of ['directional', 'point']) {
  for (const material of ['flat', 'standard']) {
    test(`${light}/${material}: clipped shadows match a pre-trimmed caster at normal and RTC origins`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto('/?example=_dev/interaction-shadow-clip&size=meta');
      await page.waitForFunction(() =>
        Boolean((window as unknown as { __shadowClip?: Hook }).__shadowClip),
      );
      const canvas = page.locator('canvas').first();
      const samples = [];
      for (const origin of [0, 1e12]) {
        const mode = (name: string) =>
          page.evaluate(
            ([kind, mode, offset, spec]) =>
              (window as unknown as { __shadowClip: Hook }).__shadowClip.mode(
                kind,
                mode,
                offset,
                spec,
              ),
            [light, name, origin, material] as const,
          );
        expect(await mode('full')).toEqual({ shadow: true, depth: false, distance: false });
        const full = await canvas.screenshot();
        expect(await mode('clipped')).toEqual({ shadow: true, depth: true, distance: true });
        const clipped = await canvas.screenshot();
        expect(await mode('unclipped-shadow')).toEqual({
          shadow: true,
          depth: false,
          distance: false,
        });
        const oldShadow = await canvas.screenshot();
        expect(await mode('reference')).toEqual({ shadow: true, depth: false, distance: false });
        const reference = await canvas.screenshot();
        const differs = changed(clipped, reference);
        await writeFile(test.info().outputPath(`clipped-${origin}.png`), clipped);
        await writeFile(test.info().outputPath(`reference-${origin}.png`), reference);
        samples.push({
          origin,
          clippedVsReference: differs,
          unclippedVsReference: changed(full, reference),
          oldShadowVsReference: changed(oldShadow, reference),
        });
        const report = test.info().outputPath('shadow-comparisons.json');
        await writeFile(report, JSON.stringify({ light, material, samples }, null, 2));
        await test
          .info()
          .attach('Shadow comparisons', { path: report, contentType: 'application/json' });
        await test.info().attach(`${light}-${material}-${origin}-clipped`, {
          body: clipped,
          contentType: 'image/png',
        });
        await test.info().attach(`${light}-${material}-${origin}-reference`, {
          body: reference,
          contentType: 'image/png',
        });
        // The independently trimmed reference must show a materially smaller shadow/caster.
        expect(changed(full, reference), 'unclipped negative control').toBeGreaterThan(5_000);
        expect(
          changed(oldShadow, reference),
          'visible clipping alone leaves a measurable shadow defect',
        ).toBeGreaterThan(500);
        // Permit edge rasterization at the cut, not a leftover shadow over the trimmed region.
        expect(differs, 'clipped frame vs pre-trimmed reference, 500px square').toBeLessThan(500);
      }
      expect(errors).toEqual([]);
    });
  }
}
