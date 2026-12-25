/**
 * Gradients inside markers (Plotly `marker.gradient`): the fill runs from the gradient's color to
 * the marker's own. The colors and the box a gradient spans are two more instance attributes, and
 * the marker shaders get a few lines that read them. This is the optional `marker-gradient` entry,
 * so that charts without gradients don't ship it.
 */
import { InstancedBufferAttribute, Material, type ShaderMaterial } from 'three';
import type { ColorInput, RGBA } from '../types.ts';
import type { MarkerSet } from './markers.ts';
import { MARKER_SYMBOLS } from './symbols.ts';

/**
 * Gradients of a marker set: one for every marker, or arrays with one item per marker.
 *
 * @example
 * ```ts
 * const gradient: MarkerGradient = { type: 'radial', color: [1, 1, 1, 1] };
 * ```
 */
export interface MarkerGradient {
  /**
   * `'radial'` starts with the gradient's color at the center, `'horizontal'` at the right and
   * `'vertical'` at the bottom. Any other value draws no gradient.
   */
  readonly type: unknown;
  /** Colors the gradients start with (sRGB 0–1): one, or four numbers per marker. */
  readonly color: ColorInput;
}

const DECLARE_VERTEX = `in vec4 aGradient;
in vec4 aGradientBox;
flat out vec4 vGradient;
flat out vec4 vGradientBox;
void main() {`;
const DECLARE_FRAGMENT = `flat in vec4 vGradient;
flat in vec4 vGradientBox;
void main() {`;

/** The line of the vertex shader after which the fill is final. */
const VERTEX_ANCHOR = 'vFill.a *= opacity;';
/** The lines of the fragment shader before and after which the fill gets its gradient. */
const FRAGMENT_ANCHOR = 'vec4 fillP = vec4(vFill.rgb * vFill.a, vFill.a);';

/** `q` runs from -1 to 1 over the symbol's box, on the axes the gradient has. */
const FRAGMENT_FILL = `${FRAGMENT_ANCHOR}
if (!open && (vGradientBox.z > 0.0 || vGradientBox.w > 0.0)) {
vec2 q = (vLocal / vShape.x - vGradientBox.xy) * vGradientBox.zw;
float t = vGradientBox.w == 0.0 ? 0.5 - 0.5 * q.x : vGradientBox.z == 0.0 ? 0.5 + 0.5 * q.y : length(q);
vec4 g = mix(vGradient, vFill, clamp(t, 0.0, 1.0));
fillP = vec4(g.rgb * g.a, g.a);
}`;

/** Compiles the gradient into the marker shaders. One function, so that sets share the program. */
const withGradient: ShaderMaterial['onBeforeCompile'] = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('void main() {', DECLARE_VERTEX).replace(
    VERTEX_ANCHOR,
    `${VERTEX_ANCHOR}
vGradient = vec4(aGradient.rgb, aGradient.a * opacity);
vGradientBox = aGradientBox;`,
  );
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', DECLARE_FRAGMENT)
    .replace(FRAGMENT_ANCHOR, FRAGMENT_FILL);
};
const gradientKey = (): string => 'holochart:marker-gradient';

/** Center and inverse half size of a symbol, in marker radii (y up). */
type Box = readonly [cx: number, cy: number, sx: number, sy: number];
const UNIT: Box = [0, 0, 1, 1];
const boxes = new Map<number, Box>();

/** The box of a symbol's shape. Registered symbols and circles fill the marker's square. */
function symbolBox(code: number): Box {
  const base = code % 100;
  const area = code < 400 ? MARKER_SYMBOLS[base]?.area : undefined;
  if (!area || area === 'circle') return UNIT;
  let box = boxes.get(base);
  if (!box) {
    const xs = area.map(([x]) => x);
    const ys = area.map(([, y]) => y);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    box = [(x0 + x1) / 2, (y0 + y1) / 2, 2 / (x1 - x0), 2 / (y1 - y0)];
    boxes.set(base, box);
  }
  return box;
}

/**
 * One marker's gradient for the SVG export: the element, its geometry (on the box of the shape, as
 * SVG has it by default) and its stops.
 */
export type VectorGradient = readonly [
  element: 'radialGradient' | 'linearGradient',
  geometry: string,
  stops: readonly (readonly [offset: number, color: RGBA])[],
];

/**
 * Give the markers of `markers` gradients, or take them away with `undefined`. Call it again after
 * each update of the set, which may have changed the symbols or the number of markers.
 *
 * @example
 * ```ts
 * setMarkerGradient(markers, { type: 'radial', color: [1, 1, 1, 1] });
 * ```
 */
export function setMarkerGradient(markers: MarkerSet, gradient: MarkerGradient | undefined): void {
  const { geometry, material, count } = markers;
  const { userData } = markers.object;
  const on = gradient !== undefined;
  if (on || userData['gradient']) {
    const plain = Material.prototype;
    material.onBeforeCompile = on ? withGradient : plain.onBeforeCompile;
    material.customProgramCacheKey = on ? gradientKey : plain.customProgramCacheKey;
    if (on !== !!userData['gradient']) material.needsUpdate = true;
    userData['gradient'] = undefined;
  }
  if (!on || count === 0) return;
  const { type, color } = gradient;
  const each = Array.isArray(type) ? (type as readonly unknown[]) : undefined;
  const single = (color as RGBA | Float32Array).length === 4 ? 0 : 4;
  const style = geometry.getAttribute('aStyle').array;
  const colors = new Uint8Array(count * 4);
  const box = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const k = i * 4;
    const kind = each ? each[i] || each[0] : type;
    const code = style[k + 1]!;
    const vertical = kind === 'vertical';
    const horizontal = kind === 'horizontal';
    // Images (custom codes of kind 4) keep their own colors.
    if (!(vertical || horizontal || kind === 'radial') || (code >= 1000 && code % 8 === 4))
      continue;
    const [cx, cy, sx, sy] = symbolBox(code);
    box.set([cx, cy, vertical ? 0 : sx, horizontal ? 0 : sy], k);
    for (let c = 0; c < 4; c++)
      colors[k + c] = Math.round((color[i * single + c] ?? +(c === 3)) * 255);
  }
  geometry.setAttribute('aGradient', new InstancedBufferAttribute(colors, 4, true));
  geometry.setAttribute('aGradientBox', new InstancedBufferAttribute(box, 4));
  // `emitVector` hands this to the SVG export.
  userData['gradient'] = (i: number, fill: RGBA): VectorGradient | undefined => {
    const k = i * 4;
    const x = box[k + 2]! > 0;
    const y = box[k + 3]! > 0;
    if (!x && !y) return undefined;
    const start = Array.from(colors.subarray(k, k + 4), (c) => c / 255) as unknown as RGBA;
    return [
      x && y ? 'radialGradient' : 'linearGradient',
      x && y ? '' : x ? 'x1="1" x2="0"' : 'x2="0" y1="1"',
      [
        [0, start],
        [1, fill],
      ],
    ];
  };
}
