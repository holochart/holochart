import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { summary } from './report.ts';
import { startDocs } from './server.ts';

describe('docs Web Vitals', () => {
  it('reports a bounded scripted interaction, not a zero duration for unsampled events', () => {
    const sample = { page: 'line', lcp: 180, tbt: 0, cls: 0, inp: null, interactionCount: 3 };
    expect(summary([sample], '1')).toContain('| line | 1 | 180 | 0 | 0.000 | <16 ms |');
    expect(summary([sample, { ...sample, inp: 32, cls: 0.03 }], '1')).toContain(
      '| line | 2 | 180 | 0 | 0.030 | 32 ms |',
    );
  });

  it('serves clean URLs, and only gives opaque viewers access to viewer assets', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'holochart-vitals-test-'));
    const put = (relative: string, content: string) => writeFile(path.join(dir, relative), content);
    try {
      await mkdir(path.join(dir, 'guides'));
      await mkdir(path.join(dir, 'viewer-assets'));
      await Promise.all([
        put('index.html', 'index'),
        put('guides/performance.html', 'guide'),
        put('viewer-assets/frame.js', '/* frame */'),
      ]);
      const server = await startDocs(dir);
      try {
        const page = await fetch(server.base + 'guides/performance');
        expect(await page.text()).toBe('guide');
        expect(page.headers.get('access-control-allow-origin')).toBeNull();
        const asset = await fetch(server.base + 'viewer-assets/frame.js');
        expect(await asset.text()).toBe('/* frame */');
        expect(asset.headers.get('access-control-allow-origin')).toBe('*');
      } finally {
        await server.close();
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
