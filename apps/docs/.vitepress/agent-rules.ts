/**
 * Agent skills and editor rules (backlogv3 V3-AG10), generated from the docs so they do not drift:
 * the "Key facts" of the curated `llms-index.md`, the issue codes of `reference/errors.md`, and
 * the workflow, recipes and common mistakes in `agent-skill.md`.
 *
 * One body, four wrappers:
 *
 * - `SKILL.md`: a Claude Code skill (front matter `name`, `description`). The committed copy in
 *   `plugins/holochart/skills/holochart/` is checked by `tests/docs/agent-rules.test.ts`;
 *   `node apps/docs/scripts/gen-agent-rules.ts --write` updates it.
 * - `holochart.mdc`: a Cursor project rule (`.cursor/rules/`), attached to chart files.
 * - `copilot-instructions.md`: GitHub Copilot (`.github/copilot-instructions.md`).
 * - `AGENTS.md`: a section to paste into a project's own `AGENTS.md`.
 *
 * The docs build serves all four under `<base>agents/` (`buildLlms`).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { stripClaimMarkers } from '../scripts/plotly-compat/support-claims.ts';

/** The skill's name and the one line clients match requests against. */
export const SKILL_NAME = 'holochart';
export const SKILL_DESCRIPTION =
  'Write, validate, render and describe Holochart charts (Plotly-format figures drawn with WebGL): ' +
  'use when creating or fixing a Holochart figure or createChart call, choosing a chart type, or ' +
  'converting a Plotly figure.';

/** Files under `<base>agents/`, by name. */
export type AgentRules = ReadonlyMap<string, string>;

/** The bullet list after "Key facts" in the llms index, up to the next blank-line paragraph. */
export function keyFacts(index: string): string {
  const start = index.indexOf('Key facts');
  if (start < 0) throw new Error('llms-index.md has no "Key facts" list');
  const lines = index.slice(index.indexOf('\n', start) + 1).split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if (out.length > 0 && line.trim() === '') break;
    if (line.trim() !== '') out.push(line);
  }
  return out.join('\n');
}

/** `- \`code\`: first sentence` for every `### \`code\` {#code}` heading of the errors page. */
export function issueCodes(errors: string): string {
  const out: string[] = [];
  const sections = errors.split(/^### /m).slice(1);
  for (const section of sections) {
    const code = /^`([a-z-]+)` \{#[a-z-]+\}/.exec(section)?.[1];
    if (!code) continue;
    // The first paragraph as one line, links reduced to their text, cut after its first sentence.
    const paragraph = (section.split('\n\n')[1] ?? '')
      .replace(/\s+/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .trim();
    const sentence = /^.*?\.(?=\s|$)/.exec(paragraph)?.[0] ?? paragraph;
    out.push(`- \`${code}\`: ${sentence}`);
  }
  if (out.length === 0) throw new Error('reference/errors.md has no issue code headings');
  return out.join('\n');
}

/** The shared body, filled in. `docs` is the site's absolute URL, ending in `/`. */
export function agentBody(docsRoot: string, docs: string): string {
  const read = (file: string): string => readFileSync(path.join(docsRoot, file), 'utf8');
  const fill: Record<string, string> = {
    facts: stripClaimMarkers(keyFacts(read('.vitepress/llms-index.md'))).replaceAll(
      '{{site}}',
      docs,
    ),
    issues: issueCodes(read('reference/errors.md')),
    docs,
  };
  return read('.vitepress/agent-skill.md').replace(
    /\{\{(\w+)\}\}/g,
    (match, key: string) => fill[key] ?? match,
  );
}

/** The four files. */
export function buildAgentRules(docsRoot: string, docs: string): AgentRules {
  const body = agentBody(docsRoot, docs);
  const note = `<!-- Generated from the Holochart docs (${docs}agents/). -->\n\n`;
  return new Map([
    [
      'SKILL.md',
      `---\nname: ${SKILL_NAME}\ndescription: ${SKILL_DESCRIPTION}\n---\n\n${note}${body}`,
    ],
    [
      'holochart.mdc',
      `---\ndescription: ${SKILL_DESCRIPTION}\nglobs: "**/*.{ts,tsx,js,jsx,json,vue,svelte}"\nalwaysApply: false\n---\n\n${note}${body}`,
    ],
    ['copilot-instructions.md', `${note}${body}`],
    // A section of the project's own AGENTS.md: every heading one level down.
    [
      'AGENTS.md',
      `${note}${body.replace(/^(#+) /gm, '#$1 ').replace(/^## Holochart$/m, '## Holochart charts')}`,
    ],
  ]);
}
