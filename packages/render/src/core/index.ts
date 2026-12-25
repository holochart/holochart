export * from './emitter.ts';
export * from './report.ts';
export * from './loop.ts';
export * from './viewport.ts';
export * from './render-root.ts';
export {
  MAX_WEBGL_CONTEXTS,
  ContextBudgetError,
  contextBudget,
  reserveWebGLContext,
  type ContextOwner,
} from './context-budget.ts';
export { ScissorClip, type ClipRect } from './scissor-clip.ts';
export {
  dedicatedContextCount,
  MAX_DEDICATED_CONTEXTS,
  presentedCanvas,
} from './shared-renderer.ts';

export type { RendererHandle, ThreeWebGLBackend } from './renderer-backend.ts';

export type { RendererDriver, RendererFactory, RendererParameters } from './renderer-driver.ts';
