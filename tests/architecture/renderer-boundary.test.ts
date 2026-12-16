import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/** Concrete renderer types are confined to an interface with an explicit backend tag. */
function rendererLeaks(source: string): string[] {
  const file = ts.createSourceFile('report.ts', source, ts.ScriptTarget.Latest, true);
  const names = new Set(['WebGLRenderer', 'WebGLRendererParameters']);
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const item of bindings.elements) {
      if (names.has((item.propertyName ?? item.name).text)) names.add(item.name.text);
    }
  }
  const leaks: string[] = [];
  const visit = (node: ts.Node): void => {
    const reference = ts.isTypeReferenceNode(node)
      ? node.typeName
      : ts.isExpressionWithTypeArguments(node)
        ? node.expression
        : ts.isTypeQueryNode(node)
          ? node.exprName
          : undefined;
    if (reference) {
      const name = ts.isIdentifier(reference)
        ? reference.text
        : ts.isQualifiedName(reference)
          ? reference.right.text
          : ts.isPropertyAccessExpression(reference)
            ? reference.name.text
            : '';
      if (names.has(name)) {
        let owner: ts.Node | undefined = node.parent;
        while (owner && !ts.isInterfaceDeclaration(owner)) owner = owner.parent;
        const tagged =
          owner &&
          ts.isInterfaceDeclaration(owner) &&
          owner.members.some(
            (member) =>
              ts.isPropertySignature(member) &&
              !member.questionToken &&
              member.name.getText(file) === 'backend' &&
              member.type &&
              ts.isLiteralTypeNode(member.type) &&
              ts.isStringLiteral(member.type.literal) &&
              member.type.literal.text === 'three-webgl',
          );
        if (!tagged) {
          const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
          leaks.push(`${name} at line ${line + 1}`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return leaks;
}

describe('renderer public boundary (V2-B3)', () => {
  it('catches factory, property and aliased class leaks', () => {
    expect(
      rendererLeaks(`
      import { WebGLRenderer as Native } from 'three';
      interface Options { createRenderer(): Native; }
      class Root { renderer!: WebGLRenderer; }
      function draw(renderer: WebGLRenderer): void {}
      class Derived extends Native {}
      declare const factory: typeof Native;
    `),
    ).toHaveLength(5);
    expect(
      rendererLeaks(`
      interface Backend { backend: 'three-webgl'; renderer: WebGLRenderer; }
      interface Unscoped { backend: string; renderer: WebGLRenderer; }
    `),
    ).toHaveLength(1);
  });

  it('keeps concrete renderer references behind the native backend in every API report', () => {
    const root = new URL('../../api-reports/', import.meta.url);
    const reports = readdirSync(root).filter((name) => name.endsWith('.api.md'));
    expect(reports.length).toBeGreaterThan(0);
    const leaks = reports.flatMap((name) => {
      const report = readFileSync(new URL(name, root), 'utf8');
      const source = report.match(/```ts\n([\s\S]*?)\n```/)?.[1];
      expect(source, `Missing TypeScript API block in ${name}`).toBeDefined();
      return rendererLeaks(source!).map((leak) => `${name}: ${leak}`);
    });
    expect(leaks).toEqual([]);
  });
});
