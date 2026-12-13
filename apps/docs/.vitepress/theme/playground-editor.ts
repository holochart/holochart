import { editor, Uri, type Environment } from 'monaco-editor/editor';
import 'monaco-editor/features/register.all';
import 'monaco-editor/languages/definitions/javascript/register';
import {
  javascriptDefaults,
  ModuleKind,
  ModuleResolutionKind,
  ScriptTarget,
} from 'monaco-editor/languages/features/typescript/register';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import TypeScriptWorker from 'monaco-editor/languages/features/typescript/ts.worker?worker';

const declarations = import.meta.glob<string>(
  '../../../../packages/{holochart,core,components,runtime,themes,render,locales,express,traces-*}/dist/*.d.ts',
  { query: '?raw', import: 'default', eager: true },
);
if (!declarations['../../../../packages/holochart/dist/index.d.ts']) {
  throw new Error('Holochart declarations are missing. Run pnpm build:packages.');
}

const browser: typeof globalThis & { MonacoEnvironment?: Environment } = globalThis;
browser.MonacoEnvironment ??= {
  getWorker: (_, label) => (label === 'javascript' ? new TypeScriptWorker() : new EditorWorker()),
};
javascriptDefaults.setCompilerOptions({
  allowJs: true,
  allowNonTsExtensions: true,
  checkJs: true,
  lib: ['lib.esnext.d.ts'],
  module: ModuleKind.ESNext,
  moduleResolution: ModuleResolutionKind.NodeJs,
  skipLibCheck: true,
  target: ScriptTarget.ESNext,
});
javascriptDefaults.setDiagnosticsOptions({ noSemanticValidation: false });
javascriptDefaults.setExtraLibs([
  ...Object.entries(declarations).map(([path, content]) => {
    const [, directory, file] = /\/packages\/([^/]+)\/dist\/([^/]+)$/.exec(path)!;
    const name = directory === 'holochart' ? 'holochart' : `holochart-${directory}`;
    return { content, filePath: `file:///node_modules/@mk7s/${name}/${file}` };
  }),
  {
    content: `declare function defineFigure(figure: import('@mk7s/holochart').Figure): import('@mk7s/holochart').Figure;`,
    filePath: 'file:///holochart-playground.d.ts',
  },
]);

let nextModel = 0;

export function createPlaygroundEditor(host: HTMLElement, source: string) {
  const model = editor.createModel(
    source,
    'javascript',
    Uri.parse(`file:///holochart-playground-${++nextModel}.js`),
  );
  const view = editor.create(host, {
    model,
    ariaLabel: 'Figure JavaScript',
    automaticLayout: true,
    fontSize: 14,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    tabFocusMode: true,
    theme: 'vs-dark',
    wordWrap: 'on',
  });
  return { model, view };
}
