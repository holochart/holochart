/**
 * Pure logic behind the text primitive (`text.ts`): public label/style types, style resolution to
 * troika layout properties, change detection (which labels must be re-typeset), anchor/rotation
 * mapping, billboard / screen-size placement math, and the color encoding used by troika's
 * `BatchedText`.
 *
 * Kept free of troika imports so it is unit-testable in node (three's math classes are fine).
 */
import { Quaternion, Vector3 } from 'three';
import type { RGBA } from '../types.ts';
import {
  normalizeFontStyle,
  normalizeFontWeight,
  resolveDrawnFontURL,
  type TextFont,
  type GlyphFontRequest,
  type TextFontStyle,
  type TextFontWeight,
} from './text-fonts.ts';
import { TEXT_DEFAULT_LINE_HEIGHT, type FontMetricsOracle } from './text-metrics.ts';
import { layoutTextRuns, textRunFont, type TextRunLines } from './text-runs.ts';
import {
  hasDecorationLines,
  parseLinePosition,
  parseTextShadow,
  resolveTextTransform,
  type TextDecorationLines,
} from './text-style.ts';

/** Horizontal anchor: which side of the text block sits at the label position (Plotly `xanchor`). */
export type TextAnchorX = 'left' | 'center' | 'right';

/**
 * Vertical anchor (Plotly `yanchor`): `top`/`middle`/`bottom` of the text block (line boxes), or
 * `baseline` = the baseline of the *first* line (like SVG `<text y>`).
 */
export type TextAnchorY = 'top' | 'middle' | 'bottom' | 'baseline';

/**
 * What to do when a label exceeds `maxWidth`:
 * - `wrap`: troika wraps at whitespace/hyphens (native, uses the real font file);
 * - `ellipsis`: each line is truncated with `…` using the font metrics oracle *before* typesetting
 *   (approximate: the oracle's canvas/fallback metrics may differ slightly from the SDF font);
 * - `none`: no wrapping, text may overflow.
 */
export type TextOverflow = 'wrap' | 'ellipsis' | 'none';

/** `fixed`: text lies in the world XY plane (2D charts). `billboard`: text faces the camera (3D). */
export type TextMode = 'fixed' | 'billboard';

/**
 * `screen`: font sizes and offsets are CSS px regardless of camera distance or zoom (scaled per
 * frame). `world`: sizes are world units (in 2D pixel space the two are identical).
 */
export type TextSizing = 'screen' | 'world';

/** Glyph outline / halo / shadow (troika's outline pass: one extra draw call when any is set). */
export interface TextOutline {
  /** Outline width in px. Keep ≲ 10% of the font size: the SDF has a limited distance range. */
  width: number;
  /** sRGB 0–1 RGBA. */
  color: RGBA;
  /** Blur radius in px (soft shadow). Default 0. */
  blur?: number;
  /** Shadow offset in px, +x right. Default 0. */
  offsetX?: number;
  /** Shadow offset in px, +y down (screen convention). Default 0. */
  offsetY?: number;
}

/** Style shared by all labels ({@link TextData.style}) and overridable per label. */
export interface TextStyle {
  /** Merged field-by-field: `{ ...defaults, ...style.font, ...label.font }`. */
  font?: Partial<TextFont>;
  /** sRGB 0–1 RGBA, straight alpha. Default opaque black. */
  color?: RGBA;
  /** Default `left`. */
  anchorX?: TextAnchorX;
  /** Default `baseline`. */
  anchorY?: TextAnchorY;
  /**
   * Rotation in degrees, Plotly `textangle` / `tickangle` convention: **clockwise positive on
   * screen**, about the anchor point. Default 0.
   */
  angle?: number;
  /** Max line width in px (font units). Default: unlimited. */
  maxWidth?: number;
  /** Default `wrap`. Only used when `maxWidth` is finite. */
  overflow?: TextOverflow;
  /** Alignment of lines within a multi-line block. Default: follows `anchorX`. */
  align?: 'left' | 'center' | 'right';
  /** Line advance as a multiple of the font size. Default {@link TEXT_DEFAULT_LINE_HEIGHT}. */
  lineHeight?: number;
  /**
   * Outline/halo/shadow; `null` disables an outline inherited from the shared style. An outline
   * takes precedence over `font.shadow`, which otherwise becomes the outline pass (a CSS shadow is
   * an outline of width 0 with blur and offset).
   */
  outline?: TextOutline | null;
  /** Screen-space offset from the anchor in px, `[dx, dy]` with +y down. Not rotated by `angle`. */
  offset?: readonly [number, number];
}

/** One label. Position is in DATA space (see `DataTransform`); JS numbers are float64. */
export interface TextLabel extends TextStyle {
  /** The text, or its plain-text equivalent when {@link TextLabel.runs} is set. */
  text: string;
  x: number;
  y: number;
  /** Default 0. */
  z?: number;
  /**
   * Rich text (E2.10): lines of styled runs, drawn instead of `text` as one batch member per run
   * (see text-runs.ts). Leave unset for plain text, which is drawn as one member (the fast path).
   * Rich labels do not wrap or ellipsize (`maxWidth` is ignored), like Plotly's SVG text.
   */
  runs?: TextRunLines;
}

/** Defaults applied under {@link TextStyle.font}. */
export const TEXT_DEFAULT_FONT: Readonly<
  Required<Pick<TextFont, 'family' | 'size' | 'weight' | 'style'>>
> = Object.freeze({
  family: 'sans-serif',
  size: 12,
  weight: 400,
  style: 'normal',
});

const DEFAULT_COLOR: RGBA = [0, 0, 0, 1];

/** Properties handed to a troika `Text`; changing any of them forces a re-typeset. */
export interface TroikaLayoutProps {
  text: string;
  font: string | null;
  fontSize: number;
  fontWeight: number;
  fontStyle: TextFontStyle;
  lineHeight: number;
  maxWidth: number;
  whiteSpace: 'normal' | 'nowrap';
  anchorX: TextAnchorX;
  anchorY: 'top' | 'middle' | 'bottom' | 'top-baseline';
  textAlign: 'left' | 'center' | 'right';
}

/** A label with every style field resolved. */
export interface ResolvedTextLabel {
  layout: TroikaLayoutProps;
  /** Identity of `layout`: equal keys ⇒ the typeset glyphs can be reused as-is. */
  key: string;
  color: RGBA;
  /** The explicit outline, else the one derived from `font.shadow`, else `null`. */
  outline: TextOutline | null;
  /**
   * Decoration lines (`font.lineposition`), or `null` for none. Not part of {@link key}: the lines
   * are drawn from the typeset glyph positions, they do not change them.
   */
  decoration: TextDecorationLines | null;
  /** Rotation about +z in radians (counter-clockwise, world convention). */
  rotation: number;
  offsetX: number;
  offsetY: number;
  /** False when the position is not finite, the font size is not positive, or the text is empty. */
  visible: boolean;
  /** Index of the label this member draws (a rich label has one member per run). */
  owner: number;
  /**
   * Position of the member's origin relative to the label anchor, px in the text plane (+y up),
   * rotated with the label: 0 for plain labels, the run's baseline origin for rich ones.
   */
  localX: number;
  localY: number;
}

/**
 * Font resolver signature (default: {@link resolveDrawnFontURL}, i.e. registered families, else
 * the built-in default font once its face has loaded).
 */
export type FontURLResolver = (
  family: string,
  weight?: TextFontWeight,
  style?: TextFontStyle,
  text?: string,
) => string | undefined;

/** Map a Plotly-style vertical anchor to troika's `anchorY`. */
export function troikaAnchorY(anchor: TextAnchorY): TroikaLayoutProps['anchorY'] {
  return anchor === 'baseline' ? 'top-baseline' : anchor;
}

/**
 * Plotly angle (degrees, clockwise on screen) → rotation about +z in radians. World space is +y up
 * (ADR-008), so clockwise on screen is a negative rotation.
 */
export function textAngleToRotation(degrees: number): number {
  return Number.isFinite(degrees) && degrees !== 0 ? (-degrees * Math.PI) / 180 : 0;
}

/** Stable identity string for layout props (field order is fixed by construction). */
export function layoutKey(p: TroikaLayoutProps): string {
  return [
    p.font ?? '',
    p.fontSize,
    p.fontWeight,
    p.fontStyle,
    p.lineHeight,
    p.maxWidth,
    p.whiteSpace,
    p.anchorX,
    p.anchorY,
    p.textAlign,
    p.text,
  ].join('\u0001');
}

/**
 * The family, weight and style a label is drawn with (label font over the shared style over
 * {@link TEXT_DEFAULT_FONT}), i.e. what picks its font file. Cheap: used to find the default font
 * faces a set of labels needs before typesetting them.
 */
export function labelFontRequest(
  label: TextLabel,
  style: TextStyle,
): GlyphFontRequest & { weight: number; style: TextFontStyle } {
  return {
    family: label.font?.family ?? style.font?.family ?? TEXT_DEFAULT_FONT.family,
    weight: normalizeFontWeight(label.font?.weight ?? style.font?.weight),
    style: normalizeFontStyle(label.font?.style ?? style.font?.style),
  };
}

/**
 * Every face a label is drawn with: {@link labelFontRequest}, or one per run of a rich label
 * (so the default font's bold and italic faces load only when a run needs them).
 */
export function labelFontRequests(
  label: TextLabel,
  style: TextStyle,
  includeText = false,
): (GlyphFontRequest & { weight: number; style: TextFontStyle })[] {
  const base = labelFontRequest(label, style);
  const glyphs = (text: string, font?: Partial<TextFont>): { text?: string } =>
    includeText
      ? {
          text: resolveTextTransform({
            textcase: font?.textcase ?? label.font?.textcase ?? style.font?.textcase,
            variant: font?.variant ?? label.font?.variant ?? style.font?.variant,
          }).transform(String(text)),
        }
      : {};
  if (!label.runs)
    return label.text == null || label.text === '' ? [] : [{ ...base, ...glyphs(label.text) }];
  const out: (GlyphFontRequest & { weight: number; style: TextFontStyle })[] = [];
  for (const line of label.runs) {
    for (const run of line) {
      if (run.text.trim() === '') continue;
      const f = run.font;
      out.push({
        family: f?.family ?? base.family,
        weight: f?.weight !== undefined ? normalizeFontWeight(f.weight) : base.weight,
        style: f?.style !== undefined ? normalizeFontStyle(f.style) : base.style,
        ...glyphs(run.text, f),
      });
    }
  }
  return out;
}

/**
 * Resolve a label into the members that draw it, appended to `out`: one for a plain label
 * ({@link resolveTextLabel}), one per non-blank run for a rich one, each positioned by
 * {@link layoutTextRuns} relative to the label anchor. `owner` is the label's index.
 */
export function resolveTextLabelMembers(
  label: TextLabel,
  style: TextStyle,
  oracle: FontMetricsOracle,
  resolveFont: FontURLResolver,
  owner: number,
  out: ResolvedTextLabel[],
): void {
  const runs = label.runs;
  if (!runs) {
    const r = resolveTextLabel(label, style, oracle, resolveFont);
    r.owner = owner;
    if (r.layout.font !== '') out.push(r);
    return;
  }
  const base: TextFont = {
    ...TEXT_DEFAULT_FONT,
    ...style.font,
    ...label.font,
  };
  const pick = <K extends keyof TextStyle>(k: K): TextStyle[K] =>
    label[k] !== undefined ? label[k] : style[k];
  const layout = layoutTextRuns(
    runs,
    {
      font: base,
      lineHeight: pick('lineHeight'),
      anchorX: pick('anchorX'),
      anchorY: pick('anchorY'),
      align: pick('align'),
    },
    oracle,
  );
  const color = pick('color');
  for (const item of layout.items) {
    const run = item.run;
    if (run.text.trim() === '') continue;
    const member: TextLabel = {
      text: run.text,
      x: label.x,
      y: label.y,
      ...(label.z !== undefined ? { z: label.z } : {}),
      font: textRunFont(base, run),
      anchorX: 'left',
      anchorY: 'baseline',
      align: 'left',
      maxWidth: Infinity,
    };
    const c = run.color ?? color;
    if (c !== undefined) member.color = c;
    const angle = pick('angle');
    if (angle !== undefined) member.angle = angle;
    const offset = pick('offset');
    if (offset !== undefined) member.offset = offset;
    const outline = pick('outline');
    if (outline !== undefined) member.outline = outline;
    const lineHeight = pick('lineHeight');
    if (lineHeight !== undefined) member.lineHeight = lineHeight;
    const r = resolveTextLabel(member, style, oracle, resolveFont);
    r.owner = owner;
    r.localX = item.x;
    r.localY = item.y;
    if (r.layout.font !== '') out.push(r);
  }
}

/** Resolve a label against the shared style: fonts, overflow handling, anchors, paint. */
export function resolveTextLabel(
  label: TextLabel,
  style: TextStyle,
  oracle: FontMetricsOracle,
  resolveFont: FontURLResolver = resolveDrawnFontURL,
): ResolvedTextLabel {
  const pick = <K extends keyof TextStyle>(k: K): TextStyle[K] =>
    label[k] !== undefined ? label[k] : style[k];
  const pickFont = <K extends keyof TextFont>(k: K): TextFont[K] | undefined =>
    label.font?.[k] ?? style.font?.[k];
  const request = labelFontRequest(label, style);
  const weight = request.weight;
  // textcase + variant: the drawn text and size (the metrics oracle applies the same rule).
  const transform = resolveTextTransform({
    textcase: pickFont('textcase'),
    variant: pickFont('variant'),
  });
  const font: TextFont = {
    family: request.family,
    size: (pickFont('size') ?? TEXT_DEFAULT_FONT.size) * transform.sizeScale,
    weight,
    style: request.style,
  };
  const anchorX = pick('anchorX') ?? 'left';
  const anchorY = pick('anchorY') ?? 'baseline';
  const maxWidthIn = pick('maxWidth');
  const maxWidth =
    maxWidthIn !== undefined && Number.isFinite(maxWidthIn) ? Math.max(0, maxWidthIn) : Infinity;
  const overflow = pick('overflow') ?? 'wrap';
  const lineHeightIn = pick('lineHeight');
  const lineHeight =
    lineHeightIn !== undefined && lineHeightIn > 0 ? lineHeightIn : TEXT_DEFAULT_LINE_HEIGHT;

  let text = transform.transform(label.text == null ? '' : String(label.text));
  const sizeOk = Number.isFinite(font.size) && font.size > 0;
  let wrap = false;
  if (maxWidth !== Infinity && sizeOk) {
    if (overflow === 'ellipsis') text = oracle.ellipsize(text, font, maxWidth);
    else if (overflow === 'wrap') wrap = true;
  }

  const layout: TroikaLayoutProps = {
    text,
    font: resolveFont(font.family, font.weight, font.style, text) ?? null,
    fontSize: sizeOk ? font.size : 0,
    fontWeight: weight,
    fontStyle: font.style ?? 'normal',
    lineHeight,
    maxWidth: wrap ? maxWidth : Infinity,
    whiteSpace: wrap ? 'normal' : 'nowrap',
    anchorX,
    anchorY: troikaAnchorY(anchorY),
    textAlign: pick('align') ?? anchorX,
  };
  const color = pick('color') ?? DEFAULT_COLOR;
  const outline = pick('outline') ?? shadowOutline(pickFont('shadow'), color, font.size) ?? null;
  const lines = parseLinePosition(pickFont('lineposition'));
  const offset = pick('offset');
  const z = label.z ?? 0;
  return {
    layout,
    key: layoutKey(layout),
    color,
    outline: outline && isVisibleOutline(outline) ? outline : null,
    decoration: hasDecorationLines(lines) ? lines : null,
    rotation: textAngleToRotation(pick('angle') ?? 0),
    offsetX: offset?.[0] ?? 0,
    offsetY: offset?.[1] ?? 0,
    owner: 0,
    localX: 0,
    localY: 0,
    visible:
      sizeOk &&
      text.length > 0 &&
      Number.isFinite(label.x) &&
      Number.isFinite(label.y) &&
      Number.isFinite(z),
  };
}

/** Whether an outline draws anything (troika skips the outline pass otherwise). */
function isVisibleOutline(o: TextOutline): boolean {
  return o.width > 0 || (o.blur ?? 0) > 0 || (o.offsetX ?? 0) !== 0 || (o.offsetY ?? 0) !== 0;
}

/**
 * A `font.shadow` as the troika outline pass: a CSS shadow is an outline of width 0 with the
 * shadow's blur and offset (troika's outline offset is +y down, like CSS); Plotly's `auto` is a
 * 1 px halo ({@link parseTextShadow}). `undefined` when there is no shadow.
 */
export function shadowOutline(
  shadow: string | undefined,
  textColor: RGBA,
  fontSize: number,
): TextOutline | undefined {
  const s = parseTextShadow(shadow, textColor, fontSize);
  if (!s || s.color[3] <= 0) return undefined;
  return { width: s.width, color: s.color, blur: s.blur, offsetX: s.offsetX, offsetY: s.offsetY };
}

/** Result of {@link assignLabelSlots}. */
export interface SlotAssignment {
  /** For each next label: index of the reused candidate, or -1 when a new member is needed. */
  slot: Int32Array;
  /** For each next label: 1 when the member must be re-typeset (its key differs). */
  resync: Uint8Array;
}

/**
 * Match next labels to existing troika members so that as few as possible are re-typeset.
 *
 * `candidateKeys` lists the current members (active ones first, in label order, then pooled ones).
 * Priority per label: (1) the candidate at the same index with the same key (stable identity);
 * (2) any unused candidate with the same key — e.g. tick labels that shift position while panning
 * keep their glyphs; (3) any unused candidate, re-typeset; (4) a new member. O(n) with hashing.
 */
export function assignLabelSlots(
  candidateKeys: readonly string[],
  nextKeys: readonly string[],
): SlotAssignment {
  const n = nextKeys.length;
  const slot = new Int32Array(n).fill(-1);
  const resync = new Uint8Array(n);
  const used = new Uint8Array(candidateKeys.length);

  for (let i = 0; i < n && i < candidateKeys.length; i++) {
    if (candidateKeys[i] === nextKeys[i]) {
      slot[i] = i;
      used[i] = 1;
    }
  }

  const byKey = new Map<string, number[]>();
  for (let c = candidateKeys.length - 1; c >= 0; c--) {
    if (used[c]) continue;
    const key = candidateKeys[c]!;
    const list = byKey.get(key);
    if (list) list.push(c);
    else byKey.set(key, [c]);
  }
  for (let i = 0; i < n; i++) {
    if (slot[i] !== -1) continue;
    const list = byKey.get(nextKeys[i]!);
    // Lists are built in reverse, so pop() yields the lowest candidate index first.
    const c = list?.pop();
    if (c !== undefined) {
      slot[i] = c;
      used[c] = 1;
    }
  }

  let free = 0;
  for (let i = 0; i < n; i++) {
    if (slot[i] !== -1) continue;
    while (free < candidateKeys.length && used[free]) free++;
    if (free < candidateKeys.length) {
      slot[i] = free;
      used[free] = 1;
    }
    resync[i] = 1;
  }
  return { slot, resync };
}

/**
 * World units per CSS pixel at view-space depth `viewZ` (negative in front of a three.js camera),
 * derived from the projection matrix (column-major `elements`) so it covers perspective, zoomed,
 * and orthographic cameras alike: `2 · w / (P[5] · viewportHeight)` with `w = P[11]·z + P[15]`.
 * Returns `NaN` when the point is at or behind the camera plane.
 */
export function worldPerPixel(
  projection: ArrayLike<number>,
  viewZ: number,
  viewportHeight: number,
): number {
  const w = projection[11]! * viewZ + projection[15]!;
  const sy = projection[5]!;
  if (!(w > 0) || !(sy !== 0) || !(viewportHeight > 0)) return NaN;
  return (2 * w) / (Math.abs(sy) * viewportHeight);
}

const Z_AXIS = new Vector3(0, 0, 1);
const tmpRotation = new Quaternion();
const tmpOffset = new Vector3();

/** Output of {@link computeLabelPlacement}: a troika member's local transform. */
export interface LabelPlacement {
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
}

/**
 * Place one label in the batch's local space.
 *
 * - `base`: anchor position (data → world, in the batch's parent-local space);
 * - `orientation`: the text plane's orientation — identity in `fixed` mode, the camera's rotation
 *   relative to the batch in `billboard` mode;
 * - `unitScale`: local units per CSS px (1 in 2D pixel space or with `sizing: 'world'`).
 *
 * The rotation by `rotation` (radians, +z) is applied inside the text plane; the px offset is
 * applied in the plane but *not* rotated (Plotly semantics), with +y down. `localX`/`localY` (px,
 * +y up) move a rich label's run member within the label: they rotate with it.
 */
export function computeLabelPlacement(
  out: LabelPlacement,
  base: Readonly<Vector3>,
  offsetX: number,
  offsetY: number,
  rotation: number,
  orientation: Readonly<Quaternion>,
  unitScale: number,
  localX = 0,
  localY = 0,
): LabelPlacement {
  tmpRotation.setFromAxisAngle(Z_AXIS, rotation);
  out.quaternion.copy(orientation).multiply(tmpRotation);
  tmpOffset.set(offsetX * unitScale, -offsetY * unitScale, 0).applyQuaternion(orientation);
  out.position.copy(base).add(tmpOffset);
  if (localX !== 0 || localY !== 0) {
    tmpOffset.set(localX * unitScale, localY * unitScale, 0).applyQuaternion(out.quaternion);
    out.position.add(tmpOffset);
  }
  out.scale.setScalar(unitScale);
  return out;
}

/** sRGB → linear transfer function (IEC 61966-2-1). */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Linear → sRGB transfer function (IEC 61966-2-1). */
export function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/**
 * Channel value to pass to `Color.setRGB(v, v, v, SRGBColorSpace)` for a troika `BatchedText`
 * member so that the *rendered* color matches the requested sRGB value `srgb`.
 *
 * Why: `BatchedText` packs each member color as an sRGB hex byte (`Color.getHex()`) and its shader
 * decodes it as `byte / 256` into `diffuse`, which three then treats as *linear* and converts to
 * sRGB on output. So the byte must hold the linear value (scaled by 256, not 255); we pick the byte
 * whose rendered sRGB value is closest. Setting the Color from `byte / 255` in sRGB makes
 * `getHex()` return exactly `byte`, with or without `ColorManagement`. Precision is limited by the
 * 8-bit linear encoding (max error per channel, in 1/255 units): 0.6 for sRGB ≥ 0.4, 1.5 for
 * 0.2–0.4, 2.5 for 0.1–0.2, and up to 6 for very dark values < 0.1 (black itself is exact).
 */
export function batchedColorChannel(srgb: number): number {
  const c = Number.isFinite(srgb) ? Math.min(1, Math.max(0, srgb)) : 0;
  const exact = srgbToLinear(c) * 256;
  const lo = Math.min(255, Math.floor(exact));
  const hi = Math.min(255, lo + 1);
  const byte =
    Math.abs(linearToSrgb(lo / 256) - c) <= Math.abs(linearToSrgb(hi / 256) - c) ? lo : hi;
  return byte / 255;
}

/** Clamp an alpha value to [0, 1] (non-finite → 1). */
export function clampAlpha(a: number): number {
  return Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : 1;
}
