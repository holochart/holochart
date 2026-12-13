/**
 * Deterministic models for testing the harness itself (backlogv3 V3-AG9). No network, no key.
 */
import type { Conversation, Model, ModelTurn, ToolOutcome } from './model.ts';
import { systemPrompt } from './runner.ts';
import { TASKS, type EvalTask } from './tasks.ts';

/** About four characters a token, so reports have numbers of the right size. */
const tokens = (text: string): number => Math.ceil(text.length / 4);

/** The task whose request opens `prompt`. */
function taskFor(prompt: string, tasks: readonly EvalTask[]): EvalTask {
  const task = tasks.find((t) => prompt.startsWith(t.request));
  if (!task) throw new Error(`No task for the prompt: ${prompt.slice(0, 80)}`);
  return task;
}

const fenced = (value: unknown): string =>
  `Here is the figure.\n\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;

/**
 * Answers every task with its reference answer. With tools (the MCP condition) it first calls
 * `validate_figure` on the answer, and answers after reading the result, as an agent following
 * the docs' loop would.
 */
export function referenceModel(
  options: {
    readonly tasks?: readonly EvalTask[];
    /** Replace the answer for some tasks, to test failures. */
    readonly answer?: (task: EvalTask) => unknown;
    /** Render a reference program when the runner asks for D3. */
    readonly script?: (task: EvalTask) => string;
  } = {},
): Model {
  const tasks = options.tasks ?? TASKS;
  return {
    name: 'fake-reference',
    start({ system, tools }): Conversation {
      let task: EvalTask | undefined;
      let sent = tokens(system);
      const validates = tools.some((t) => t.name === 'validate_figure');
      const script = system === systemPrompt('d3') ? options.script : undefined;
      const reply = (text: string, toolCalls: ModelTurn['toolCalls'] = []): ModelTurn => ({
        text,
        toolCalls,
        usage: {
          inputTokens: sent,
          outputTokens: tokens(text) + tokens(JSON.stringify(toolCalls)),
        },
        stop: toolCalls.length ? 'tool_use' : 'end_turn',
      });
      return {
        async send(input) {
          if ('text' in input) {
            task = taskFor(input.text, tasks);
            sent += tokens(input.text);
            if (script) return reply(['```js', script(task), '```'].join('\n'));
            const answer = options.answer ? options.answer(task) : task.reference;
            if (validates) {
              return reply('Checking the figure first.', [
                { id: `call-${task.id}`, name: 'validate_figure', input: { figure: answer } },
              ]);
            }
            return reply(fenced(answer));
          }
          if (!task) throw new Error('Tool results before the request');
          sent += input.toolResults.reduce((n: number, r: ToolOutcome) => n + tokens(r.text), 0);
          return reply(fenced(options.answer ? options.answer(task) : task.reference));
        },
      };
    },
  };
}
