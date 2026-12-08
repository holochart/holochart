#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { argv, stderr, stdin, stdout } from 'node:process';
import { text } from 'node:stream/consumers';
import { parseArgs } from 'node:util';
import type { Issue } from '@mk7s/holochart-core';
import { convertPlotlyFigure, repairFigure, validateFigure } from './agent.ts';
import { descriptionMarkdown } from './describe.ts';
import { figureJson } from './figure.ts';
import { isFormat, MIME } from './formats.ts';
import { describeFigure, refreshDeck, render } from './index.ts';
import { shareLink } from './share.ts';

const HELP = `Usage: holochart <command>

  validate <figure.json|->   Check a figure: every issue, with a fix and a docs link
  render <figure.json|->     Render in headless Chromium (alias: export)
  refresh <deck.pptx>        Update linked chart pictures in a copy of a PowerPoint deck
  describe <figure.json|->   The chart's accessible name, summary and data tables
  share <figure.json|->      Print a private fragment link without uploading the figure
  convert <plotly.json|->    A Plotly figure in, a Holochart figure and a loss report out
  schema [-o <file|->]       Print the built-in plot schema as JSON

Figures are untrusted by default: size limits apply, and links, outside URLs and custom
modebar buttons are removed (config.untrusted). Pass --trusted for a figure you wrote.

Validate flags:
  --format <text|json>  Issues as text (default) or as one JSON report on stdout
  --fix                 Apply the safe fixes; write the figure to -o (or stdout)
  --fixes <safe|all>    With --fix: also apply the guesses (nearest name or value)
  --no-suspicious       Skip the checks for valid figures that are probably wrong
  --strict              Exit 1 on warnings too
  Exit code 1 when an error remains.

Render flags:
  -o, --output <file>   Infer format from the file extension. Omit or use "-" for stdout.
  --format <format>     png (default), jpeg, webp, svg, pdf or pptx
  --poster              Use -o <stem> to write a static poster and accessible HTML fragment
  --width <px>          Figure width in CSS pixels
  --height <px>         Figure height in CSS pixels
  --scale <factor>      Raster resolution multiplier
  --preset <name>       slide-16:9 or slide-4:3
  --projection <size>   standard or large text with a slide preset
  --share-url <url>      In PPTX notes. Repeat in slide order, using an empty string for no link.
  --transparent         Export without the default backgrounds
  --timeout <ms>        Budget for Chromium launch and for each render (default 30000)
  --executable-path <file>  Use an installed Chromium binary

Describe flags: --format <markdown|json>, --timeout, --executable-path.
Refresh flags: -o <new.pptx|->, --share-base <url> (repeatable), --revisions <json>,
--projection <standard|large>, --timeout, --executable-path. The revisions file maps previous
published short URLs to the ones issued after republishing.
Share flags: --viewer <url> overrides the hosted viewer. Use -o to save the link.
Convert flags: -o <file> for the figure (default stdout), --report <file|-> for the JSON
report (default: a text summary on stderr).

Use "-" in place of the figure path to read JSON from stdin.
For PPTX, the input can also be a JSON array of figures, or { "slides": [...], "shareUrls": [...] }.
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

const sharedFlags = {
  help: { type: 'boolean', short: 'h' },
  trusted: { type: 'boolean' },
} as const;
const browserFlags = {
  timeout: { type: 'string' },
  'executable-path': { type: 'string' },
} as const;

/** An issue for JSON output: a long array value is cut to its first items. */
function jsonIssue(issue: Issue): Issue {
  const v = issue.value;
  const long = (Array.isArray(v) || ArrayBuffer.isView(v)) && (v as ArrayLike<unknown>).length > 10;
  if (!long && !ArrayBuffer.isView(v)) return issue;
  const list = Array.from(v as ArrayLike<unknown>);
  return {
    ...issue,
    value: long ? { length: list.length, first: list.slice(0, 10) } : list,
  };
}

function textIssue(issue: Issue): string {
  const lines = [`${issue.severity}: ${issue.path}: ${issue.message}`];
  if (issue.fix) lines.push(`  fix${issue.fix.safe ? '' : ' (a guess)'}: ${issue.fix.description}`);
  if (issue.url) lines.push(`  see: ${issue.url}`);
  return `${lines.join('\n')}\n`;
}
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
    case 'refresh': {
      const { values, positionals } = parse({
        args: rest,
        allowPositionals: true,
        options: {
          ...outputFlag,
          ...browserFlags,
          help: sharedFlags.help,
          projection: { type: 'string' },
          'share-base': { type: 'string', multiple: true },
          revisions: { type: 'string' },
        },
      } as const);
      if (values.help) {
        await output(undefined, HELP);
        return 0;
      }
      if (positionals.length !== 1 || !values.output)
        throw new UsageError('refresh needs one input deck and -o <new.pptx|->');
      const projection = values.projection;
      if (projection !== undefined && projection !== 'standard' && projection !== 'large')
        throw new UsageError('--projection is standard or large');
      let revisions: Record<string, string> | undefined;
      if (values.revisions) {
        const parsed: unknown = JSON.parse(await readInput(values.revisions));
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          Array.isArray(parsed) ||
          Object.values(parsed).some((value) => typeof value !== 'string')
        )
          throw new UsageError('--revisions must be a JSON object mapping old URLs to new URLs');
        revisions = parsed as Record<string, string>;
      }
      const bytes = await readFile(positionals[0]!);
      const result = await refreshDeck(bytes, {
        shareBases: values['share-base'],
        revisions,
        projection,
        timeout: number('timeout', values.timeout),
        executablePath: values['executable-path'],
      });
      if (values.output === '-') await output('-', result.deck);
      else await writeFile(values.output, result.deck, { flag: 'wx' });
      stderr.write(`Refreshed ${result.updated} chart picture(s).\n`);
      return 0;
    }
    case 'share': {
      const { values, positionals } = parse({
        args: rest,
        allowPositionals: true,
        options: { ...outputFlag, help: sharedFlags.help, viewer: { type: 'string' } },
      } as const);
      if (values.help) {
        await output(undefined, HELP);
        return 0;
      }
      if (positionals.length !== 1) throw new UsageError('share needs one figure path or "-"');
      const link = await shareLink(await readInput(positionals[0]!), values.viewer);
      await output(values.output, `${link}\n`);
      return 0;
    }
    case 'export':
    case 'render': {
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
          preset: { type: 'string' },
          projection: { type: 'string' },
          'share-url': { type: 'string', multiple: true },
          transparent: { type: 'boolean' },
          poster: { type: 'boolean' },
          ...browserFlags,
        },
      } as const);
      if (values.help) {
        await output(undefined, HELP);
        return 0;
      }
      if (positionals.length !== 1) throw new UsageError(`${command} needs one figure path or "-"`);
      if (values.poster) {
        if (!values.output || values.output === '-')
          throw new UsageError('--poster needs -o <output stem> for the image and HTML files');
        if (
          values.format ||
          values.scale ||
          values.preset ||
          values.projection ||
          values['share-url']
        )
          throw new UsageError(
            '--poster chooses its own format and scale and cannot use slide flags',
          );
        const { writePoster } = await import('./poster.ts');
        await writePoster(await readInput(positionals[0]!), values.output, {
          width: number('width', values.width),
          height: number('height', values.height),
          timeout: number('timeout', values.timeout),
          transparent: values.transparent,
          executablePath: values['executable-path'],
          untrusted: values.trusted !== true,
        });
        return 0;
      }
      const ext = values.output ? extname(values.output).slice(1).toLowerCase() : '';
      const requested = values.format?.toLowerCase() ?? (ext || 'png');
      const format = requested === 'jpg' ? 'jpeg' : requested;
      if (!isFormat(format))
        throw new UsageError(
          `Unknown format "${requested}". Choose ${Object.keys(MIME).join(', ')}.`,
        );
      const preset = values.preset;
      const projection = values.projection;
      if (preset !== undefined && preset !== 'slide-16:9' && preset !== 'slide-4:3')
        throw new UsageError('--preset is slide-16:9 or slide-4:3');
      if (projection !== undefined && projection !== 'standard' && projection !== 'large')
        throw new UsageError('--projection is standard or large');
      if (values['share-url'] && format !== 'pptx') throw new UsageError('--share-url needs PPTX');
      const input = await readInput(positionals[0]!);
      const parsed = format === 'pptx' ? JSON.parse(input) : input;
      const manifest =
        format === 'pptx' && parsed && Array.isArray(parsed.slides) ? parsed : undefined;
      const shareUrls = values['share-url']?.map((url) => url || null) ?? manifest?.shareUrls;
      const bytes = await render(manifest ? manifest.slides : parsed, {
        format,
        width: number('width', values.width),
        height: number('height', values.height),
        scale: number('scale', values.scale),
        preset,
        projection,
        shareUrls,
        timeout: number('timeout', values.timeout),
        transparent: values.transparent,
        executablePath: values['executable-path'],
        untrusted: values.trusted !== true,
      });
      await output(values.output, bytes);
      return 0;
    }
    case 'validate': {
      const { values, positionals } = parse({
        args: rest,
        allowPositionals: true,
        options: {
          ...sharedFlags,
          ...outputFlag,
          strict: { type: 'boolean' },
          format: { type: 'string' },
          fix: { type: 'boolean' },
          fixes: { type: 'string' },
          'no-suspicious': { type: 'boolean' },
        },
      } as const);
      if (values.help) {
        await output(undefined, HELP);
        return 0;
      }
      if (positionals.length !== 1) throw new UsageError('validate needs one figure path or "-"');
      const format = values.format ?? 'text';
      if (format !== 'text' && format !== 'json') throw new UsageError('--format is text or json');
      if (values.fixes !== undefined && values.fixes !== 'safe' && values.fixes !== 'all') {
        throw new UsageError('--fixes is safe or all');
      }
      const input = await readInput(positionals[0]!);
      const untrusted = values.trusted !== true;
      let issues: Issue[];
      if (values.fix) {
        const out = await repairFigure(input, { untrusted, fixes: values.fixes ?? 'safe' });
        await output(values.output, `${figureJson(out.figure as never)}\n`);
        for (const issue of out.fixed)
          stderr.write(`fixed: ${issue.path}: ${issue.fix?.description ?? issue.message}\n`);
        issues = out.remaining;
      } else {
        const report = await validateFigure(input, {
          untrusted,
          suspicious: values['no-suspicious'] !== true,
        });
        issues = report.issues;
      }
      const errors = issues.filter((i) => i.severity === 'error').length;
      if (format === 'json') {
        const report = {
          valid: errors === 0,
          errors,
          warnings: issues.length - errors,
          issues: issues.map(jsonIssue),
        };
        // With --fix the figure goes to stdout unless -o names a file.
        const target =
          values.fix && (values.output === undefined || values.output === '-') ? stderr : stdout;
        target.write(`${JSON.stringify(report, null, 2)}\n`);
      } else if (issues.length === 0) {
        stderr.write('Figure is valid.\n');
      } else {
        for (const issue of issues) stderr.write(textIssue(issue));
      }
      return errors > 0 || (values.strict === true && issues.length > 0) ? 1 : 0;
    }
    case 'describe': {
      const { values, positionals } = parse({
        args: rest,
        allowPositionals: true,
        options: { ...sharedFlags, ...outputFlag, ...browserFlags, format: { type: 'string' } },
      } as const);
      if (values.help) {
        await output(undefined, HELP);
        return 0;
      }
      if (positionals.length !== 1) throw new UsageError('describe needs one figure path or "-"');
      const format = values.format ?? 'markdown';
      if (format !== 'markdown' && format !== 'json') {
        throw new UsageError('--format is markdown or json');
      }
      const timeout = number('timeout', values.timeout);
      const description = await describeFigure(await readInput(positionals[0]!), {
        ...(timeout === undefined ? {} : { timeout }),
        ...(values['executable-path'] === undefined
          ? {}
          : { executablePath: values['executable-path'] }),
        untrusted: values.trusted !== true,
      });
      await output(
        values.output,
        format === 'json'
          ? `${JSON.stringify(description, null, 2)}\n`
          : descriptionMarkdown(description),
      );
      return 0;
    }
    case 'convert': {
      const { values, positionals } = parse({
        args: rest,
        allowPositionals: true,
        options: { ...sharedFlags, ...outputFlag, report: { type: 'string' } },
      } as const);
      if (values.help) {
        await output(undefined, HELP);
        return 0;
      }
      if (positionals.length !== 1) throw new UsageError('convert needs one figure path or "-"');
      const { figure, report } = await convertPlotlyFigure(await readInput(positionals[0]!), {
        untrusted: values.trusted !== true,
      });
      await output(values.output, `${figureJson(figure as never)}\n`);
      if (values.report !== undefined) {
        const json = `${JSON.stringify(report, null, 2)}\n`;
        if (values.report === '-') stderr.write(json);
        else await writeFile(values.report, json);
      } else {
        const lines = [
          ...report.renamed.map((r) => `renamed: ${r.path}: ${r.from} → ${r.to}`),
          ...report.rewritten.map((r) => `rewritten: ${r.path}: ${r.description}`),
          ...report.hiddenTraces.map((t) => `hidden: ${t.path}: ${t.message}`),
          ...report.droppedAttributes.map((a) => `dropped: ${a.path}: ${a.message}`),
          ...report.changedValues.map((v) => `changed: ${v.path}: ${v.message}`),
        ];
        stderr.write(
          report.lossless && lines.length === 0
            ? 'Converted with no loss.\n'
            : `${lines.join('\n')}\n`,
        );
      }
      return 0;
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
