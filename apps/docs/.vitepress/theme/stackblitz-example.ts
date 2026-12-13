import type { Project } from '@stackblitz/sdk';
import packageInfo from '@mk7s/holochart/package.json';

export function canOpenStackBlitzExample(source: string): boolean {
  // These opt-in entries were added after the published alpha.
  const newerEntry =
    /^import\b[^\n]*['"]@mk7s\/holochart\/(?:decisiontree|distributions|link)['"]/m;
  return packageInfo.version !== '0.1.0-alpha.0' || !newerEntry.test(source);
}

/** Run the same standalone module as the gallery download, using published packages. */
export function stackBlitzExample(
  title: string,
  source: string,
  dependencies: readonly string[],
): Project {
  const versions = {
    ...Object.fromEntries(
      dependencies.map((name) => [
        name,
        name.startsWith('@mk7s/holochart') ? packageInfo.version : '*',
      ]),
    ),
    three: packageInfo.peerDependencies.three,
  };
  return {
    title,
    description: 'Standalone example from the Holochart gallery',
    template: 'node',
    files: {
      'package.json': JSON.stringify(
        {
          name: 'holochart-example',
          private: true,
          type: 'module',
          scripts: { start: 'vite', build: 'vite build --target es2022' },
          dependencies: versions,
          devDependencies: { vite: '5.4.21' },
        },
        null,
        2,
      ),
      'index.html': `<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Holochart example</title>
  <script type="module" src="/src/main.js"></script>
</html>`,
      'src/main.js': source,
    },
  };
}
