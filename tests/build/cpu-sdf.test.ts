import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { adaptSdfGenerator, adaptTextAtlas, cpuSdfPlugin } from '../../scripts/build/cpu-sdf.ts';

const require = createRequire(new URL('../../packages/render/package.json', import.meta.url));
const enginePath = require.resolve('troika-three-text');
const generatorRequire = createRequire(enginePath);
const generatorPath = path.join(
  path.dirname(generatorRequire.resolve('webgl-sdf-generator')),
  'webgl-sdf-generator.mjs',
);

describe('CPU SDF build adapter', () => {
  it('retains the original SDF bytes in a factory that can be serialized without closures', async () => {
    const original = readFileSync(generatorPath, 'utf8');
    const load = async (code: string) =>
      (await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)).default;
    const nativeFactory = await load(original);
    const factory = await load(adaptSdfGenerator(original));
    const restoredFactory = Function(`return (${factory.toString()})`)();
    const native = nativeFactory();
    const cpu = restoredFactory();
    const args = [16, 16, 'M2,2 L14,2 L14,14 L2,14 Z', [0, 0, 16, 16], 4, 9];
    expect(cpu.javascript.generate(...args)).toEqual(native.javascript.generate(...args));
    const canvas: {
      width: number;
      height: number;
      __holochartSdfImage?: { data: Uint8Array };
      getContext(): never;
    } = {
      width: 16,
      height: 16,
      getContext() {
        throw new Error('Unexpected GL context');
      },
    };
    cpu.webgl.isSupported(canvas);
    cpu.webgl.generateIntoCanvas(...args, canvas, 0, 0, 2);
    const expected = native.javascript.generate(...args);
    expect(canvas.__holochartSdfImage!.data.filter((_: number, i: number) => i % 4 === 2)).toEqual(
      expected,
    );
    expect(expected.some((value: number) => value > 0)).toBe(true);
  });

  it('adapts the installed engine atlas and rejects changed or repeated upstream markers', () => {
    const code = readFileSync(enginePath.replace(/\.umd\.js$/, '.esm.js'), 'utf8');
    const adapted = adaptTextAtlas(code);
    expect(adapted).toContain('atlas.sdfTexture.image = cpuImage');
    expect(adapted).toContain('!atlas.sdfCanvas.__holochartSdfImage');
    expect(() => adaptTextAtlas(adapted)).toThrow('expected one upstream marker');
    expect(() => adaptSdfGenerator('export default function() {}')).toThrow(
      'expected one upstream marker',
    );
    expect(cpuSdfPlugin().transform(code, '/some/other-package.js')).toBeNull();
  });
});
