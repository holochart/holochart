/**
 * What the harness needs from a model (backlogv3 V3-AG9): a conversation it can send a request
 * and tool results to. The model keeps its own history, so an adapter can send back exactly what
 * its API returned (thinking blocks included) without the harness knowing their shape.
 */

/** A tool the model may call, with its JSON Schema. */
export interface ToolSpec {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
}

export interface ToolCall {
  readonly id: string;
  readonly name: string;
  readonly input: unknown;
}

/** A tool's result as the model is shown it. */
export interface ToolOutcome {
  readonly id: string;
  readonly text: string;
  readonly isError: boolean;
  /** Images the tool returned (`render_figure`), base64. */
  readonly images?: readonly { readonly mediaType: string; readonly data: string }[];
}

export interface Usage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/** One reply: its text, the tools it calls, and what it cost. */
export interface ModelTurn {
  readonly text: string;
  readonly toolCalls: readonly ToolCall[];
  readonly usage: Usage;
  /** Why the reply ended, as the API says it (`end_turn`, `tool_use`, `max_tokens`, …). */
  readonly stop: string;
  /** The model that wrote the reply, when the API says (a fallback model may have). */
  readonly servedBy?: string;
}

export interface Conversation {
  /** The first message (`text`) or the results of the last turn's tool calls. */
  send(
    input: { readonly text: string } | { readonly toolResults: readonly ToolOutcome[] },
  ): Promise<ModelTurn>;
}

export interface Model {
  /** Recorded in reports, e.g. `claude-opus-5-5`. */
  readonly name: string;
  start(setup: { readonly system: string; readonly tools: readonly ToolSpec[] }): Conversation;
}
