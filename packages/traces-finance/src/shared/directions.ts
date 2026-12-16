/** Continue direction across unchanged prices; missing bars keep their zero marker. */
export function priceDirections(
  open: Float64Array,
  close: Float64Array,
  drawn: Int32Array,
  out: Uint8Array,
  up = true,
  previous = NaN,
  offset = 0,
): void {
  for (const i of drawn) {
    const o = open[i]!,
      c = close[i]!;
    if (c === o) {
      if (!Number.isNaN(previous) && c !== previous) up = c > previous;
    } else up = c > o;
    out[i + offset] = up ? 1 : 0;
    previous = c;
  }
}
