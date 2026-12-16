import type { GpuPickRenderer } from '../picking/gpu-pick-renderer.ts';

/** Renderer operations used by a render root and the GPU picking pass. @experimental */
export interface RendererDriver extends GpuPickRenderer {
  readonly domElement: HTMLCanvasElement;
  readonly capabilities?: { readonly maxTextureSize?: number };
  readonly info: GpuPickRenderer['info'] & { autoReset: boolean; reset(): void };
  readonly renderLists: { dispose(): void };
  setPixelRatio(ratio: number): void;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  setDrawingBufferSize(width: number, height: number, ratio: number): void;
  setViewport(x: number, y: number, width: number, height: number): void;
  setScissor(x: number, y: number, width: number, height: number): void;
  setScissorTest(enabled: boolean): void;
  dispose(): void;
  forceContextLoss(): void;
}

/** Context attributes supplied to a renderer factory. @experimental */
export interface RendererParameters {
  antialias?: boolean;
  alpha?: boolean;
  premultipliedAlpha?: boolean;
  preserveDrawingBuffer?: boolean;
  powerPreference?: WebGLPowerPreference;
  stencil?: boolean;
}

/** Factory for the operations required to draw a figure. @experimental */
export type RendererFactory = (parameters: RendererParameters) => RendererDriver;
