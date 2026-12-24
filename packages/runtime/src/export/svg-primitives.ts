import {
  MARKER_SYMBOLS,
  LineStep,
  arcCount,
  buildColorscaleLUT,
  colorAt,
  computeArcShape,
  embeddedFonts,
  getDefaultFontURL,
  lineCursor,
  rectCount,
  rectScreenGeometry,
  sampleColorscale,
  scalarAt,
  writeLinePoint,
  writeLineSentinel,
  type ArcData,
  type ColorInput,
  type DataTransform,
  type FillData,
  type FillPaint,
  type FillTriangulation,
  type LineData,
  type PatternFill,
  type RectData,
  type RGBA,
  type VectorEmitter,
  type VectorMarkerPath,
  type VectorMarkers,
  type VectorText,
} from '@mk7s/holochart-render';
import { encodeBase64 } from './binary.ts';
import { svgArcPath, svgInsetArcPath } from './svg-arc.ts';
import { pdfLineDashes, svgStyledLine, type SvgLinePoint } from './svg-line.ts';
import { n, paint, rgb, unit } from './svg-paint.ts';
import { svgPatterns } from './svg-pattern.ts';

export function xml(text: string): string {
  // XML 1.0 allows tabs, CR and LF but rejects the remaining C0 controls.
  return (
    text
      // eslint-disable-next-line no-control-regex
      .replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '\ufffd')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&apos;')
  );
}

function itemPaint(key: string, colors: ColorInput, i: number, opacity = 1): string {
  const rgba = [0, 0, 0, 0];
  colorAt(colors, i, rgba);
  return paint(key, rgba, opacity);
}

function markerColors([values, uniforms]: NonNullable<VectorMarkers['colorscale']>):
  ((i: number) => RGBA) | undefined {
  const lut = uniforms.uColorscale.value?.image.data;
  if (!lut) return undefined;
  const { x: lo, y: hi } = uniforms.uCRange.value;
  const reverse = uniforms.uReverse.value > 0.5;
  const { x, y, z, w } = uniforms.uNanColor.value;
  const nan: RGBA = [x, y, z, w];
  const last = lut.length / 4 - 1;
  return (i) => {
    const value = values[i]!;
    if (Math.abs(value) > 1e37) return nan;
    const t = unit((value - lo) / (hi - lo));
    const texel = (reverse ? 1 - t : t) * last;
    const first = Math.floor(texel);
    const next = Math.min(first + 1, last);
    const f = texel - first;
    const channel = (k: number): number =>
      (lut[first * 4 + k]! * (1 - f) + lut[next * 4 + k]! * f) / 255;
    return [channel(0), channel(1), channel(2), channel(3)];
  };
}

/** Canvas fills implicitly close subpaths. Make those edges available to SVG strokes as well. */
function closedMarkerPath(path: string): string {
  let prefix = '';
  let measure: SVGPathElement | undefined;
  const subpaths = path.trim().split(/(?=[Mm])/);
  for (let i = 0; i < subpaths.length; i++) {
    prefix += subpaths[i]!;
    const subpath = subpaths[i]!.trimEnd();
    if (!subpath || /[Zz]$/.test(subpath)) continue;
    subpaths[i] = `${subpath}Z`;
    if (subpaths[i + 1]?.startsWith('m')) {
      // Restore the original current point. The extra segment includes move-only subpaths.
      measure ??= document.createElementNS('http://www.w3.org/2000/svg', 'path');
      measure.setAttribute('d', `${prefix}h1`);
      const end = measure.getPointAtLength(measure.getTotalLength() + 1);
      subpaths[i] += `M${n(end.x - 1)} ${n(end.y)}`;
    }
  }
  return subpaths.join('');
}

export function background(x: number, y: number, w: number, h: number, c: RGBA | null): string {
  return c && c[3] > 0
    ? `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" ${paint('fill', c)}/>`
    : '';
}

/** Register fonts used by the actual SDF labels, not the input family's approximation. */
export class SvgFonts {
  readonly #faces = new Map<string, string>();
  #id = 0;
  readonly #base: string;

  constructor(base: string) {
    this.#base = base;
  }

  nextId(): number {
    return this.#id++;
  }

  use(source: string | undefined): string {
    if (!source) return 'sans-serif';
    let url: URL;
    try {
      url = new URL(source, this.#base);
    } catch {
      return 'sans-serif';
    }
    // The built-in faces have a name instead of a URL. An app may register its own font from a
    // same-origin blob URL: read its bytes back while the offscreen chart is alive.
    const { href } = url;
    if (
      !/^(https?|data):/.test(href) &&
      !embeddedFonts.has(href) &&
      (url.protocol !== 'blob:' || url.origin !== new URL(this.#base).origin)
    )
      return 'sans-serif';
    let name = this.#faces.get(href);
    if (!name) {
      name = `hc-export-font-${this.#faces.size}`;
      this.#faces.set(href, name);
    }
    return name;
  }

  async resolve(): Promise<SvgFontFace[]> {
    return Promise.all(
      Array.from(this.#faces, async ([href, name]) => ({
        name,
        source: href.startsWith('data:') ? href : await embedFont(href),
      })),
    );
  }
}

export interface SvgFontFace {
  readonly name: string;
  /** An embedded data URL, or an absolute reference if embedding did not succeed. */
  readonly source: string;
}

export function svgFontStyles(faces: readonly SvgFontFace[]): string {
  const rules = faces
    .filter(({ source }) => !source.startsWith('blob:'))
    .map(({ name, source }) => {
      // Escape the CSS string independently of XML. Never interpolate a user font-family name.
      const safe = source.replace(/["\\\n\r\f]/gu, (c) => `\\${c.codePointAt(0)!.toString(16)} `);
      return `@font-face{font-family:${name};src:url("${safe}")}`;
    });
  return rules.length ? `<style>${xml(rules.join(''))}</style>` : '';
}

/** Reuse the already-loaded web font where CORS permits it. Otherwise keep the absolute reference. */
async function embedFont(href: string): Promise<string> {
  try {
    let bytes = embeddedFonts.get(href);
    if (!bytes) {
      const response = await fetch(href, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) return href;
      bytes = new Uint8Array(await response.arrayBuffer());
    }
    const header = String.fromCharCode(...bytes.subarray(0, 4));
    const type =
      header === 'OTTO'
        ? 'otf'
        : header === 'wOFF'
          ? 'woff'
          : header === 'wOF2'
            ? 'woff2'
            : header === '\0\x01\0\0' || header === 'true'
              ? 'ttf'
              : undefined;
    return type ? `data:font/${type};base64,${encodeBase64(bytes)}` : href;
  } catch {
    return href;
  }
}

const finite = (...values: number[]): boolean => values.every(Number.isFinite);

/** All shape conversion stays in this lazy module. A sink has one primitive's output at a time. */
export class SvgEmitter implements VectorEmitter {
  readonly parts: string[] = [];
  readonly left: number;
  readonly bottom: number;
  readonly pixelRatio: number;
  readonly fonts: SvgFonts;
  readonly target: 'svg' | 'pdf';
  readonly patternOrigin: { readonly x: number; readonly y: number };

  constructor(
    left: number,
    bottom: number,
    pixelRatio: number,
    fonts: SvgFonts,
    target: 'svg' | 'pdf' = 'svg',
    patternOrigin = { x: left, y: 0 },
  ) {
    this.left = left;
    this.bottom = bottom;
    this.pixelRatio = pixelRatio;
    this.fonts = fonts;
    this.target = target;
    this.patternOrigin = patternOrigin;
  }

  x(data: number, transform: Readonly<DataTransform>): number {
    return this.left + (data * transform.scaleX + transform.offsetX);
  }

  y(data: number, transform: Readonly<DataTransform>): number {
    return this.bottom - (data * transform.scaleY + transform.offsetY);
  }

  rect(data: Readonly<RectData>, t: Readonly<DataTransform>): boolean {
    const count = rectCount(data);
    const patterns = this.#patterns(data.pattern, count);
    if (patterns === undefined) return false;
    for (let i = 0; i < count; i++) {
      const xa = data.x0[i]! * t.scaleX + t.offsetX;
      const xb = data.x1[i]! * t.scaleX + t.offsetX;
      const ya = data.y0[i]! * t.scaleY + t.offsetY;
      const yb = data.y1[i]! * t.scaleY + t.offsetY;
      if (!finite(xa, xb, ya, yb)) continue;
      // Snap in the same bottom-up viewport coordinates as the shader before flipping to SVG.
      const g = rectScreenGeometry(xa, ya, xb, yb, {
        borderWidth: scalarAt(data.borderWidth, i),
        borderAlign: data.borderAlign,
        pixelRatio: this.pixelRatio,
        snap: data.snap,
      });
      const x0 = this.left + Math.min(g.x0, g.x1);
      const x1 = this.left + Math.max(g.x0, g.x1);
      const y0 = this.bottom - Math.max(g.y0, g.y1);
      const y1 = this.bottom - Math.min(g.y0, g.y1);
      const width = x1 - x0;
      const height = y1 - y0;
      // The rectangle vertex shader culls empty spans before expanding the border.
      if (!(width > 1e-4 && height > 1e-4)) continue;
      const bw = g.borderWidth;
      const radius = Math.max(0, Math.min(scalarAt(data.cornerRadius, i), width / 2, height / 2));
      const fill =
        patterns?.fill(i, this.patternOrigin.x, this.patternOrigin.y, data.opacity) ??
        itemPaint('fill', data.fill, i, data.opacity);
      if (bw > 0) {
        const border = itemPaint('fill', data.borderColor, i, data.opacity);
        if (border !== 'fill="none"') {
          // An even-odd ring, not a filled outer rect: translucent fills must not show the border
          // beneath their interior (the WebGL shader mixes between two independent colors).
          const outer = roundRect(
            x0 - g.outset,
            y0 - g.outset,
            x1 + g.outset,
            y1 + g.outset,
            radius > 0 ? radius + g.outset : 0,
          );
          const inset = bw - g.outset;
          const inner = roundRect(x0 + inset, y0 + inset, x1 - inset, y1 - inset, radius - inset);
          if (outer) this.parts.push(`<path d="${outer}${inner}" fill-rule="evenodd" ${border}/>`);
          if (inner && fill !== 'fill="none"') this.parts.push(`<path d="${inner}" ${fill}/>`);
          continue;
        }
        const inset = bw - g.outset;
        const inner = roundRect(x0 + inset, y0 + inset, x1 - inset, y1 - inset, radius - inset);
        if (inner && fill !== 'fill="none"') this.parts.push(`<path d="${inner}" ${fill}/>`);
      } else if (fill !== 'fill="none"') {
        this.parts.push(
          `<rect x="${n(x0)}" y="${n(y0)}" width="${n(width)}" height="${n(height)}" rx="${n(radius)}" ${fill}/>`,
        );
      }
    }
    return true;
  }

  line(data: Readonly<LineData>, t: Readonly<DataTransform>, dash: readonly number[]): boolean {
    const starts = new Set(Array.from(data.starts ?? []));
    const lengths = this.target === 'pdf' ? pdfLineDashes(dash) : dash;
    const configured = `fill="none" stroke-linejoin="${xml(data.join)}" stroke-linecap="${xml(data.cap)}" stroke-miterlimit="${n(Math.max(1, data.miterLimit))}"${lengths.length ? ` stroke-dasharray="${lengths.join(' ')}"` : ''}`;
    let points: SvgLinePoint[] = [];
    const color = [0, 0, 0, 0];
    const check = [0, 0, 0, 0];
    const cursor = lineCursor();
    const origin = [0, 0, 0] as const;
    let width = 0;
    let styled = false;
    const flush = (): boolean => {
      if (points.length >= 2) {
        if (styled) {
          const supported = svgStyledLine(
            points,
            data,
            lengths,
            this.pixelRatio,
            this.target,
            this.parts,
            () => this.fonts.nextId(),
          );
          if (!supported) return false;
        } else if (width > 0) {
          const path = points.map(({ xy }) => xy.map(n).join(' ')).join('L');
          this.parts.push(
            `<path d="M${path}" ${configured} ${paint('stroke', color, data.opacity)} stroke-width="${n(width)}"/>`,
          );
        }
      }
      points = [];
      styled = false;
      return true;
    };
    const count = Math.min(data.x.length, data.y.length, data.z?.length ?? Infinity);
    for (let i = 0; i < count; i++) {
      if (starts.has(i)) {
        writeLineSentinel(cursor, undefined);
        if (!flush()) return false;
      }
      const x = data.x[i]!;
      const y = data.y[i]!;
      const step = writeLinePoint(
        cursor,
        undefined,
        i,
        x,
        y,
        data.z ? data.z[i]! : 0,
        data.connectGaps === true,
        origin,
      );
      if (step === LineStep.Gap && !flush()) return false;
      if (step !== LineStep.Vertex) continue;
      if (points.length === 0) {
        width = scalarAt(data.width, i, 1);
        colorAt(data.color, i, color);
      } else if (!styled) {
        const prior = points.at(-1)!.index;
        styled = scalarAt(data.width, prior, 1) !== width;
        if (!styled && data.color instanceof Float32Array) {
          colorAt(data.color, i, check);
          styled = check.some((channel, k) => channel !== color[k]);
        }
      }
      const xy: [number, number] = [this.x(x, t), this.y(y, t)];
      if (!finite(...xy)) return false;
      points.push({ xy, index: i });
    }
    return flush();
  }

  arc(data: Readonly<ArcData>, t: Readonly<DataTransform>): boolean {
    const count = arcCount(data);
    const patterns = this.#patterns(data.pattern, count);
    if (patterns === undefined) return false;
    for (let i = 0; i < count; i++) {
      const x = this.x(data.x[i]!, t);
      const y = this.y(data.y[i]!, t);
      if (!finite(x, y)) continue;
      const shape = computeArcShape({
        innerRadius: scalarAt(data.innerRadius, i),
        outerRadius: scalarAt(data.outerRadius, i),
        startAngle: scalarAt(data.startAngle, i),
        endAngle: scalarAt(data.endAngle, i),
        cornerRadius: scalarAt(data.cornerRadius, i),
        padAngle: scalarAt(data.padAngle, i),
        padRadius: scalarAt(data.padRadius, i),
      });
      if (!shape) continue;
      const outer = svgArcPath(x, y, shape);
      const bw = scalarAt(data.borderWidth, i);
      const inner = bw > 0 ? svgInsetArcPath(x, y, shape, bw) : outer;
      if (bw > 0) {
        // The shader replaces the fill in the border band, including when the border is translucent.
        const border = itemPaint('fill', data.borderColor, i, data.opacity);
        if (border !== 'fill="none"')
          this.parts.push(`<path d="${outer}${inner}" fill-rule="evenodd" ${border}/>`);
      }
      if (inner) {
        const fill =
          patterns?.fill(i, x, y, data.opacity) ?? itemPaint('fill', data.fill, i, data.opacity);
        if (fill !== 'fill="none"')
          this.parts.push(`<path d="${inner}" fill-rule="evenodd" ${fill}/>`);
      }
    }
    return true;
  }

  fill(
    data: Readonly<FillData>,
    t: Readonly<DataTransform>,
    geometry?: Readonly<Pick<FillTriangulation, 'positions' | 'indices'>>,
  ): boolean {
    const style = data.paint;
    if (data.fillRule === 'intersect') return false;
    let gradientFill: string | undefined;
    if (style?.kind === 'gradient' && style.colorscale.length) {
      if (!geometry) return false;
      const gradient = this.#gradient(geometry, style, t, data.opacity ?? 1);
      if (gradient === false) return false;
      gradientFill = gradient;
    }
    const count = Math.min(data.x.length, data.y.length);
    const rings = data.rings?.length ? data.rings : [0];
    const polygons = data.polygons ?? Array.from({ length: rings.length }, (_, i) => i);
    const patterns = this.#patterns(
      style?.kind === 'pattern' ? style.pattern : null,
      polygons.length,
    );
    if (patterns === undefined) return false;
    for (let p = 0; p < polygons.length; p++) {
      const path: string[] = [];
      for (let r = polygons[p]!; r < (polygons[p + 1] ?? rings.length); r++) {
        const points: string[] = [];
        for (let i = rings[r]!; i < (rings[r + 1] ?? count); i++) {
          const x = this.x(data.x[i]!, t);
          const y = this.y(data.y[i]!, t);
          if (finite(x, y)) points.push(`${n(x)} ${n(y)}`);
        }
        if (points.length >= 3) path.push(`M${points.join('L')}Z`);
      }
      const rule = data.fillRule === 'nonzero' ? 'nonzero' : 'evenodd';
      if (path.length) {
        const fill =
          gradientFill ??
          patterns?.fill(p, this.patternOrigin.x, this.patternOrigin.y, data.opacity ?? 1) ??
          itemPaint('fill', data.color, p, data.opacity);
        this.parts.push(`<path d="${path.join('')}" fill-rule="${rule}" ${fill}/>`);
      }
    }
    return true;
  }

  #patterns(fill: PatternFill | null, count: number) {
    // PDF tiling can introduce visible seams where diagonal hatches cross tile boundaries.
    if (fill && this.target === 'pdf') return undefined;
    return svgPatterns(fill, count, this.parts, () => this.fonts.nextId());
  }

  #gradient(
    { positions, indices }: Readonly<Pick<FillTriangulation, 'positions' | 'indices'>>,
    gradient: Extract<FillPaint, { kind: 'gradient' }>,
    transform: Readonly<DataTransform>,
    opacity: number,
  ): string | false {
    if (indices.length === 0) return 'fill="none"';
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i]!;
      const y = positions[i + 1]!;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }

    let element: string;
    let geometry: string;
    if (gradient.direction === 'radial') {
      const left = this.x(x0, transform);
      const top = this.y(y1, transform);
      const width = this.x(x1, transform) - left;
      const height = this.y(y0, transform) - top;
      if (!finite(left, top, width, height) || width === 0 || height === 0) return false;
      element = 'radialGradient';
      geometry = `cx="0.5" cy="0.5" r="0.5" gradientTransform="matrix(${width} 0 0 ${height} ${left} ${top})"`;
    } else {
      const horizontal = gradient.direction === 'horizontal';
      const start = Number.isFinite(gradient.start) ? gradient.start! : horizontal ? x0 : y0;
      const stop = Number.isFinite(gradient.stop) ? gradient.stop! : horizontal ? x1 : y1;
      if (start === stop) return paint('fill', sampleColorscale(gradient.colorscale, 0), opacity);
      const from = horizontal ? this.x(start, transform) : this.y(start, transform);
      const to = horizontal ? this.x(stop, transform) : this.y(stop, transform);
      if (!finite(from, to) || from === to) return false;
      element = 'linearGradient';
      geometry = horizontal
        ? `x1="${from}" x2="${to}" y1="0" y2="0"`
        : `x1="0" x2="0" y1="${from}" y2="${to}"`;
    }

    // SVG can keep authored hard steps. PDFKit rounds to six decimal places and needs strictly
    // increasing stitching bounds. If stops coincide there, use the renderer's sampled colors.
    let stops = gradient.colorscale
      .map(([offset, color]) => {
        const position = unit(Number.isFinite(offset) ? offset : 0);
        return [
          this.target === 'pdf' ? Math.round(position * 1e6) / 1e6 : position,
          color,
        ] as const;
      })
      .sort(([left], [right]) => left - right);
    if (this.target === 'pdf' && stops.some(([offset], i) => offset === stops[i - 1]?.[0])) {
      const bytes = buildColorscaleLUT(gradient.colorscale);
      const count = bytes.length / 4;
      stops = Array.from({ length: count }, (_, i) => {
        const k = i * 4;
        const rgba: RGBA = [
          bytes[k]! / 255,
          bytes[k + 1]! / 255,
          bytes[k + 2]! / 255,
          bytes[k + 3]! / 255,
        ];
        return [i / (count - 1), rgba] as const;
      });
    }
    const markup = stops.map(([offset, color]) => {
      const alpha = n(unit(color[3] * opacity));
      return `<stop offset="${offset}" stop-color="${rgb(color)}" stop-opacity="${alpha}"/>`;
    });
    const id = `hc-gradient-${this.fonts.nextId()}`;
    this.parts.push(
      `<defs><${element} id="${id}" gradientUnits="userSpaceOnUse" ${geometry}>${markup.join('')}</${element}></defs>`,
    );
    return `fill="url(#${id})"`;
  }

  markers(data: VectorMarkers): boolean {
    const rgba = (bytes: Uint8Array, k: number): RGBA => [
      bytes[k]! / 255,
      bytes[k + 1]! / 255,
      bytes[k + 2]! / 255,
      bytes[k + 3]! / 255,
    ];
    const paths = new Map<VectorMarkerPath, string>();
    const scaled = data.colorscale && markerColors(data.colorscale);
    if (data.colorscale && !scaled) return false;
    for (let i = 0; i < data.count; i++) {
      const k = i * 4;
      const px = data.positions[i * 3]!;
      const py = data.positions[i * 3 + 1]!;
      const pz = data.positions[i * 3 + 2]!;
      const r = data.size[i]! / 2;
      const opacity = unit(data.style[k + 2]!);
      if (!(r > 0 && opacity > 0) || Math.max(Math.abs(px), Math.abs(py), Math.abs(pz)) > 1e37)
        continue;
      const x = this.x(px, data.transform);
      const y = this.y(py, data.transform);
      if (!finite(x, y)) continue;
      const code = data.style[k + 1]!;
      const def = code < 400 ? MARKER_SYMBOLS[code % 100] : undefined;
      const path = def ? undefined : data.customPath?.(code);
      if (!def && !path) return false;
      const variant = def ? Math.floor(code / 100) : code % 8;
      const open = variant % 2 === 1;
      const lw = Math.max(open ? 1 : 0, data.style[k]!);
      const fillColor = scaled ? scaled(i) : rgba(data.fill, k);
      const strokeColor = open ? fillColor : rgba(data.stroke, k);
      const angle = data.style[k + 3]!;
      const fill = open || def?.noFill ? 'fill="none"' : paint('fill', fillColor, opacity);
      const scale = path ? r * path.frame.radiusScale : 1;
      const stroke =
        lw > 0
          ? `${paint('stroke', strokeColor, opacity)} stroke-width="${n(lw / scale)}" stroke-linejoin="round" stroke-linecap="round"`
          : 'stroke="none"';
      this.parts.push(
        `<g transform="translate(${n(x)} ${n(y)})${angle ? ` rotate(${n(angle)})` : ''}">`,
      );
      if (path) {
        let id = paths.get(path);
        if (!id) {
          const d = closedMarkerPath(path.path);
          id = `hc-marker-${this.fonts.nextId()}`;
          paths.set(path, id);
          this.parts.push(
            `<defs><path id="${id}" d="${xml(d)}" fill-rule="${path.fillRule}"/></defs>`,
          );
        }
        const { anchorX, anchorY, extent } = path.frame;
        const shape = `<use xlink:href="#${id}" transform="scale(${scale}) translate(${-anchorX} ${-anchorY})"`;
        if (!open && lw > 0 && fillColor[3] > 0 && strokeColor[3] * opacity < 1) {
          // The renderer's fill stops at the inner edge of the stroke, even if that stroke is clear.
          const half = extent * r + lw + 1;
          const bounds = `x="${n(-half)}" y="${n(-half)}" width="${n(2 * half)}" height="${n(2 * half)}"`;
          const mask = `hc-marker-mask-${this.fonts.nextId()}`;
          this.parts.push(
            `<defs><mask id="${mask}" maskUnits="userSpaceOnUse" ${bounds}><rect ${bounds} fill="white"/>${shape} fill="none" stroke="black" stroke-width="${n(lw / scale)}" stroke-linejoin="round"/></mask></defs>`,
            `<g mask="url(#${mask})">${shape} ${fill}/></g>`,
            `${shape} fill="none" ${stroke}/>`,
          );
        } else {
          this.parts.push(`${shape} ${fill} ${stroke}/>`);
        }
      } else if (def?.area === 'circle') this.parts.push(`<circle r="${n(r)}" ${fill} ${stroke}/>`);
      else if (def?.area) {
        const points = def.area.map(([x, y]) => `${n(x * r)},${n(-y * r)}`).join(' ');
        this.parts.push(`<polygon points="${points}" fill-rule="evenodd" ${fill} ${stroke}/>`);
      }
      if (def?.segments.length && lw > 0) {
        const d = def.segments
          .map(([ax, ay, bx, by]) => `M${n(ax * r)} ${n(-ay * r)}L${n(bx * r)} ${n(-by * r)}`)
          .join('');
        this.parts.push(`<path d="${d}" fill="none" ${stroke}/>`);
      }
      if (variant >= 2 && !def?.noDot)
        this.parts.push(
          `<circle r="${n(Math.max(1, r * 0.2))}" ${paint('fill', strokeColor, opacity)}/>`,
        );
      this.parts.push('</g>');
    }
    return true;
  }

  text(labels: readonly VectorText[]): boolean {
    for (const layout of labels) {
      const {
        x,
        y,
        baseline,
        wrappedLines,
        blockWidth,
        blockHeight,
        color,
        rotation,
        outline,
        decoration,
      } = layout;
      const advance = layout.fontSize * layout.lineHeight;
      const lines =
        wrappedLines ??
        layout.text.split('\n').map((text, i) => [text, baseline - i * advance] as const);
      // A text engine without line metadata may have wrapped beyond the explicit line breaks.
      if (
        !wrappedLines &&
        Number.isFinite(layout.maxWidth) &&
        blockHeight > (lines.length + 0.5) * advance
      )
        return false;
      const left =
        layout.anchorX === 'left' ? 0 : layout.anchorX === 'center' ? -blockWidth / 2 : -blockWidth;
      const align = layout.textAlign;
      const dx = left + (align === 'left' ? 0 : align === 'center' ? blockWidth / 2 : blockWidth);
      const anchor = align === 'left' ? 'start' : align === 'center' ? 'middle' : 'end';
      const family = this.fonts.use(layout.font ?? getDefaultFontURL());
      const css = `font-family="${family},Arial,sans-serif" font-size="${n(layout.fontSize)}" text-anchor="${anchor}"`;
      const halo =
        outline && outline.width > 0
          ? ` ${paint('stroke', outline.color)} stroke-width="${n(outline.width * 2)}" stroke-linejoin="round" paint-order="stroke"`
          : '';
      const linesCss = decoration
        ? [
            decoration.under && 'underline',
            decoration.over && 'overline',
            decoration.through && 'line-through',
          ]
            .filter(Boolean)
            .join(' ')
        : '';
      this.parts.push(
        `<text transform="translate(${n(this.left + x)} ${n(this.bottom - y)})${rotation ? ` rotate(${n((-rotation * 180) / Math.PI)})` : ''}" ${css} ${paint('fill', color)}${halo}${linesCss ? ` text-decoration="${linesCss}"` : ''} xml:space="preserve">${lines.map(([line, baseline]) => `<tspan x="${n(dx)}" y="${n(-baseline)}">${xml(line)}</tspan>`).join('')}</text>`,
      );
    }
    return true;
  }
}

function roundRect(x: number, y: number, right: number, bottom: number, radius: number): string {
  const r = Math.max(0, Math.min(radius, (right - x) / 2, (bottom - y) / 2));
  if (right <= x || bottom <= y) return '';
  if (r === 0) return `M${n(x)} ${n(y)}H${n(right)}V${n(bottom)}H${n(x)}Z`;
  const corner = `A${n(r)} ${n(r)} 0 0 1`;
  return `M${n(x + r)} ${n(y)}H${n(right - r)}${corner} ${n(right)} ${n(y + r)}V${n(bottom - r)}${corner} ${n(right - r)} ${n(bottom)}H${n(x + r)}${corner} ${n(x)} ${n(bottom - r)}V${n(y + r)}${corner} ${n(x + r)} ${n(y)}Z`;
}
