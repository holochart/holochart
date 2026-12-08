/** Check release tarballs as an npm consumer, using published dependencies for packages not in the plan. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { publishPlanPacks } from './packs.ts';

const file = process.argv[2];
if (!file) throw new Error('Usage: node tests/package/release-consumer.ts <publish-plan.json>');

const packs = publishPlanPacks(file);
const targets = packs.filter(({ name }) =>
  ['@mk7s/holochart-export', '@mk7s/holochart-mcp'].includes(name),
);
if (targets.length) {
  const directory = mkdtempSync(join(tmpdir(), 'holochart-release-consumer-'));
  try {
    // A package listed in the plan must come from its exact tarball, even when it is transitive.
    // All other dependencies resolve against npm, just as they will for a real consumer.
    const local = Object.fromEntries(
      packs.map(({ name, tarball }) => [name, pathToFileURL(tarball).href]),
    );
    const dependencies = Object.fromEntries(targets.map(({ name }) => [name, local[name]]));
    writeFileSync(
      join(directory, 'package.json'),
      JSON.stringify({
        name: 'holochart-release-consumer',
        private: true,
        dependencies,
        overrides: local,
      }),
    );
    const options = { cwd: directory, stdio: 'inherit' as const };
    execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], options);
    for (const { name } of targets) {
      console.log(`Checking the installed ${name} entry point`);
      const probe =
        name === '@mk7s/holochart-export'
          ? `
            const {validateFigure, shareLink} = await import("@mk7s/holochart-export");
            const figure = {data: [{type: "bar", y: [1, 2]}]};
            const result = await validateFigure(figure);
            if (!result.valid) throw new Error(JSON.stringify(result.issues));
            if (!new URL(await shareLink(figure)).hash.startsWith("#hc1.")) {
              throw new Error("The installed tool did not make a share link.");
            }
          `
          : 'await import("@mk7s/holochart-mcp");';
      execFileSync(process.execPath, ['--input-type=module', '-e', probe], options);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
} else {
  console.log('The release plan does not publish the Node export tools or MCP server.');
}
