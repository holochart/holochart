/**
 * troika typesets text only in a page with WebGL. In Node and jsdom unit tests that reach
 * typesetting, it fails inside its own promise chains and timers: no `self` in Node, and no WebGL
 * context for its glyph atlas in jsdom. Nothing in the text primitive can catch those, and no unit
 * test asserts typeset glyphs, so `vitest.config.ts` ignores unhandled errors thrown there.
 *
 * Only the innermost frame counts: an error our code throws from a troika callback still fails
 * the run.
 */
const TEXT_ENGINE_FILE = /[\\/]node_modules[\\/](?:troika-three-text|webgl-sdf-generator)[\\/]/;

/** Whether an unhandled error was thrown inside the text engine (troika or its SDF generator). */
export function isTextEngineError(error: {
  stack?: string;
  stacks?: readonly { file: string }[];
}): boolean {
  const top = error.stacks?.[0]?.file ?? /^\s+at .*$/m.exec(error.stack ?? '')?.[0];
  return top !== undefined && TEXT_ENGINE_FILE.test(top);
}
