/** Named coordinates in the units defined by a subplot (including more than two dimensions). @experimental */
export type FrameCoordinates = Readonly<Record<string, number>>;

/** A subplot's mapping between container CSS pixels (top-left origin) and its own coordinates. @experimental */
export interface CoordinateFrame {
  readonly id: string;
  readonly kind: string;
  readonly dimensions: readonly string[];
  /** Write the pointer coordinates to output; false leaves named hover coordinates unavailable; screen-space hit tests can still run. */
  toCoordinates(x: number, y: number, output: Record<string, number>): boolean;
  /**
   * Project coordinates to container pixels; false means hidden or not representable.
   * Frames that support `clipToViewport: false` can project outside the viewport rectangle
   * while still enforcing their projection's domain.
   */
  toContainer(
    coordinates: FrameCoordinates,
    output: [number, number],
    clipToViewport?: boolean,
  ): boolean;
  /** The first fraction in [0, 1] where a data segment crosses a projection discontinuity. */
  seamBetween?(from: FrameCoordinates, to: FrameCoordinates): number | undefined;
}

/** Original selection geometry in container pixels, retained for nonlinear frames. @experimental */
export interface PixelSelectionRegion {
  readonly kind: 'rect' | 'lasso';
  readonly x: readonly [number, number];
  readonly y: readonly [number, number];
  readonly polygon?: readonly (readonly [number, number])[];
}
