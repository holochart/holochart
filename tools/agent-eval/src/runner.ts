/**
 * Runs the tasks against a model under each condition and grades the answers (backlogv3 V3-AG9).
 *
 * The Holochart conditions vary what the model is given besides the request:
 * - `none`: nothing; what the model knows of Holochart already.
 * - `llms`: the docs index for agents, `llms.txt` (V3-AG1), in the system prompt.
 * - `examples`: the gallery examples that best match the request, with their figures, before the
 *   task (V3-AG7): what a search of `examples.json` gives.
 * - `mcp`: the Holochart MCP server's tools (V3-AG4), in the same process.
 *
 * The opt-in `plotly` and `d3` conditions ask for answers using those libraries.
 */
import { searchExamples, type ExampleEntry } from '../../../packages/mcp/src/examples.ts';
import type { HolochartServerOptions } from '../../../packages/mcp/src/server.ts';
import {
  checkAnswer,
  extractAnswer,
  extractScript,
  type CheckResult,
  type Describer,
} from './checks.ts';
import { connectMcp, type McpLink } from './mcp-link.ts';
import type { Model, ModelTurn, ToolSpec } from './model.ts';
import { TASKS, type EvalTask, type Family } from './tasks.ts';

export type Condition = 'none' | 'llms' | 'examples' | 'mcp' | 'plotly' | 'd3';
export const CONDITIONS: readonly Condition[] = ['none', 'llms', 'examples', 'mcp'];

/** Gallery examples shown per task in the `examples` condition. */
export const EXAMPLES_PER_TASK = 3;

type Grader = (task: EvalTask, answer: unknown) => Promise<CheckResult[]>;

export interface RunOptions {
  readonly model: Model;
  /** Draws each answer and returns its description; the renderer's `describe` in real runs. */
  readonly describe: Describer;
  /** Grades a Plotly.js figure in the opt-in comparison. */
  readonly plotlyGrade?: Grader;
  /** Grades the JavaScript code for the D3 comparison. */
  readonly d3Grade?: Grader;
  readonly tasks?: readonly EvalTask[];
  readonly conditions?: readonly Condition[];
  /** `llms.txt`, for the `llms` condition. */
  readonly llmsText?: string;
  /** The gallery index, for the `examples` condition. */
  readonly examples?: readonly ExampleEntry[];
  /** For the MCP server of the `mcp` condition (its renderer, chiefly). */
  readonly mcp?: HolochartServerOptions;
  /** Model calls allowed per task. Default 8. */
  readonly maxTurns?: number;
  /** Tasks run at once. Default 4. */
  readonly concurrency?: number;
  /** Called as each task finishes, for progress output. */
  readonly onResult?: (run: TaskRun) => void;
  /** The date recorded in the report. Default today. */
  readonly date?: Date;
}

export interface TaskRun {
  readonly task: string;
  readonly family: Family;
  readonly condition: Condition;
  readonly pass: boolean;
  readonly checks: readonly CheckResult[];
  /** Model calls. */
  readonly turns: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** Tools called, in order. */
  readonly toolCalls: readonly string[];
  /** Why the last reply ended. */
  readonly stop: string;
  /** Models that wrote replies, when the model reports it; more than one means a fallback ran. */
  readonly servedBy: readonly string[];
  readonly answer?: unknown;
  /** The task's {@link EvalTask.knownGap}: no answer can pass it today. */
  readonly knownGap?: string;
  /** The model call failed (network, API error); the task counts as failed. */
  readonly error?: string;
}

export interface EvalRun {
  readonly model: string;
  /** `YYYY-MM-DD`. */
  readonly date: string;
  readonly conditions: readonly Condition[];
  readonly tasks: number;
  readonly runs: readonly TaskRun[];
}

function figureSystem(library: 'Holochart' | 'Plotly.js'): string {
  return [
    `You make charts with ${library}, a JavaScript charting library.`,
    `Answer each request with one ${library} figure as JSON in a \`\`\`json code block, as the last thing in your reply.`,
    'The figure must contain the data it shows.',
  ].join(' ');
}

const BASE_SYSTEM = figureSystem('Holochart');

/** The system prompt for a condition. */
export function systemPrompt(condition: Condition, llmsText = ''): string {
  switch (condition) {
    case 'none':
      return BASE_SYSTEM;
    case 'llms':
      return `${BASE_SYSTEM}\n\nHolochart's documentation index for agents (llms.txt) follows.\n\n<llms.txt>\n${llmsText}\n</llms.txt>`;
    case 'examples':
      return `${BASE_SYSTEM}\n\nGallery examples that may help follow the request. Take from them how a figure is written, not their data.`;
    case 'mcp':
      return `${BASE_SYSTEM}\n\nYou have the Holochart MCP server's tools. Use them as you see fit before you answer.`;
    case 'plotly':
      return figureSystem('Plotly.js');
    case 'd3':
      return [
        'You make charts with D3.js. Answer with one JavaScript program in a final ```js code block.',
        'Include the data in the program. D3 v7 is available as the global d3.',
        'Draw the complete SVG inside #chart on an 800 × 500 page.',
        'Use path elements tagged data-mark="line" for data lines and rect elements tagged data-mark="bar" for data bars.',
        'Use circle elements tagged data-mark="point" for scatter points and line elements tagged data-mark="error" for error bars.',
        'Tag each legend key rect with data-mark="legend-key".',
        'Include any requested category labels as visible SVG text.',
      ].join(' ');
  }
}

/** The user message for a task: the request and the table. */
export function taskPrompt(task: EvalTask): string {
  return [
    task.request,
    '',
    `The data, as the columns of a table named "${task.dataset.name}":`,
    '```json',
    JSON.stringify(task.dataset.columns),
    '```',
  ].join('\n');
}

/** The examples with a figure that best match a task's request, for its user message. */
export function examplesPrompt(task: EvalTask, examples: readonly ExampleEntry[]): string {
  const withFigure = examples.filter((e) => e.figure !== undefined);
  return searchExamples(withFigure, task.request, EXAMPLES_PER_TASK)
    .map((e) =>
      [
        `<example id="${e.id}">`,
        `${e.title}. ${e.description}`,
        '```json',
        JSON.stringify(e.figure),
        '```',
        '</example>',
      ].join('\n'),
    )
    .join('\n\n');
}

async function runTask(
  task: EvalTask,
  condition: Condition,
  options: RunOptions,
  link: McpLink | undefined,
  grade: Grader,
): Promise<TaskRun> {
  const tools: readonly ToolSpec[] = link?.tools ?? [];
  const maxTurns = options.maxTurns ?? 8;
  const conversation = options.model.start({
    system: systemPrompt(condition, options.llmsText),
    tools,
  });
  const toolCalls: string[] = [];
  const servedBy = new Set<string>();
  let turns = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let last: ModelTurn | undefined;
  const base = {
    task: task.id,
    family: task.family,
    condition,
    ...(task.knownGap ? { knownGap: task.knownGap } : {}),
  };
  try {
    const shown = condition === 'examples' ? examplesPrompt(task, options.examples ?? []) : '';
    last = await conversation.send({
      text: [taskPrompt(task), shown].filter(Boolean).join('\n\n'),
    });
    for (;;) {
      turns++;
      if (last.servedBy) servedBy.add(last.servedBy);
      inputTokens += last.usage.inputTokens;
      outputTokens += last.usage.outputTokens;
      if (last.toolCalls.length === 0 || !link || turns >= maxTurns) break;
      const results = await Promise.all(
        last.toolCalls.map((call) => {
          toolCalls.push(call.name);
          return link.call(call.id, call.name, call.input);
        }),
      );
      last = await conversation.send({ toolResults: results });
    }
  } catch (error) {
    return {
      ...base,
      pass: false,
      checks: [],
      turns,
      inputTokens,
      outputTokens,
      toolCalls,
      stop: last?.stop ?? 'error',
      servedBy: [...servedBy],
      error: error instanceof Error ? error.message : String(error),
    };
  }
  const answer = condition === 'd3' ? extractScript(last.text) : extractAnswer(last.text);
  const checks = await grade(task, answer);
  return {
    ...base,
    pass: checks.every((c) => c.pass),
    checks,
    turns,
    inputTokens,
    outputTokens,
    toolCalls,
    stop: last.stop,
    servedBy: [...servedBy],
    ...(answer === undefined ? {} : { answer }),
  };
}

/** Run `work` over `items`, at most `limit` at a time, keeping the input order. */
async function pool<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await work(items[i] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}

/** Run every task under every condition. */
export async function runEval(options: RunOptions): Promise<EvalRun> {
  const tasks = options.tasks ?? TASKS;
  const conditions = options.conditions ?? CONDITIONS;
  if (conditions.includes('llms') && !options.llmsText) {
    throw new Error('The llms condition needs llmsText');
  }
  if (conditions.includes('examples') && !options.examples?.length) {
    throw new Error('The examples condition needs examples');
  }
  const gradeHolochart: Grader = (task, answer) => checkAnswer(task, answer, options.describe);
  const graders = {
    none: gradeHolochart,
    llms: gradeHolochart,
    examples: gradeHolochart,
    mcp: gradeHolochart,
    plotly: options.plotlyGrade,
    d3: options.d3Grade,
  };
  const missing = conditions.find((condition) => !graders[condition]);
  if (missing) throw new Error(`The ${missing} condition needs a grader`);
  const runs: TaskRun[] = [];
  for (const condition of conditions) {
    const link = condition === 'mcp' ? await connectMcp(options.mcp) : undefined;
    try {
      runs.push(
        ...(await pool(tasks, options.concurrency ?? 4, async (task) => {
          const run = await runTask(task, condition, options, link, graders[condition]!);
          options.onResult?.(run);
          return run;
        })),
      );
    } finally {
      await link?.close();
    }
  }
  return {
    model: options.model.name,
    date: (options.date ?? new Date()).toISOString().slice(0, 10),
    conditions,
    tasks: tasks.length,
    runs,
  };
}
