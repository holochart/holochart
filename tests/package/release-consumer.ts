/** Check release tarballs as an npm consumer, using published dependencies for packages not in the plan. */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { publishPlanPacks } from './packs.ts';
import {
  NO_LINKED_PICTURES,
  declaredExportFeatures,
  exportProbe,
  unlinkedDeckFixture,
} from './release-consumer-probes.ts';

function checkRefreshCommand(directory: string, cli: string) {
  const input = join(directory, 'unlinked.pptx');
  const output = join(directory, 'unlinked-refreshed.pptx');
  writeFileSync(input, unlinkedDeckFixture());
  const attempt = spawnSync(process.execPath, [cli, 'refresh', input, '-o', output], {
    cwd: directory,
    encoding: 'utf8',
    timeout: 30_000,
  });
  if (attempt.error) throw attempt.error;
  if (attempt.status !== 1 || !attempt.stderr.includes(NO_LINKED_PICTURES) || existsSync(output))
    throw new Error(
      `Unexpected installed refresh behavior (exit ${attempt.status}): ${attempt.stderr}`,
    );
}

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
      let refreshCli: string | undefined;
      if (name === '@mk7s/holochart-export') {
        const manifest = resolveInstalled(`${name}/package.json`);
        const { types, bin } = JSON.parse(readFileSync(manifest, 'utf8')) as {
          types: string;
          bin?: { holochart?: string };
        };
        const declarations = readFileSync(join(dirname(manifest), types), 'utf8');
        // Older releases contain only rendering. Still require any newer capability the
        // installed package promises, even if its JavaScript accidentally omits the export.
        const features = declaredExportFeatures(declarations);
        probe = exportProbe(features);
        if (features.includes('refreshDeck')) {
          if (!bin?.holochart)
            throw new Error('The installed export package has no holochart CLI.');
          refreshCli = join(dirname(manifest), bin.holochart);
        }
      }
      execFileSync(process.execPath, ['--input-type=module', '-e', probe], options);
      if (refreshCli) {
        console.log('Checking the installed holochart refresh command');
        checkRefreshCommand(directory, refreshCli);
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
} else {
  console.log('The release plan does not publish the Node export tools or MCP server.');
}
