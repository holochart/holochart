import { readFileSync } from 'node:fs';
import ts from 'typescript';

const HELPER = new URL('../../packages/render/src/primitives/sdf-cpu.ts', import.meta.url);

/** Fail on upstream changes rather than accidentally shipping an extra glyph context. */
function replaceOnce(code: string, pattern: string, replacement: string): string {
  if (code.split(pattern).length !== 2)
    throw new Error(`CPU SDF adapter: expected one upstream marker ${JSON.stringify(pattern)}`);
  return code.replace(pattern, replacement);
}

/** Embed the adapter in the factory: Troika serializes this function into its SDF workers. */
export function adaptSdfGenerator(code: string): string {
  // Only the pure byte generator is retained. Dropping unused native upload exports lets the
  // bundler remove their shaders and context helpers from the lazy engine and the IIFE.
  for (const [name, value] of [
    ['forEachPathCommand', 'forEachPathCommand'],
    ['generate', 'generate'],
    ['generateIntoCanvas', 'generateIntoCanvas'],
    ['pathToLineSegments', 'pathToLineSegments'],
    ['webgl', 'webgl'],
    ['webglUtils', 'webglUtils'],
  ])
    code = replaceOnce(code, `  exports.${name} = ${value};`, '');
  code = replaceOnce(
    code,
    '    generate: generate$2,\n    generateIntoCanvas: generateIntoCanvas$2,\n    generateIntoFramebuffer: generateIntoFramebuffer$1',
    '    generate: generate$2',
  );
  const helper = ts
    .transpileModule(readFileSync(HELPER, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    })
    .outputText.replace('export function cpuSdfAtlas', 'function cpuSdfAtlas');
  return replaceOnce(code, '\nreturn exports\n}', `\n${helper}\nreturn cpuSdfAtlas(exports)\n}`);
}

/** Upload raw independent glyph channels; Canvas2D would premultiply RGB by another glyph's alpha. */
export function adaptTextAtlas(code: string): string {
  code = replaceOnce(
    code,
    'atlas.sdfTexture.generateMipmaps = false;',
    `atlas.sdfTexture.generateMipmaps = false;
    const cpuImage = {
      data: new Uint8Array(canvas.width * canvas.height * 4),
      width: canvas.width,
      height: canvas.height
    };
    canvas.__holochartSdfImage = cpuImage;
    atlas.sdfTexture.image = cpuImage;
    atlas.sdfTexture.isDataTexture = true;
    atlas.sdfTexture.flipY = false;`,
  );
  return replaceOnce(
    code,
    "if (typeof createImageBitmap !== 'function') {",
    "if (!atlas.sdfCanvas.__holochartSdfImage && typeof createImageBitmap !== 'function') {",
  );
}

/** Build-time adaptation of the bundled text engine, shared by published and source builds. */
export function cpuSdfPlugin() {
  return {
    name: 'holochart:cpu-sdf',
    transform(code: string, id: string) {
      if (/[\\/]webgl-sdf-generator[\\/]dist[\\/]webgl-sdf-generator\.mjs$/.test(id))
        return { code: adaptSdfGenerator(code), map: null };
      if (
        /[\\/]troika-three-text[\\/](?:dist[\\/]troika-three-text\.esm\.js|src[\\/]TextBuilder\.js)$/.test(
          id,
        )
      )
        return { code: adaptTextAtlas(code), map: null };
      return null;
    },
  };
}
