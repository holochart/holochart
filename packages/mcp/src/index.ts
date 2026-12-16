/**
 * An MCP server for Holochart (backlogv3 V3-AG4): validate, render, describe and search charts
 * from any MCP client. Run it with `npx @mk7s/holochart-mcp`, or embed it:
 *
 * ```ts
 * import { createHolochartServer } from '@mk7s/holochart-mcp';
 * import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
 *
 * await createHolochartServer().connect(new StdioServerTransport());
 * ```
 * @packageDocumentation
 */
export { createHolochartServer, loadExamples } from './server.ts';
export type { HolochartServerOptions } from './server.ts';
export { APP_MIME_TYPE, APP_PROTOCOL_VERSION, APP_URI, appHtml } from './app.ts';
export { searchExamples } from './examples.ts';
export type { ExampleEntry } from './examples.ts';
