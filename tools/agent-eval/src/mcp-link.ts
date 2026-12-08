/**
 * The Holochart MCP server in the same process, for the eval's MCP condition. It speaks JSON-RPC
 * to the server through a transport of its own, so the eval needs no MCP client package.
 */
import {
  createHolochartServer,
  type HolochartServerOptions,
} from '../../../packages/mcp/src/server.ts';
import type { ToolOutcome, ToolSpec } from './model.ts';

type Transport = Parameters<ReturnType<typeof createHolochartServer>['connect']>[0];
type Message = Record<string, unknown>;

interface ToolContent {
  readonly type: string;
  readonly text?: string;
  readonly data?: string;
  readonly mimeType?: string;
}

export interface McpLink {
  readonly tools: readonly ToolSpec[];
  call(id: string, name: string, args: unknown): Promise<ToolOutcome>;
  close(): Promise<void>;
}

/** Start the server and list its tools. */
export async function connectMcp(options: HolochartServerOptions = {}): Promise<McpLink> {
  const server = createHolochartServer({ offline: true, ...options });
  const pending = new Map<number, { resolve: (m: Message) => void }>();
  let next = 0;
  const transport = {
    async start() {},
    async send(message: Message) {
      const id = message['id'];
      if (typeof id === 'number' && pending.has(id)) {
        pending.get(id)!.resolve(message);
        pending.delete(id);
      }
    },
    async close() {
      transport.onclose?.();
    },
    onclose: undefined as (() => void) | undefined,
    onerror: undefined as ((error: Error) => void) | undefined,
    onmessage: undefined as ((message: Message) => void) | undefined,
  };
  await server.connect(transport as unknown as Transport);

  const request = (method: string, params: Message): Promise<Message> =>
    new Promise((resolve, reject) => {
      const id = ++next;
      pending.set(id, {
        resolve: (m) => {
          const error = m['error'] as { message?: string } | undefined;
          if (error) reject(new Error(`${method}: ${error.message ?? 'MCP error'}`));
          else resolve((m['result'] ?? {}) as Message);
        },
      });
      transport.onmessage?.({ jsonrpc: '2.0', id, method, params });
    });

  await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'holochart-agent-eval', version: '0.0.0' },
  });
  transport.onmessage?.({ jsonrpc: '2.0', method: 'notifications/initialized' });

  const listed = (await request('tools/list', {}))['tools'] as {
    name: string;
    description?: string;
    inputSchema: Record<string, unknown>;
  }[];
  const tools: ToolSpec[] = listed.map((t) => ({
    name: t.name,
    description: t.description ?? '',
    inputSchema: t.inputSchema,
  }));

  return {
    tools,
    async call(id, name, args) {
      try {
        const result = await request('tools/call', { name, arguments: args ?? {} });
        const content = (result['content'] ?? []) as ToolContent[];
        const images = content
          .filter((c) => c.type === 'image' && c.data)
          .map((c) => ({ mediaType: c.mimeType ?? 'image/png', data: c.data! }));
        return {
          id,
          text: content
            .filter((c) => c.type === 'text')
            .map((c) => c.text ?? '')
            .join('\n'),
          isError: result['isError'] === true,
          ...(images.length ? { images } : {}),
        };
      } catch (error) {
        return { id, text: error instanceof Error ? error.message : String(error), isError: true };
      }
    },
    close: () => server.close(),
  };
}
