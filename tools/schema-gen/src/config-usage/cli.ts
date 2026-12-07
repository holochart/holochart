import { readFileSync } from 'node:fs';
import { configSchema } from '@mk7s/holochart-core';
import { configUsageProblems } from './check.ts';
import { CONFIG_READERS } from './readers.ts';
const root = new URL('../../../../', import.meta.url);
const problems = configUsageProblems(configSchema, CONFIG_READERS, (file) =>
  readFileSync(new URL(file, root), 'utf8'),
);
if (problems.length) throw new Error(`Config schema usage (V2-B7):\n${problems.join('\n')}`);
console.log(
  'Config schema usage: every attribute has an executable reader or a compatibility-only description.',
);
