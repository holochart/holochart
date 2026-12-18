import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { transformSearchButton } from '../../apps/docs/.vitepress/plugins/search-accessibility.ts';

// The VitePress the docs build with: the plugin must still find what it changes after an upgrade.
const require = createRequire(join(import.meta.dirname, '../../apps/docs/package.json'));
const vitepress = dirname(require.resolve('vitepress/package.json'));
const button = readFileSync(
  join(vitepress, 'dist/client/theme-default/components/VPNavBarSearchButton.vue'),
  'utf8',
);

describe('the docs search button', () => {
  it('is named by its visible text, with the shortcut hint hidden', () => {
    const out = transformSearchButton(button);
    expect(out).not.toBeNull();
    expect(out).not.toContain('aria-label');
    expect(out).toContain('class="DocSearch-Button-Keys" aria-hidden="true"');
    expect(out).toContain("translate('button.buttonText')");
  });

  it('leaves source it does not recognise alone', () => {
    expect(transformSearchButton('<button>Search</button>')).toBeNull();
  });
});
