#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { argv, stderr, stdin, stdout } from 'node:process';
import { text } from 'node:stream/consumers';
import { parseArgs } from 'node:util';
import { figureJson } from './figure.ts';
import { isFormat, MIME } from './formats.ts';
import { render } from './index.ts';

const HELP = `Usage: holochart <command>

  export <figure.json|-> [-o <file|->]   Render in headless Chromium
  validate <figure.json|-> [--strict]   Check figure data, layout and config
  schema [-o <file|->]                  Print the built-in plot schema as JSON

Export flags:
  -o, --output <file>   Infer format from the file extension. Omit or use "-" for stdout.
  --format <format>     png (default), jpeg, webp, svg or pdf
  --width <px>          Figure width in CSS pixels
  --height <px>         Figure height in CSS pixels
  --scale <factor>      Raster resolution multiplier
  --transparent         Export without the default backgrounds
  --timeout <ms>        Budget for Chromium launch and for each render (default 30000)
  --executable-path <file>  Use an installed Chromium binary

Use "-" in place of the figure path to read JSON from stdin.
Install the matching Chromium browser with Playwright (see the package README).
`;

class UsageError extends Error {}

async function readInput(file: string): Promise<string> {
  return file === '-' ? text(stdin) : readFile(file, 'utf8');
}

async function output(file: string | undefined, value: string | Buffer): Promise<void> {
  if (file !== undefined && file !== '-') await writeFile(file, value);
  else
    await new Promise<void>((resolve, reject) =>
      stdout.write(value, (error) => (error ? reject(error) : resolve())),
    );
}

function number(flag: string, value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || (flag !== 'scale' && n < 1)) {
    throw new UsageError(`--${flag} must be a positive number`);
  }
  return n;
}

const sharedFlags = { help: { type: 'boolean', short: 'h' } } as const;
const outputFlag = { output: { type: 'string', short: 'o' } } as const;

function parse<const T extends NonNullable<Parameters<typeof parseArgs>[0]>>(config: T) {
  try {
    return parseArgs(config);
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}

async function main(args: string[]): Promise<number> {
  const [command, ...rest] = args;
  if (!command || command === '-h' || command === '--help') {
    await output(undefined, HELP);
    return 0;
  }
  switch (command) {
    case 'export': {
      const { values, positionals } = parse({
        args: rest,
        allowPositionals: true,
        options: {
          ...sharedFlags,
          ...outputFlag,
          format: { type: 'string' },
          width: { type: 'string' },
          height: { type: 'string' },
          scale: { type: 'string' },
          transparent: { type: 'boolean' },
          timeout: { type: 'string' },
          'executable-path': { type: 'string' },
        },
      } as const);
      if (values.help) {
        await output(undefined, HELP);
        return 0;
      }
      if (positionals.length !== 1) throw new UsageError('export needs one figure path or "-"');
      const ext = values.output ? extname(values.output).slice(1).toLowerCase() : '';
      const requested = values.format?.toLowerCase() ?? (ext || 'png');
      const format = requested === 'jpg' ? 'jpeg' : requested;
      if (!isFormat(format))
        throw new UsageError(
          `Unknown format "${requested}". Choose ${Object.keys(MIME).join(', ')}.`,
        );
      const bytes = await render(await readInput(positionals[0]!), {
        format,
        width: number('width', values.width),
        height: number('height', values.height),
        scale: number('scale', values.scale),
        timeout: number('timeout', values.timeout),
        transparent: values.transparent,
        executablePath: values['executable-path'],
      });
      await output(values.output, bytes);
      return 0;
    }
    case 'validate': {
      const { values, positionals } = parse({
        args: rest,
        allowPositionals: true,
        options: { ...sharedFlags, strict: { type: 'boolean' } },
      } as const);
      if (values.help) {
        await output(undefined, HELP);
        return 0;
      }
      if (positionals.length !== 1) throw new UsageError('validate needs one figure path or "-"');
      const h = await import('@mk7s/holochart');
      const figure = h.figureFromJSON(figureJson(await readInput(positionals[0]!)));
      const issues = h.validate(figure.data, figure.layout ?? {}, h.registry.core, {
        config: figure.config,
        datasets: figure.datasets,
      });
      if (issues.length === 0) await output(undefined, 'Figure is valid.\n');
      else
        for (const issue of issues)
          stderr.write(`${issue.severity}: ${issue.path}: ${issue.message}\n`);
      return issues.some((issue) => issue.severity === 'error' || values.strict === true) ? 1 : 0;
    }
    case 'schema': {
      const { values } = parse({ args: rest, options: { ...sharedFlags, ...outputFlag } } as const);
      if (values.help) {
        await output(undefined, HELP);
        return 0;
      }
      const { plotSchema, registry } = await import('@mk7s/holochart');
      await output(values.output, `${JSON.stringify(plotSchema(registry.core), null, 2)}\n`);
      return 0;
    }
    default:
      throw new UsageError(`Unknown command "${command}"`);
  }
}

main(argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    stderr.write(`holochart: ${error instanceof Error ? error.message : String(error)}\n`);
    if (error instanceof UsageError) stderr.write('See holochart --help.\n');
    process.exitCode = error instanceof UsageError ? 2 : 1;
  },
);
