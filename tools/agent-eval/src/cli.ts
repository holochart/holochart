/**
 * The agent eval's command line (backlogv3 V3-AG9).
 *
 * Check the harness and the tasks, with no model and no API (every task's reference answer must
 * pass every check, in headless Chromium):
 *
 *   pnpm agent-eval --self-check
 *
 * A Claude run uses one paid conversation per task and condition, with up to eight requests by
 * default. The `llms` condition sends llms.txt, which is cached after the first request.
 * Without `--yes` the command prints the plan.
 *
 *   pnpm add -Dw @anthropic-ai/sdk          # once; the SDK is not a dependency of the repo
 *   ant auth login                          # or set ANTHROPIC_API_KEY
 *   pnpm agent-eval --model claude-opus-5-5 --yes
 *
 * Options:
 *   --model <id>          Claude model ID (default claude-opus-5-5)
 *   --effort <level>      low | medium | high | xhigh | max (default: the model's own)
 *   --conditions <list>   none,llms,examples,mcp (default all four); add plotly or d3 for comparable tasks
 *   --tasks <list>        task IDs to run (default all)
 *   --family <list>       chart families to run, e.g. line,map
 *   --max-turns <n>       model calls per task (default 8)
 *   --concurrency <n>     tasks at once (default 4)
 *   --llms <file>         llms.txt to use (default: built from apps/docs)
 *   --out <dir>           where reports go (default docs/agent-eval; --self-check: none)
 *   --no-fallbacks        do not let another model answer a declined request
 *   --yes                 really call the API
 *
 * Reports are `<date>-<model>.json` and `.md` in the output directory.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createRenderer } from '../../../packages/export/src/index.ts';
import { buildExampleIndex } from '../../gallery-gen/src/example-index.ts';
import { claudeModel, DEFAULT_CLAUDE_MODEL, type Effort } from './claude.ts';
import { createD3Grader, D3_TASK_IDS } from './d3-compare.ts';
import { d3Reference } from './d3-reference.ts';
import { referenceModel } from './fake-model.ts';
import { createPlotlyGrader, PLOTLY_TASK_IDS } from './plotly-compare.ts';
import { markdown, writeReport } from './report.ts';
import { CONDITIONS, runEval, type Condition, type TaskRun } from './runner.ts';
import { FAMILIES, TASKS, type Family } from './tasks.ts';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const EFFORTS: readonly Effort[] = ['low', 'medium', 'high', 'xhigh', 'max'];

const { values } = parseArgs({
  options: {
    'self-check': { type: 'boolean', default: false },
    model: { type: 'string', default: DEFAULT_CLAUDE_MODEL },
    effort: { type: 'string' },
    conditions: { type: 'string' },
    tasks: { type: 'string' },
    family: { type: 'string' },
    'max-turns': { type: 'string', default: '8' },
    concurrency: { type: 'string', default: '4' },
    llms: { type: 'string' },
    out: { type: 'string' },
    'no-fallbacks': { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
  },
});

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

const list = (value: string | undefined): string[] | undefined =>
  value
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const conditions = (list(values.conditions) ?? CONDITIONS) as readonly Condition[];
const comparisons = [
  { condition: 'plotly', taskIds: PLOTLY_TASK_IDS },
  { condition: 'd3', taskIds: D3_TASK_IDS },
] as const;
for (const c of conditions) {
  if (!CONDITIONS.includes(c) && !comparisons.some(({ condition }) => c === condition))
    fail(`Unknown condition '${c}'`);
}
const requestedComparisons = comparisons.filter(({ condition }) => conditions.includes(condition));
const comparePlotly = conditions.includes('plotly');
const compareD3 = conditions.includes('d3');

const families = list(values.family) as Family[] | undefined;
for (const f of families ?? []) if (!FAMILIES.includes(f)) fail(`Unknown family '${f}'`);
const ids = list(values.tasks);
for (const id of ids ?? []) {
  if (!TASKS.some((t) => t.id === id)) fail(`Unknown task '${id}'`);
  for (const { condition, taskIds } of requestedComparisons)
    if (!taskIds.has(id)) fail(`Task '${id}' has no ${condition} comparison`);
}
const tasks = TASKS.filter(
  (t) =>
    (!ids || ids.includes(t.id)) &&
    (!families || families.includes(t.family)) &&
    requestedComparisons.every(({ taskIds }) => taskIds.has(t.id)),
);
if (requestedComparisons.length && tasks.length === 0)
  fail('No shared comparison tasks match the selection');

const effort = values.effort as Effort | undefined;
if (effort && !EFFORTS.includes(effort)) fail(`--effort is one of ${EFFORTS.join(', ')}`);
const maxTurns = Number(values['max-turns']);
const concurrency = Number(values.concurrency);
if (!Number.isInteger(maxTurns) || maxTurns < 1) fail('--max-turns must be a positive integer');
if (!Number.isInteger(concurrency) || concurrency < 1)
  fail('--concurrency must be a positive integer');

const selfCheck = values['self-check'];
if (!selfCheck && !values.yes) {
  console.log(
    `Would run ${values.model}${effort ? ` at ${effort} effort` : ''} on ${tasks.length} tasks × ${conditions.length} conditions (${conditions.join(', ')}): ${tasks.length * conditions.length} conversations of up to ${maxTurns} requests each, through the Claude API.`,
  );
  console.log(
    'This costs money. Add --yes to run it, or use --self-check to test the harness offline.',
  );
  process.exit(0);
}

/** llms.txt from a file, or built from the docs sources as the docs build does. */
async function llmsText(): Promise<string> {
  if (values.llms) return readFileSync(values.llms, 'utf8');
  // Not a static import: the docs' build code is not part of this tool's type check.
  const url = new URL('../../../apps/docs/.vitepress/llms.ts', import.meta.url).href;
  const { buildLlms } = (await import(url)) as {
    buildLlms(options: { docsRoot: string; repoRoot: string; base: string; origin: string }): {
      files: Map<string, string>;
    };
  };
  const built = buildLlms({
    docsRoot: path.join(REPO, 'apps/docs'),
    repoRoot: REPO,
    base: '/holochart/',
    origin: 'https://mk7s.dev',
  });
  const text = built.files.get('llms.txt');
  if (!text) throw new Error('The docs build produced no llms.txt');
  return text;
}

const renderer = createRenderer({ untrusted: true });
let plotly: Awaited<ReturnType<typeof createPlotlyGrader>> | undefined;
const progress = (run: TaskRun): void => {
  const failed = run.checks.find((c) => !c.pass);
  const why = run.error ?? (failed ? `${failed.name}: ${failed.detail}` : '');
  console.log(
    `${run.pass ? 'pass' : 'FAIL'}  ${run.condition.padEnd(8)}  ${run.task.padEnd(28)}  ${run.turns} turn(s)  ${why}`,
  );
};

try {
  if (comparePlotly) plotly = await createPlotlyGrader(tasks.some((task) => task.family === 'map'));
  const d3Grade = compareD3 ? await createD3Grader() : undefined;
  const run = await runEval({
    model: selfCheck
      ? referenceModel({ tasks, ...(compareD3 ? { script: d3Reference } : {}) })
      : claudeModel({
          model: values.model,
          ...(effort ? { effort } : {}),
          fallbacks: !values['no-fallbacks'],
        }),
    describe: (figure) => renderer.describe(figure),
    ...(plotly ? { plotlyGrade: plotly.grade } : {}),
    ...(d3Grade ? { d3Grade } : {}),
    tasks,
    conditions,
    ...(conditions.includes('llms') ? { llmsText: await llmsText() } : {}),
    ...(conditions.includes('examples') ? { examples: await buildExampleIndex() } : {}),
    mcp: { renderer },
    maxTurns,
    concurrency,
    onResult: progress,
  });
  const out = values.out ?? (selfCheck ? undefined : path.join(REPO, 'docs/agent-eval'));
  if (out) {
    const files = writeReport(run, out);
    console.log(
      `\nWrote ${path.relative(process.cwd(), files.md)} and ${path.relative(process.cwd(), files.json)}`,
    );
  } else {
    console.log(`\n${markdown(run)}`);
  }
  if (selfCheck) {
    // A reference answer must pass, unless its task is a known gap; a gap that passes is closed.
    const broken = run.runs.filter((r) => !r.pass && !r.knownGap);
    const closed = run.runs.filter((r) => r.pass && r.knownGap);
    for (const r of broken)
      console.error(`Task ${r.task} (${r.condition}): its reference answer fails.`);
    for (const r of closed) console.error(`Task ${r.task} passes now: remove its knownGap.`);
    if (broken.length || closed.length) process.exitCode = 1;
  }
} finally {
  await Promise.all([renderer.close(), plotly?.close()]);
}
