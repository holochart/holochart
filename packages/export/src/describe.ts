/** A chart's description as Markdown (backlogv3 V3-AG3: `holochart describe`). */
import type { FigureDescription } from './browser.ts';

/** Escape a table cell: pipes and line breaks would end it, and a backslash would escape a pipe. */
function cell(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/** The description as Markdown: name, summary, overview, axes, traces, then each data table. */
export function descriptionMarkdown(d: FigureDescription): string {
  const out: string[] = [`# ${d.label}`, '', d.summary];
  if (d.overview) out.push('', d.overview);
  if (d.axes.length > 0) out.push('', '## Axes', '', ...d.axes.map((a) => `- ${a}`));
  if (d.traces.length > 0) out.push('', '## Traces', '', ...d.traces.map((t) => `- ${t}`));
  for (const table of d.tables) {
    out.push('', `## ${table.caption}`, '');
    out.push(`| ${table.columns.map(cell).join(' | ')} |`);
    out.push(`| ${table.columns.map(() => '---').join(' | ')} |`);
    for (const row of table.rows) out.push(`| ${row.map(cell).join(' | ')} |`);
  }
  return `${out.join('\n')}\n`;
}
