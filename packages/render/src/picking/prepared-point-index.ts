/** Transferable packed tree; original point ids remain in source order. @experimental */
export interface PreparedPointIndex {
  /** Coordinate count before filtering non-finite points. */
  readonly length: number;
  /** Number of finite coordinate pairs. */
  readonly count: number;
  /** Packed-tree fan-out, retained when invalidating an empty or hydrated index. */
  readonly nodeSize: number;
  /** Flatbush leaf id to original point index. */
  readonly ids: Uint32Array;
  /** Flatbush serialized data, absent for an empty index. */
  readonly tree?: ArrayBuffer;
}
