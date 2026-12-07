import ts from 'typescript';
import { forEachAttr, type ObjectNode } from '@mk7s/holochart-core';
import type { ReadWitness } from './readers.ts';

function access(node: ts.Node): string | undefined {
  if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) {
    const root = access(node.expression);
    return root ? `${root}.${node.name.text}` : undefined;
  }
  if (ts.isElementAccessExpression(node)) {
    const root = access(node.expression),
      key = node.argumentExpression;
    if (!root) return undefined;
    if (ts.isStringLiteralLike(key)) return `${root}.${key.text}`;
    if (ts.isIdentifier(key)) return `${root}[${key.text}]`;
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node))
    return access(node.expression);
  return undefined;
}
function writeOnly(node: ts.Node): boolean {
  const p = node.parent;
  return (
    (ts.isBinaryExpression(p) &&
      p.left === node &&
      p.operatorToken.kind === ts.SyntaxKind.EqualsToken) ||
    ts.isDeleteExpression(p)
  );
}
/** Optional chaining and literal bracket reads normalize to the same path. */
export function hasWitness(source: string, witness: ReadWitness): boolean {
  const file = ts.createSourceFile(witness.file, source, ts.ScriptTarget.Latest, true);
  let found = false;
  const visit = (node: ts.Node): void => {
    if (
      witness.read &&
      (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) &&
      !writeOnly(node) &&
      access(node) === witness.read
    )
      found = true;
    if (
      witness.call &&
      ts.isCallExpression(node) &&
      access(node.expression) === witness.call.name &&
      node.arguments.some(
        (a) =>
          (witness.call!.argument !== undefined &&
            ts.isStringLiteralLike(a) &&
            a.text === witness.call!.argument) ||
          (witness.call!.expression !== undefined && access(a) === witness.call!.expression),
      )
    )
      found = true;
    if (!found) ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}
/** Every config leaf needs a live consumer witness or an explicit no-effect compatibility description. */
export function configUsageProblems(
  schema: ObjectNode,
  readers: Readonly<Record<string, readonly ReadWitness[]>>,
  readSource: (file: string) => string,
): string[] {
  const problems: string[] = [],
    paths = new Set<string>(),
    sources = new Map<string, string>();
  forEachAttr(schema, (path, spec) => {
    const name = path.join('.');
    paths.add(name);
    const description = spec.description ?? '';
    const compatibility =
      /compatibility only/i.test(description) && /(ignored|no effect|does not)/i.test(description);
    const witnesses = readers[name];
    if (compatibility && witnesses?.length)
      problems.push(
        `config.${name}: remove the no-effect compatibility note for its implemented consumer.`,
      );
    if (!witnesses?.length && !compatibility)
      problems.push(
        `config.${name}: add a consumer witness or describe it as compatibility only with no effect.`,
      );
    for (const witness of witnesses ?? []) {
      let source = sources.get(witness.file);
      if (source === undefined) {
        source = readSource(witness.file);
        sources.set(witness.file, source);
      }
      if (!hasWitness(source, witness))
        problems.push(
          `config.${name}: missing executable reader in ${witness.file}: ${witness.read ?? witness.call?.name}.`,
        );
    }
  });
  for (const name of Object.keys(readers))
    if (!paths.has(name)) problems.push(`config.${name}: remove the obsolete consumer witness.`);
  return problems;
}
