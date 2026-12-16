import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import ts from 'typescript';

function property(object: ts.Node | undefined, name: string): ts.Expression | undefined {
  if (!object || !ts.isObjectLiteralExpression(object)) return;
  const match = object.properties.findLast(
    (entry): entry is ts.PropertyAssignment =>
      ts.isPropertyAssignment(entry) && ts.isStringLiteral(entry.name) && entry.name.text === name,
  );
  return match?.initializer;
}

/** Migrate saved figure templates and leave the surrounding JSON text intact. */
export function migrateFigure(source: string, legacyWhiteTemplate = false): string {
  // The TypeScript AST supplies source positions. JSON.parse enforces the figure file syntax.
  JSON.parse(source);
  const tree = ts.parseJsonText('figure.json', source);
  const statement = tree.statements[0];
  if (
    !statement ||
    !ts.isExpressionStatement(statement) ||
    !ts.isObjectLiteralExpression(statement.expression)
  )
    throw new Error('Expected a saved figure JSON object.');
  const figure = statement.expression;
  const frames = property(figure, 'frames');
  const templates = [
    figure,
    ...(frames && ts.isArrayLiteralExpression(frames) ? frames.elements : []),
  ]
    .map((entry) => property(property(entry, 'layout'), 'template'))
    .filter((entry): entry is ts.StringLiteral => entry !== undefined && ts.isStringLiteral(entry));

  // Apply edits from the end so each source position stays valid.
  for (const template of templates.sort((a, b) => b.pos - a.pos)) {
    const replacement =
      template.text === 'holochart-dark'
        ? 'holochart'
        : legacyWhiteTemplate && template.text === 'holochart'
          ? 'plotly-classic'
          : undefined;
    if (replacement)
      source =
        source.slice(0, template.getStart(tree)) +
        JSON.stringify(replacement) +
        source.slice(template.end);
  }
  return source;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { 'legacy-white-template': { type: 'boolean' } },
    });
    if (positionals.length > 1)
      throw new Error('Usage: node scripts/migrate-figure.ts [--legacy-white-template] [FILE]');
    const file = positionals[0];
    const source = readFileSync(file && file !== '-' ? file : 0, 'utf8');
    process.stdout.write(migrateFigure(source, values['legacy-white-template']));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
