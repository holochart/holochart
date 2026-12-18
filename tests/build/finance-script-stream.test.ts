import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { financeScriptStreamPlugin } from '../../scripts/build/finance-script-stream.ts';
import { SCRIPT_ASSET_BASE, scriptAssetBasePlugin } from '../../scripts/build/script-asset-base.ts';
import { basicScriptWorkerPlugin } from '../../scripts/build/basic-script-worker.ts';
import { statsScriptWorkerPlugin } from '../../scripts/build/stats-script-worker.ts';

describe('classic-script companion boundaries', () => {
  it('rewrites the runtime finance import without touching its type-only import', () => {
    const plugin = financeScriptStreamPlugin();
    expect(() => plugin.buildEnd()).toThrow('boundary was not found');
    const code = readFileSync(
      new URL('../../packages/traces-finance/src/shared/stream-loader.ts', import.meta.url),
      'utf8',
    );
    const changed = plugin.transform(code, '/traces-finance/src/shared/stream-loader.ts')!;
    expect(changed).toContain("typeof import('./calc-stream.ts')");
    expect(changed).not.toContain("return import('./calc-stream.ts')");
    expect(changed).toContain("import(scriptAssetURL('./holochart-finance-stream.js'))");
    expect(changed).toContain(`from '${SCRIPT_ASSET_BASE}'`);
    expect(() => plugin.buildEnd()).not.toThrow();
    expect(plugin.transform(code, '/some/other-module.ts')).toBeUndefined();
    expect(() =>
      plugin.transform('changed', '/traces-finance/src/shared/stream-loader.ts'),
    ).toThrow('Finance stream import changed');
  });

  it.each(['basic', 'stats'])(
    'shares the captured font URL with the %s worker bridge',
    (family) => {
      const plugin = family === 'basic' ? basicScriptWorkerPlugin() : statsScriptWorkerPlugin();
      const entry = family === 'basic' ? 'scatter/preparation' : 'shared/binned-grid/pending';
      const code = readFileSync(
        new URL(`../../packages/traces-${family}/src/${entry}.ts`, import.meta.url),
        'utf8',
      );
      const id = `/traces-${family}/src/${entry}.ts`;
      const changed = plugin.transform(code, id)!;
      expect(changed).not.toContain('document.currentScript');
      expect(changed).not.toContain(`${family}ScriptUrl`);
      expect(changed).toContain(`import(scriptAssetURL('./holochart-${family}-calc.js'))`);
      expect(changed).toContain(`from '${SCRIPT_ASSET_BASE}'`);
      expect(plugin.transform(code, '/some/other-module.ts')).toBeUndefined();
      expect(() => plugin.transform('changed', id)).toThrow('dynamic import changed');
    },
  );
  it('resolves companions beside the captured script or the page for inline scripts', () => {
    const plugin = scriptAssetBasePlugin();
    const code = plugin.load(plugin.resolveId(SCRIPT_ASSET_BASE)!)!;
    const create = Function(
      'SCRIPT_URL',
      'document',
      code.replace(/^import .*;\n/, '').replace('export function', 'function') +
        '\nreturn scriptAssetURL;',
    );
    const captured = create('https://example.test/assets/holochart.js?v=1', {
      baseURI: 'https://example.test/page/',
    });
    const inline = create(undefined, { baseURI: 'https://example.test/page/' });
    expect(captured('./holochart-finance-stream.js').href).toBe(
      'https://example.test/assets/holochart-finance-stream.js',
    );
    expect(inline('./holochart-finance-stream.js').href).toBe(
      'https://example.test/page/holochart-finance-stream.js',
    );
  });
});
