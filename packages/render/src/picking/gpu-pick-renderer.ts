import type { Camera, Color, ColorRepresentation, Scene, Vector2, WebGLRenderTarget } from 'three';

/**
 * Operations used by the GPU ID pass. A renderer supplies state preservation and asynchronous
 * RGBA8 readback; the picker does not require the concrete three.js renderer class.
 *
 * Render targets and scene objects still use three.js. A different backend must implement this
 * pass or supply its own GpuPickerLike through PickerOptions.createGpuPicker.
 * @experimental
 */
export interface GpuPickRenderer {
  autoClear: boolean;
  readonly info: {
    readonly render: {
      calls: number;
      triangles: number;
      points: number;
      lines: number;
      frame: number;
    };
  };
  getContext(): unknown;
  getSize(target: Vector2): Vector2;
  getPixelRatio(): number;
  getRenderTarget(): WebGLRenderTarget | null;
  getActiveCubeFace(): number;
  getActiveMipmapLevel(): number;
  setRenderTarget(target: WebGLRenderTarget | null, cubeFace?: number, mipmapLevel?: number): void;
  getClearColor(target: Color): Color;
  getClearAlpha(): number;
  setClearColor(color: ColorRepresentation, alpha?: number): void;
  clear(color?: boolean, depth?: boolean, stencil?: boolean): void;
  render(scene: Scene, camera: Camera): void;
  /** Write into the caller's buffer and resolve after readback finishes. */
  readRenderTargetPixelsAsync(
    target: WebGLRenderTarget,
    x: number,
    y: number,
    width: number,
    height: number,
    buffer: Uint8Array,
  ): Promise<unknown>;
}
