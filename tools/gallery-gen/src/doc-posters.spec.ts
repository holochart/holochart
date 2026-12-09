import path from 'node:path';
import { test } from '@playwright/test';
import { openExample, parkPointer, screenshotExample } from '../../../tests/visual/harness.ts';
import { DOC_POSTER_DIR, DOC_POSTERS, docPosterIds, type DocPoster } from './doc-posters.ts';
import { PUBLIC_DIR, writeBinary } from './manifest.ts';

test('capture posters for docs examples outside the gallery', async ({ page }) => {
  test.setTimeout(240_000);
  const manifest: Record<string, DocPoster> = {};
  for (const id of docPosterIds()) {
    const { meta, height } = await openExample(page, id, true);
    await parkPointer(page);
    const png = await screenshotExample(page);
    const webp = await page.evaluate(
      async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 800 / img.naturalWidth);
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/webp', 0.88);
      },
      'data:image/png;base64,' + png.toString('base64'),
    );
    if (!webp.startsWith('data:image/webp;base64,'))
      throw new Error('Chromium did not encode WebP');
    const bytes = Buffer.from(webp.split(',')[1]!, 'base64');
    writeBinary(path.join(PUBLIC_DIR, DOC_POSTER_DIR, id + '.webp'), bytes);
    manifest[id] = { alt: `${meta.title}. ${meta.description}`, height };
    console.log(`${id}: ${bytes.length} bytes`);
  }
  writeBinary(DOC_POSTERS, Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
});
