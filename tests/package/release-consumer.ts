/** Check release tarballs as an npm consumer, using published dependencies for packages not in the plan. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { publishPlanPacks } from './packs.ts';
import { declaredExportFeatures, exportProbe } from './release-consumer-probes.ts';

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
    const resolveInstalled = createRequire(join(directory, 'package.json')).resolve;
    for (const { name } of targets) {
      console.log(`Checking the installed ${name} entry point`);
      let probe = 'await import("@mk7s/holochart-mcp");';
      if (name === '@mk7s/holochart-export') {
        const manifest = resolveInstalled(`${name}/package.json`);
        const { types } = JSON.parse(readFileSync(manifest, 'utf8')) as { types: string };
        const declarations = readFileSync(join(dirname(manifest), types), 'utf8');
        // Older releases contain only rendering. Still require any newer capability the
        // installed package promises, even if its JavaScript accidentally omits the export.
        probe = exportProbe(declaredExportFeatures(declarations));
      }
      execFileSync(process.execPath, ['--input-type=module', '-e', probe], options);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
} else {
  console.log('The release plan does not publish the Node export tools or MCP server.');
}
