/**
 * The agent skill and editor rules (backlogv3 V3-AG10) are generated from the docs: the committed
 * skill matches, every issue code is listed, and every JSON recipe validates without a warning.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildAgentRules, SKILL_NAME } from '../../apps/docs/.vitepress/agent-rules.ts';
import { validateFigure } from '../../packages/export/src/agent.ts';

const docsRoot = path.resolve('apps/docs');
const rules = buildAgentRules(docsRoot, 'https://mk7s.dev/holochart/');
const skill = rules.get('SKILL.md')!;

describe('agent rules', () => {
  it('match the committed Claude Code skill', () => {
    const committed = readFileSync(
      path.resolve('plugins/holochart/skills/holochart/SKILL.md'),
      'utf8',
    );
    // On a mismatch: node apps/docs/scripts/gen-agent-rules.ts
    expect(committed).toBe(skill);
    expect(skill.startsWith(`---\nname: ${SKILL_NAME}\ndescription: `)).toBe(true);
  });

  it('list every issue code and leave no placeholder', () => {
    const source = readFileSync(path.resolve('packages/core/src/validate/issues.ts'), 'utf8');
    const union = /export type IssueCode =([\s\S]*?);/.exec(source)?.[1] ?? '';
    const codes = [...union.matchAll(/\|\s*'([a-z-]+)'/g)].map((m) => m[1]!);
    expect(codes.length).toBeGreaterThan(10);
    for (const code of codes) expect(skill).toContain(`- \`${code}\`: `);
    for (const [file, text] of rules) expect(text, file).not.toMatch(/\{\{\w+\}\}/);
  });

  it('wrap one body four ways', () => {
    expect([...rules.keys()].sort()).toEqual([
      'AGENTS.md',
      'SKILL.md',
      'copilot-instructions.md',
      'holochart.mdc',
    ]);
    expect(rules.get('holochart.mdc')).toMatch(
      /^---\ndescription: .*\nglobs: .*\nalwaysApply: false\n---/,
    );
    expect(rules.get('AGENTS.md')).toMatch(/^## Holochart charts$/m);
    expect(rules.get('AGENTS.md')).not.toMatch(/^# /m);
  });

  it('give recipes that validate cleanly', async () => {
    const recipes = [...skill.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!);
    expect(recipes.length).toBeGreaterThanOrEqual(2);
    for (const recipe of recipes) {
      const result = await validateFigure(JSON.parse(recipe));
      expect(result.issues, recipe).toEqual([]);
    }
  });
});
