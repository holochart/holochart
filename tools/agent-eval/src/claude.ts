/**
 * A Claude model for the eval (backlogv3 V3-AG9), through the official Anthropic SDK.
 *
 * The SDK is not a dependency of the repository: install it before a real run
 * (`pnpm add -Dw @anthropic-ai/sdk`). It is loaded only when a run starts, so the harness and its
 * tests work without it. The few SDK shapes used here are written out below for the same reason;
 * once the SDK is installed they can be replaced by its own types.
 *
 * Credentials come from the environment as the SDK reads them: an `ant auth login` profile or
 * `ANTHROPIC_API_KEY`.
 */
import type { Conversation, Model, ModelTurn, ToolOutcome } from './model.ts';

/** The default model: the current Claude Opus. */
export const DEFAULT_CLAUDE_MODEL = 'claude-opus-5-5';

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface ClaudeOptions {
  /** A model ID from the Claude models table, e.g. `claude-opus-5-5` or `claude-sonnet-5-5`. */
  readonly model?: string;
  /** `output_config.effort`; the model's default when absent (`medium` on Claude Opus 5.5). */
  readonly effort?: Effort;
  /** Per reply. Default 16,000. */
  readonly maxTokens?: number;
  /**
   * Let the API answer a declined request with another model (`fallbacks: "default"`). Default
   * `true`; a turn a fallback model served is recorded in the turn's `servedBy`.
   */
  readonly fallbacks?: boolean;
}

// --- The SDK shapes this file uses -------------------------------------------------------------

interface ContentBlock {
  readonly type: string;
  readonly text?: string;
  readonly id?: string;
  readonly name?: string;
  readonly input?: unknown;
}

interface MessageResponse {
  readonly model: string;
  readonly content: readonly ContentBlock[];
  readonly stop_reason: string | null;
  readonly usage: {
    readonly input_tokens: number;
    readonly output_tokens: number;
    readonly cache_creation_input_tokens?: number | null;
    readonly cache_read_input_tokens?: number | null;
  };
}

interface MessageParam {
  readonly role: 'user' | 'assistant';
  readonly content: string | readonly unknown[];
}

interface AnthropicClient {
  readonly beta: {
    readonly messages: { create(params: Record<string, unknown>): Promise<MessageResponse> };
  };
}

const SDK = '@anthropic-ai/sdk';

async function loadClient(): Promise<AnthropicClient> {
  let mod: { default: new () => AnthropicClient };
  try {
    mod = (await import(/* @vite-ignore */ SDK)) as typeof mod;
  } catch (cause) {
    throw new Error(
      'The Anthropic SDK is not installed. Run `pnpm add -Dw @anthropic-ai/sdk` before a real run.',
      { cause },
    );
  }
  return new mod.default();
}

function toolResultBlock(r: ToolOutcome): Record<string, unknown> {
  return {
    type: 'tool_result',
    tool_use_id: r.id,
    is_error: r.isError,
    content: [
      { type: 'text', text: r.text || '(no text)' },
      ...(r.images ?? []).map((image) => ({
        type: 'image',
        source: { type: 'base64', media_type: image.mediaType, data: image.data },
      })),
    ],
  };
}

/** A Claude model. Nothing is sent until a conversation's first `send`. */
export function claudeModel(options: ClaudeOptions = {}): Model {
  const model = options.model ?? DEFAULT_CLAUDE_MODEL;
  let client: Promise<AnthropicClient> | undefined;
  return {
    name: options.effort ? `${model}-${options.effort}` : model,
    start({ system, tools }): Conversation {
      const messages: MessageParam[] = [];
      return {
        async send(input): Promise<ModelTurn> {
          messages.push({
            role: 'user',
            content: 'text' in input ? input.text : input.toolResults.map(toolResultBlock),
          });
          client ??= loadClient();
          const response = await (
            await client
          ).beta.messages.create({
            model,
            max_tokens: options.maxTokens ?? 16_000,
            // The system prompt (with llms.txt, the largest part) is the same for every task of a
            // condition, so it is cached.
            system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
            messages,
            ...(tools.length
              ? {
                  tools: tools.map((t) => ({
                    name: t.name,
                    description: t.description,
                    input_schema: t.inputSchema,
                  })),
                }
              : {}),
            ...(options.effort ? { output_config: { effort: options.effort } } : {}),
            ...(options.fallbacks === false
              ? {}
              : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
          });
          // Sent back as returned: thinking and fallback blocks must stay as they are.
          messages.push({ role: 'assistant', content: response.content });
          const u = response.usage;
          return {
            text: response.content
              .filter((b) => b.type === 'text')
              .map((b) => b.text ?? '')
              .join('\n'),
            toolCalls: response.content
              .filter((b) => b.type === 'tool_use')
              .map((b) => ({ id: b.id ?? '', name: b.name ?? '', input: b.input })),
            usage: {
              inputTokens:
                u.input_tokens +
                (u.cache_creation_input_tokens ?? 0) +
                (u.cache_read_input_tokens ?? 0),
              outputTokens: u.output_tokens,
            },
            stop: response.stop_reason ?? 'unknown',
            servedBy: response.model,
          };
        },
      };
    },
  };
}
