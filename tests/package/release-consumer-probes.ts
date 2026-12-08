import ts from 'typescript';

/** Read the optional runtime exports promised by the installed declaration entry. */
export function declaredExportFeatures(declarations: string): string[] {
  const candidates = ['validateFigure', 'shareLink'];
  const source = ts.createSourceFile('index.d.ts', declarations, ts.ScriptTarget.Latest, true);
  const names = new Set<string>();
  for (const node of source.statements) {
    if (
      ts.isFunctionDeclaration(node) &&
      node.name &&
      node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      names.add(node.name.text);
    }
    if (
      ts.isExportDeclaration(node) &&
      !node.isTypeOnly &&
      node.exportClause &&
      ts.isNamedExports(node.exportClause)
    ) {
      for (const element of node.exportClause.elements) {
        if (!element.isTypeOnly) names.add(element.name.text);
      }
    }
  }
  return candidates.filter((name) => names.has(name));
}

export function exportProbe(requiredFeatures: readonly string[]): string {
  return `
    const api = await import("@mk7s/holochart-export");
    if (typeof api.render !== "function") throw new Error("The installed package does not export render.");
    await api.createRenderer().close();
    const figure = {data: [{type: "bar", y: [1, 2]}]};
    const required = ${JSON.stringify(requiredFeatures)};
    if (required.includes("validateFigure") || "validateFigure" in api) {
      const result = await api.validateFigure(figure);
      if (!result.valid) throw new Error(JSON.stringify(result.issues));
    }
    if (required.includes("shareLink") || "shareLink" in api) {
      if (!new URL(await api.shareLink(figure)).hash.startsWith("#hc1.")) {
        throw new Error("The installed tool did not make a share link.");
      }
    }
  `;
}
