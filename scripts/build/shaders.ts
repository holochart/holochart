/** three.js' built module: one `var name = "…";` line per shader chunk. */
const THREE_MODULE = /[\\/]three[\\/]build[\\/]three\.module\.js$/;
const SHADER_LINE = /^((?:var|const) \w+ = )("(?:[^"\\]|\\.)*#(?:[^"\\]|\\.)*")(?=;$)/gm;

/** GLSL without line comments, indentation and blank lines. Every other line stays on its own. */
export function compactGLSL(source: string): string {
  return source
    .replace(/\/\/.*$/gm, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/^\s+/gm, '');
}

/**
 * three.js ships its shader chunks with comments and indentation, and minifiers don't look inside
 * strings. The classic scripts contain three.js, so compact them there (about 5 kB gzipped).
 */
export function compactThreeShadersPlugin() {
  return {
    name: 'holochart:compact-three-shaders',
    transform: {
      filter: { id: THREE_MODULE },
      handler(code: string) {
        let count = 0;
        const out = code.replace(SHADER_LINE, (_, name: string, literal: string) => {
          count++;
          return name + JSON.stringify(compactGLSL(JSON.parse(literal) as string));
        });
        if (count === 0) throw new Error('Expected shader chunks in three.module.js.');
        // Line numbers stay, so the source map does too.
        return { code: out, map: null };
      },
    },
  };
}

/** Holochart's shader modules: GLSL templates, with little TypeScript around them. */
const GLSL_MODULE = /\.glsl\.ts$/;

/**
 * Drop the comment lines and the indentation of `*.glsl.ts` modules, which production bundles would
 * otherwise ship inside the shader strings. Lines stay in place, for the source map.
 *
 * Other code finds places in these shaders by their text, so two things matter:
 *
 * - Comments that start with `@` (`// @mesh-lit`) are hooks that get replaced: they stay.
 * - A template's first line follows its backtick. It is compacted like the others, or a piece of a
 *   shader (`line3d.glsl.ts` searches for some) would no longer match the shader it comes from.
 */
export function compactShaderModulesPlugin() {
  return {
    name: 'holochart:compact-shader-modules',
    transform: {
      filter: { id: GLSL_MODULE },
      handler: (code: string) => ({
        code: code.replace(/(^|`)[ \t]*\/\/(?! @).*$/gm, '$1').replace(/(^|`)[ \t]+/gm, '$1'),
        map: null,
      }),
    },
  };
}
