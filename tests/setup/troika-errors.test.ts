import { describe, expect, it } from 'vitest';
import { isTextEngineError } from './troika-errors.ts';

const PNPM = '/repo/node_modules/.pnpm/troika-three-text@0.52.5_three@0.186.1/node_modules';

describe('isTextEngineError', () => {
  it('matches errors whose innermost frame is in troika or its SDF generator', () => {
    expect(
      isTextEngineError({
        stack: `ReferenceError: self is not defined\n    at now$1 (${PNPM}/troika-three-text/dist/troika-three-text.umd.js:1622:5)\n    at Text.sync (/repo/packages/render/src/primitives/text.ts:959:58)`,
      }),
    ).toBe(true);
    expect(
      isTextEngineError({
        stacks: [
          {
            file: '/repo/node_modules/.pnpm/webgl-sdf-generator@1.1.1/node_modules/webgl-sdf-generator/dist/webgl-sdf-generator.js',
          },
        ],
      }),
    ).toBe(true);
  });

  it('keeps errors thrown elsewhere, even from a troika callback', () => {
    expect(
      isTextEngineError({
        stack: `TypeError: boom\n    at done (/repo/packages/render/src/primitives/text.ts:960:7)\n    at ${PNPM}/troika-three-text/dist/troika-three-text.umd.js:3624:20`,
      }),
    ).toBe(false);
    expect(isTextEngineError({ stacks: [{ file: '/repo/packages/core/src/a.ts' }] })).toBe(false);
    expect(isTextEngineError({})).toBe(false);
  });
});
