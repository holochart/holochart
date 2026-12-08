import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const script = fileURLToPath(new URL('../../.github/scripts/publish-plan.ts', import.meta.url));
const makeEntry = (name: string, version: string, kind = 'publish') => ({
  name: `@mk7s/${name}`,
  version,
  kind,
  tag: 'alpha',
});

function run(plan: ReturnType<typeof makeEntry>[][]) {
  const temp = mkdtempSync(join(tmpdir(), 'release-outputs-'));
  try {
    const file = join(temp, 'publish-plan.json');
    const outputs = join(temp, 'outputs');
    writeFileSync(file, JSON.stringify({ version: 1, plan }));
    execFileSync(process.execPath, [script, file], {
      env: {
        ...process.env,
        NPM_TRUSTED_PUBLISHING: 'false',
        GITHUB_OUTPUT: outputs,
        GITHUB_STEP_SUMMARY: join(temp, 'summary'),
      },
    });
    return { outputs: readFileSync(outputs, 'utf8'), plan: JSON.parse(readFileSync(file, 'utf8')) };
  } finally {
    rmSync(temp, { force: true, recursive: true });
  }
}

it('exposes no chart release version when only the two tools are published', () => {
  const result = run([
    [makeEntry('holochart-export', '0.1.0-alpha.0')],
    [makeEntry('holochart-mcp', '0.1.0-alpha.0')],
    [makeEntry('holochart', '0.1.0-alpha.0', 'tag-only')],
  ]);
  expect(result.outputs).toBe('count=2\nholochart_version=\n');
});

it('exposes the actual chart version even when its tools publish other versions', () => {
  const chart = makeEntry('holochart', '0.1.0-alpha.1');
  const tool = makeEntry('holochart-export', '0.1.0-alpha.0');
  const result = run([[chart], [tool, makeEntry('holochart-mcp', '0.0.0')]]);
  expect(result.outputs).toBe('count=2\nholochart_version=0.1.0-alpha.1\n');
  expect(result.plan.plan).toEqual([[chart], [tool]]);
});
