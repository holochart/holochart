import { globSync } from 'node:fs';
import { resolve } from 'node:path';
import { build, type Rollup } from 'vite';
import { describe, expect, it } from 'vitest';
import {
  compactGLSL,
  compactShaderModulesPlugin,
  compactThreeShadersPlugin,
} from '../../scripts/build/shaders.ts';

describe('compactThreeShadersPlugin', () => {
  it('drops comments, indentation and blank lines, and keeps directives on their own lines', () => {
    const glsl =
      '#ifdef A // why\n\tfloat x = 1.0 / 2.0;\n\n\t// note\n\t#include <common>\n#endif\n';
    expect(compactGLSL(glsl)).toBe('#ifdef A\nfloat x = 1.0 / 2.0;\n#include <common>\n#endif\n');
  });

  it('rewrites the shader strings of three.module.js only', () => {
    const { handler } = compactThreeShadersPlugin().transform;
    const code = [
      'var a_fragment = "#ifdef A\\n\\tfoo( \\"b\\" ); // c\\n#endif";',
      'const url = "http://example.com//x";',
    ].join('\n');
    expect(handler(code).code).toBe(
      [
        'var a_fragment = "#ifdef A\\nfoo( \\"b\\" );\\n#endif";',
        'const url = "http://example.com//x";',
      ].join('\n'),
    );
    expect(() => handler('const x = 1;')).toThrow('shader chunks');
  });
});

describe('compactShaderModulesPlugin', () => {
  it('drops comment lines and indentation, and keeps every line where it was', () => {
    const { handler } = compactShaderModulesPlugin().transform;
    const code = 'export const A = `\n  // why\n  float a = 1.0; // kept\n  ${B}\n`;\n';
    expect(handler(code).code).toBe('export const A = `\n\nfloat a = 1.0; // kept\n${B}\n`;\n');
  });

  it('keeps hook comments, and compacts the line after a backtick', () => {
    const { handler } = compactShaderModulesPlugin().transform;
    const code = 'const A = `  // why\n  // @mesh-lit\n  ${B}`;\nconst C = `  x = 1.0;`;\n';
    expect(handler(code).code).toBe('const A = `\n// @mesh-lit\n${B}`;\nconst C = `x = 1.0;`;\n');
  });

  // `line3d.glsl.ts` splices the 2D line shader by text, and throws on import when a piece is gone.
  it('leaves the code and hooks of every shader module as they are', async () => {
    const files = globSync('packages/*/src/**/*.glsl.ts').sort();
    expect(files.length).toBeGreaterThan(5);
    const load = async (plugins: ReturnType<typeof compactShaderModulesPlugin>[]) => {
      const id = resolve('tests/build/shaders-entry.ts');
      const result = (await build({
        configFile: false,
        logLevel: 'silent',
        plugins: [
          ...plugins,
          {
            name: 'entry',
            resolveId: (source) => (source === id ? id : null),
            load: (source) =>
              source === id
                ? files
                    .map((f, i) => `export * as m${i} from ${JSON.stringify(resolve(f))};`)
                    .join('\n')
                : null,
          },
        ],
        build: { write: false, minify: false, lib: { entry: id, formats: ['es'] } },
      })) as Rollup.RollupOutput[];
      const { code } = result[0]!.output[0];
      const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
      const modules = (await import(/* @vite-ignore */ url)) as Record<string, object>;
      return files.map((file, i) => ({ file, exports: { ...modules[`m${i}`] } }));
    };
    const significant = (value: unknown) =>
      typeof value === 'string'
        ? value
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line !== '' && !/^\/\/(?! @)/.test(line))
        : value;
    const lines = (modules: Awaited<ReturnType<typeof load>>) =>
      modules.map(({ file, exports }) => [
        file,
        Object.entries(exports)
          .filter(([, value]) => typeof value !== 'function')
          .map(([name, value]) => [name, significant(value)]),
      ]);
    expect(lines(await load([compactShaderModulesPlugin()]))).toEqual(lines(await load([])));
  });
});
