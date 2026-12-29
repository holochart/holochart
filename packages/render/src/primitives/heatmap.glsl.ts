/**
 * Heatmap shaders (see `heatmap.ts` for the design). The fragment shader's cell lookup, smoothing,
 * NaN handling, gaps and color mapping are mirrored on the CPU in `heatmap.ts`
 * (`heatmapAxisEdge`, `heatmapAxisCell`, `heatmapAxisLerp`, `sampleHeatmap`, `heatmapColorT`) —
 * keep the two in sync; the unit tests exercise the CPU copy.
 *
 * Axis space: the fragment shader computes its RTC data coordinate (`data - firstEdge`) from its
 * pixel center and the transform (`hmLocal`; the vertex shader's varying is a fallback), then
 * multiplies it by the axis direction (sign of `lastEdge - firstEdge`), so
 * every lookup runs on ascending "directed" edges `a_k = dir * (edge_k - firstEdge)` in
 * `[0, extent]`, whatever the input edge order. Zoomed in far from the first edge, the origin is in
 * the view instead, and the edges run from `dir * uStart`.
 *
 * The vertex shader keeps the quad within 500,000 px of the origin, which is at most half as many
 * from the view: a corner billions of px away is clipped too inexactly to cover the view.
 *
 * `hmLocal` takes the fragment's RTC data coordinate from its pixel center (2D pixel camera,
 * ADR-008) rather than from the interpolated varying: the two triangles of the quad interpolate
 * slightly differently, which made cell edges and gaps that fall on a pixel boundary jitter along
 * the quad's diagonal. (The shader text ships in the bundle: the reasons and the uniforms' meaning
 * live here.)
 *
 * Uniforms: `uZ` is R32F, linear texel index `k = j * nx + i`, holding `value - zOrigin` or a
 * hole; `uEdges` is R32F, the directed x edges `[0, nx]`, then the y edges from texel `uYBase`
 * and, when `uCenters` is not 0, the cell centers of x, then y, from that texel (else a center is
 * the middle of its cell's edges);
 * `uCount` = nx, ny; `uStart` / `uExtent` = the first and last edge per axis, relative to the RTC
 * origin and not directed; `uUniform` = 1 for equal-width cells on that axis that start at the origin
 * (no texture search); `uSmoothing` = 0 nearest, 1 `'fast'`
 * (index space), 2 `'best'` (data space); `uGap` = xgap, ygap in CSS px (smoothing off only);
 * `uZRange` = zmin, zmax relative to zOrigin; `uResolution` = viewport size in CSS px (= 2D world
 * px); `uViewport` = the GL viewport in device px; `uScale` / `uOffset` are shared with the
 * vertex stage (`TRANSFORM_GLSL`). `vLocal` is the RTC data coordinate.
 */
import { TRANSFORM_GLSL } from './common.glsl.ts';

/** Binary-search step bound for non-uniform edges: supports up to 2^24 cells per axis. */
export const HEATMAP_MAX_SEARCH_STEPS = 24;

/**
 * Texel of a cell without a value (non-finite z, padding): the largest float32. The shader takes
 * anything above {@link HEATMAP_HOLE_MIN} for a hole, a comparison of finite numbers (GLSL ES does
 * not promise `isnan` / `isinf`).
 */
export const HEATMAP_HOLE = 3.4028234663852886e38;

/** Values relative to zOrigin at or above this are holes (see {@link HEATMAP_HOLE}). */
export const HEATMAP_HOLE_MIN = 3.0e38;

export const HEATMAP_VERTEX_SHADER = /* glsl */ `
${TRANSFORM_GLSL}

uniform vec2 uStart;
uniform vec2 uExtent;
out vec2 vLocal;

void main() {
  vec2 far = 5e5 / abs(uScale.xy);
  vLocal = clamp(mix(uStart, uExtent, position.xy), -far, far);
  gl_Position = hcDataToClip(vec3(vLocal, 0.0));
}
`;

export const HEATMAP_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uScale;
uniform vec3 uOffset;
uniform highp sampler2D uZ;
uniform highp sampler2D uEdges;
uniform sampler2D uLut;
uniform float uLutSize;
uniform ivec2 uCount;
uniform vec2 uStart;
uniform vec2 uExtent;
uniform vec2 uUniform;
uniform int uYBase;
uniform int uCenters;
uniform int uSmoothing;
uniform vec2 uGap;
uniform vec2 uZRange;
uniform float uReverse;
uniform float uOpacity;
uniform vec2 uResolution;
uniform vec4 uViewport;

in vec2 vLocal;
out highp vec4 fragColor;

// The fragment's RTC data coordinate, from its pixel center.
vec2 hmLocal() {
  vec2 world = (gl_FragCoord.xy - uViewport.xy) * uResolution / uViewport.zw;
  vec2 local = (world - uOffset.xy) / uScale.xy;
  // Fall back to the varying when the pixel mapping is unusable (e.g. a 3D camera).
  return all(greaterThan(abs(uScale.xy), vec2(0.0))) ? local : vLocal;
}

int hmCount(int axis) {
  return axis == 0 ? uCount.x : uCount.y;
}

float hmLength(int axis) {
  return abs(axis == 0 ? uExtent.x : uExtent.y);
}

// Directed edge k of an axis.
float hmTexel(int idx) {
  int w = textureSize(uEdges, 0).x;
  return texelFetch(uEdges, ivec2(idx % w, idx / w), 0).r;
}

float hmEdge(int axis, int k) {
  if ((axis == 0 ? uUniform.x : uUniform.y) > 0.5) {
    return hmLength(axis) * float(k) / float(hmCount(axis));
  }
  return hmTexel(axis == 0 ? k : uYBase + k);
}

float hmCenter(int axis, int k) {
  if (uCenters > 0) return hmTexel(uCenters + (axis == 0 ? k : uCount.x + k));
  return 0.5 * (hmEdge(axis, k) + hmEdge(axis, k + 1));
}

// Cell containing directed coordinate a between the outer edges: half-open [a_i, a_i+1), last edge inclusive.
int hmCell(int axis, float a) {
  int n = hmCount(axis);
  if ((axis == 0 ? uUniform.x : uUniform.y) > 0.5) {
    return clamp(int(floor(a * float(n) / hmLength(axis))), 0, n - 1);
  }
  int lo = 0;
  int hi = n;
  for (int s = 0; s < ${HEATMAP_MAX_SEARCH_STEPS}; s++) {
    if (hi - lo <= 1) break;
    int mid = (lo + hi) / 2;
    if (hmEdge(axis, mid) <= a) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Interpolation neighbors along one axis: value = mix(z[i0], z[i1], f).
void hmLerp(int axis, float a, int cell, out int i0, out int i1, out float f) {
  int n = hmCount(axis);
  if (uSmoothing == 1) {
    float e0 = hmEdge(axis, cell);
    float e1 = hmEdge(axis, cell + 1);
    // Index space: continuous index, cell centers at i + 0.5, clamped like clamp-to-edge.
    float s = clamp(float(cell) + (a - e0) / (e1 - e0) - 0.5, 0.0, float(n - 1));
    i0 = min(int(floor(s)), max(n - 2, 0));
    i1 = min(i0 + 1, n - 1);
    f = i1 == i0 ? 0.0 : s - float(i0);
    return;
  }
  // Data space: between cell centers, clamped outside the outermost centers.
  float c = hmCenter(axis, cell);
  if (a < c) {
    if (cell == 0) {
      i0 = 0; i1 = 0; f = 0.0;
      return;
    }
    float cp = hmCenter(axis, cell - 1);
    i0 = cell - 1; i1 = cell; f = (a - cp) / (c - cp);
    return;
  }
  if (cell == n - 1) {
    i0 = cell; i1 = cell; f = 0.0;
    return;
  }
  float cn = hmCenter(axis, cell + 1);
  i0 = cell; i1 = cell + 1; f = (a - c) / (cn - c);
}

// (value - zOrigin, 1), or (0, 0) for a cell without a value.
vec2 hmZ(int i, int j) {
  int k = j * uCount.x + i;
  int w = textureSize(uZ, 0).x;
  float v = texelFetch(uZ, ivec2(k % w, k / w), 0).r;
  return v < ${HEATMAP_HOLE_MIN.toExponential(1)} ? vec2(v, 1.0) : vec2(0.0);
}

void main() {
  vec2 dir = sign(uExtent - uStart);
  vec2 a = hmLocal() * dir;
  if (any(lessThan(a, uStart * dir)) || any(greaterThan(a, uExtent * dir))) discard;
  int i = hmCell(0, a.x);
  int j = hmCell(1, a.y);
  vec2 cell = hmZ(i, j);
  if (cell.y < 0.5) discard;
  float v = cell.x;
  if (uSmoothing == 0) {
    if (uGap.x > 0.0) {
      float px = min(a.x - hmEdge(0, i), hmEdge(0, i + 1) - a.x) * abs(uScale.x);
      if (px < 0.5 * uGap.x) discard;
    }
    if (uGap.y > 0.0) {
      float py = min(a.y - hmEdge(1, j), hmEdge(1, j + 1) - a.y) * abs(uScale.y);
      if (py < 0.5 * uGap.y) discard;
    }
  } else {
    int x0; int x1; float fx;
    int y0; int y1; float fy;
    hmLerp(0, a.x, i, x0, x1, fx);
    hmLerp(1, a.y, j, y0, y1, fy);
    // Bilinear over the finite corners only, weights renormalized.
    vec2 z00 = hmZ(x0, y0);
    vec2 z10 = hmZ(x1, y0);
    vec2 z01 = hmZ(x0, y1);
    vec2 z11 = hmZ(x1, y1);
    float w00 = (1.0 - fx) * (1.0 - fy) * z00.y;
    float w10 = fx * (1.0 - fy) * z10.y;
    float w01 = (1.0 - fx) * fy * z01.y;
    float w11 = fx * fy * z11.y;
    float ws = w00 + w10 + w01 + w11;
    if (ws > 0.0) v = (w00 * z00.x + w10 * z10.x + w01 * z01.x + w11 * z11.x) / ws;
  }
  float span = uZRange.y - uZRange.x;
  float t = span == 0.0 ? 0.5 : clamp((v - uZRange.x) / span, 0.0, 1.0);
  if (uReverse > 0.5) t = 1.0 - t;
  vec4 c = texture(uLut, vec2((t * (uLutSize - 1.0) + 0.5) / uLutSize, 0.5));
  fragColor = vec4(c.rgb, c.a * uOpacity);
}
`;
