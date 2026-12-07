import type { WebGLRenderer } from 'three';
import type { ViewportSize } from '../types.ts';

/** Read-only rendering information independent of the concrete renderer class. @experimental */
export interface RendererHandle {
  /** Backend that owns the figure's drawing surface. */
  readonly backend: 'three-webgl';
  /** Figure canvas; shared renderers may draw through a different internal canvas. */
  readonly canvas: HTMLCanvasElement;
  readonly shared: boolean;
  readonly size: Readonly<ViewportSize>;
  /** Schedule an on-demand frame. */
  invalidate(): void;
  /** Draw a requested frame immediately. */
  flush(): void;
}

/** Concrete escape hatch, only available for the three.js WebGL backend. @experimental */
export interface ThreeWebGLBackend {
  readonly backend: 'three-webgl';
  readonly renderer: WebGLRenderer;
}
