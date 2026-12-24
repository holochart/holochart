#!/usr/bin/env node
/**
 * `holochart-mcp`: serve the Holochart MCP server over stdio (default) or streamable HTTP.
 *
 *   npx @mk7s/holochart-mcp                       # stdio, for a client that starts it
 *   npx @mk7s/holochart-mcp --http --port 3333    # http://127.0.0.1:3333/mcp
 */
import { createServer } from 'node:http';
import { argv, stderr } from 'node:process';
import { parseArgs } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createRenderer } from '@mk7s/holochart-export';
import { createHolochartServer, type HolochartServerOptions } from './server.ts';

const HELP = `Usage: holochart-mcp [--http [--port <n>] [--host <addr>]] [options]

  (no flags)               Serve over stdio, for an MCP client that starts the server
  --http                   Serve streamable HTTP at http://<host>:<port>/mcp
  --port <n>               HTTP port (default 3333)
  --host <addr>            HTTP address (default 127.0.0.1; anything else is reachable by others)
  --offline                Never fetch docs pages from mk7s.dev
  --executable-path <file> Chromium for render_figure and describe_figure
`;

const { values } = parseArgs({
  args: argv.slice(2),
  options: {
    help: { type: 'boolean', short: 'h' },
    http: { type: 'boolean' },
    port: { type: 'string' },
    host: { type: 'string' },
    offline: { type: 'boolean' },
    'executable-path': { type: 'string' },
  },
});

if (values.help) {
  stderr.write(HELP);
  process.exit(0);
}

const executablePath = values['executable-path'];
// One browser for every request, closed on exit.
const renderer = createRenderer({
  untrusted: true,
  ...(executablePath === undefined ? {} : { executablePath }),
});
const options: HolochartServerOptions = { renderer, offline: values.offline === true };

async function shutdown(): Promise<never> {
  await renderer.close();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

if (values.http) {
  const port = Number(values.port ?? 3333);
  const host = values.host ?? '127.0.0.1';
  const local = host === '127.0.0.1' || host === 'localhost' || host === '::1';
  const http = createServer((req, res) => {
    // Not `new URL()`, which throws on a request for `//` and would end the process.
    if (req.url?.split('?')[0] !== '/mcp') {
      res.writeHead(404).end();
      return;
    }
    // Stateless: a server and a transport per request (the SDK's recommended stateless setup).
    const server = createHolochartServer(options);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      // A page in the user's browser must not reach a local server by DNS rebinding.
      ...(local
        ? {
            enableDnsRebindingProtection: true,
            allowedHosts: [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`],
          }
        : {}),
    });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    server
      .connect(transport)
      .then(() => transport.handleRequest(req, res))
      .catch((error: unknown) => {
        stderr.write(`holochart-mcp: ${String(error)}\n`);
        if (!res.headersSent) res.writeHead(500).end();
      });
  });
  http.listen(port, host, () => stderr.write(`holochart-mcp: http://${host}:${port}/mcp\n`));
} else {
  await createHolochartServer(options).connect(new StdioServerTransport());
}
