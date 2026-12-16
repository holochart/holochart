/**
 * The Claude Code skill in `plugins/holochart/` (backlogv3 V3-AG10), generated from the docs
 * (`.vitepress/agent-rules.ts`). The docs build serves it and the editor rules under
 * `<base>agents/`; this keeps the committed copy in step.
 *
 *   node apps/docs/scripts/gen-agent-rules.ts           # write plugins/holochart/skills/holochart/SKILL.md
 *   node apps/docs/scripts/gen-agent-rules.ts --check   # fail when it is out of date
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAgentRules } from '../.vitepress/agent-rules.ts';

const docsRoot = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = path.resolve(docsRoot, '../..');
/** Where the committed skill lives, relative to the repository. */
export const SKILL_PATH = 'plugins/holochart/skills/holochart/SKILL.md';

const skill = buildAgentRules(docsRoot, 'https://mk7s.dev/holochart/').get('SKILL.md')!;
const file = path.join(repoRoot, SKILL_PATH);
if (process.argv.includes('--check')) {
  if (readFileSync(file, 'utf8') !== skill) {
    console.error(`${SKILL_PATH} is out of date: run node apps/docs/scripts/gen-agent-rules.ts`);
    process.exit(1);
  }
  console.log(`${SKILL_PATH} is up to date.`);
} else {
  writeFileSync(file, skill);
  console.log(`Wrote ${SKILL_PATH}.`);
}
