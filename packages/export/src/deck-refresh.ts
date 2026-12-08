import { posix as path } from 'node:path';
import { Buffer } from 'node:buffer';
import { DOMParser, XMLSerializer, type Document, type Element } from '@xmldom/xmldom';
import { strToU8, unzipSync, zipSync, type Unzipped } from 'fflate';
import { decodeSharePayload } from '@mk7s/holochart-core/share';
import type { HeadlessRenderer, RenderOptions } from './index.ts';

const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const SVG = 'http://schemas.microsoft.com/office/drawing/2016/SVG/main';
const SVG_EXTENSION = '{96DAC541-7B7A-43D3-8B79-37D633B846F1}';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const TYPES = 'http://schemas.openxmlformats.org/package/2006/content-types';
const XL = `${R}/hyperlink`;
const DEFAULT_BASE = 'https://mk7s.dev/holochart/';
const MAX_DECK = 128 * 1024 * 1024;
const MAX_XML = 4 * 1024 * 1024;
const MAX_RECORD = 2 * 1024 * 1024;
const readText = new TextDecoder('utf-8', { fatal: true });

export interface DeckRefreshOptions {
  /** Explicit publication base URLs, including the base path. Defaults to mk7s.dev/holochart/. */
  readonly shareBases?: readonly string[];
  /** Existing published URL to replacement published URL, for immutable revisions. */
  readonly revisions?: Readonly<Record<string, string>>;
  readonly projection?: RenderOptions['projection'];
}

function unpack(bytes: Uint8Array): Unzipped {
  if (bytes.length > MAX_DECK) throw new Error('PowerPoint file exceeds 128 MiB');
  let total = 0;
  const names = new Set<string>();
  return unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (
        !name ||
        name.includes('\\') ||
        name.includes('\0') ||
        name.startsWith('/') ||
        name.split('/').includes('..') ||
        name === '__proto__' ||
        names.has(name)
      )
        throw new Error('Invalid PowerPoint package entry');
      names.add(name);
      total += originalSize;
      if (total > MAX_DECK || names.size > 4096) throw new Error('PowerPoint package is too large');
      return true;
    },
  });
}

function xml(files: Unzipped, part: string): Document {
  const bytes = files[part];
  if (!(bytes instanceof Uint8Array) || bytes.length > MAX_XML)
    throw new Error(`Invalid XML part ${part}`);
  const text = readText.decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error(`Unsupported declaration in ${part}`);
  return new DOMParser({
    onError: (level, message) => {
      if (level !== 'warning') throw new Error(`${part}: ${message}`);
    },
  }).parseFromString(text.replace(/^<\?xml\s[^?]*\?>/, ''), 'application/xml');
}

function save(files: Unzipped, part: string, doc: Document) {
  // xmldom represents the declaration as a processing instruction rather than an XML declaration.
  files[part] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?>' +
      new XMLSerializer().serializeToString(doc, { requireWellFormed: true }),
  );
}

function related(from: string, target: string): string {
  return target.startsWith('/')
    ? path.normalize(target.slice(1))
    : path.join(path.dirname(from), target);
}

function baseUrl(value: string) {
  const url = new URL(value);
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.href.includes('?') ||
    url.href.includes('#')
  )
    throw new TypeError('Use an HTTPS publication base, or HTTP on loopback');
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

/** The deck can name a chart, but cannot designate a host to contact. */
function publication(href: string, bases: readonly URL[]) {
  const url = new URL(href);
  const id = /\/c\/([\w-]{43})$/.exec(url.pathname)?.[1];
  const base = bases.find(
    (value) => value.origin === url.origin && url.pathname === `${value.pathname}c/${id}`,
  );
  if (
    !id ||
    !base ||
    url.username ||
    url.password ||
    url.href.includes('#') ||
    url.href.includes('?')
  )
    throw new Error(
      'A linked chart is outside the configured publication bases or is not a published short link',
    );
  return { href: url.href, record: new URL(`api/shares/${id}`, base) };
}

async function readFigure(record: URL) {
  const response = await fetch(record, { redirect: 'error', signal: AbortSignal.timeout(15_000) });
  if (!response.ok || !response.body)
    throw new Error(`Published chart request returned ${response.status}`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.length;
      if (bytes > MAX_RECORD) throw new Error('Published chart exceeds 2 MiB');
      chunks.push(next.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const json = JSON.parse(readText.decode(Buffer.concat(chunks, bytes))) as { payload?: unknown };
  const payload = decodeSharePayload(json?.payload);
  if (!payload.figure) throw new Error('Published link does not contain a figure');
  return payload.figure;
}

function first(parent: Element | Document, ns: string, name: string): Element | undefined {
  return parent.getElementsByTagNameNS(ns, name).item(0) ?? undefined;
}

function pngDimensions(bytes: Uint8Array) {
  if (bytes.length < 24) return;
  const header = Buffer.from(bytes.buffer, bytes.byteOffset, 24);
  if (header.readBigUInt64BE(0) !== 0x89504e470d0a1a0an || header.readUInt32BE(8) !== 13) return;
  if (header.toString('ascii', 12, 16) !== 'IHDR') return;
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

/** Restore the vector extension if the editor kept only the embedded PNG. */
function addSvgBlip(doc: Document, blip: Element) {
  let list = first(blip, A, 'extLst');
  if (!list) {
    list = doc.createElementNS(A, 'a:extLst');
    blip.appendChild(list);
  }
  let extension = Array.from(list.getElementsByTagNameNS(A, 'ext')).find(
    (node) => node.getAttribute('uri') === SVG_EXTENSION,
  );
  if (!extension) {
    extension = doc.createElementNS(A, 'a:ext');
    extension.setAttribute('uri', SVG_EXTENSION);
    list.appendChild(extension);
  }
  const vector = doc.createElementNS(SVG, 'asvg:svgBlip');
  extension.appendChild(vector);
  return vector;
}

function attributesInUse(slide: Document) {
  const used = new Set<string>();
  for (const node of Array.from(slide.getElementsByTagName('*'))) {
    for (const attr of Array.from(node.attributes))
      if (attr.namespaceURI === R) used.add(attr.value);
  }
  return used;
}

/** Editors split styled note paragraphs into multiple runs. Match the whole generated paragraph. */
function refreshNotes(notes: Document, summaries: ReadonlyMap<string, string>) {
  let changed = false;
  for (const shape of Array.from(notes.getElementsByTagNameNS(P, 'sp'))) {
    if (first(shape, P, 'ph')?.getAttribute('type') !== 'body') continue;
    for (const paragraph of Array.from(shape.getElementsByTagNameNS(A, 'p'))) {
      if (first(paragraph, A, 'br') || first(paragraph, A, 'fld')) continue;
      const runs = Array.from(paragraph.getElementsByTagNameNS(A, 't'));
      const parts = runs.map((run) => run.textContent ?? '');
      const original = parts.join('');
      const replacement = summaries.get(original);
      if (replacement === undefined || original === replacement) continue;
      // Keep the runs and their formatting. Use code points so a run cannot split a surrogate pair.
      const chars = [...replacement];
      let offset = 0;
      for (const [i, run] of runs.entries()) {
        const end = i === runs.length - 1 ? chars.length : offset + [...parts[i]!].length;
        const value = chars.slice(offset, end).join('');
        if (value !== parts[i]) run.textContent = value;
        offset = end;
      }
      changed = true;
    }
  }
  return changed;
}

/** Refresh linked Holochart pictures in a copy of the deck, retaining unrelated package parts. */
export async function refreshPictures(
  bytes: Uint8Array,
  renderer: Pick<HeadlessRenderer, 'render'>,
  options: DeckRefreshOptions,
) {
  const bases = (options.shareBases?.length ? options.shareBases : [DEFAULT_BASE]).map(baseUrl);
  const replacements = new Map(
    Object.entries(options.revisions ?? {}).map(([before, after]) => [
      publication(before, bases).href,
      publication(after, bases),
    ]),
  );
  const usedReplacements = new Set<string>();
  const files = unpack(bytes);
  if (Object.keys(files).some((name) => name.startsWith('_xmlsignatures/')))
    throw new Error('Cannot refresh a digitally signed deck');
  const size = first(xml(files, 'ppt/presentation.xml'), P, 'sldSz');
  const wide = Number(size?.getAttribute('cx')) / Number(size?.getAttribute('cy')) > 1.5;
  const originals = new Set<string>();
  let updated = 0;
  for (const slidePart of Object.keys(files).filter((name) =>
    /^ppt\/slides\/slide\d+\.xml$/.test(name),
  )) {
    const relPart = path.join(path.dirname(slidePart), '_rels', `${path.basename(slidePart)}.rels`);
    if (!files[relPart]) continue;
    const slide = xml(files, slidePart);
    const rels = xml(files, relPart);
    const byId = new Map(
      Array.from(rels.getElementsByTagNameNS(REL, 'Relationship'), (node) => [
        node.getAttribute('Id'),
        node,
      ]),
    );
    const previous = new Set<Element>();
    const summaries = new Map<string, string>();
    let serial = 0;
    const append = (type: string, target: string, external = false) => {
      let id: string;
      do {
        id = `rIdHolochartRefresh${++serial}`;
      } while (byId.has(id));
      const node = rels.createElementNS(REL, 'Relationship');
      node.setAttribute('Id', id);
      node.setAttribute('Type', type);
      node.setAttribute('Target', target);
      if (external) node.setAttribute('TargetMode', 'External');
      rels.documentElement!.appendChild(node);
      byId.set(id, node);
      return id;
    };
    for (const pic of Array.from(slide.getElementsByTagNameNS(P, 'pic'))) {
      const props = first(pic, P, 'cNvPr');
      const click = props && first(props, A, 'hlinkClick');
      const hyper = byId.get(click?.getAttributeNS(R, 'id') ?? null);
      const target = hyper?.getAttribute('Target');
      if (
        !props ||
        !click ||
        !hyper ||
        !target ||
        hyper.getAttribute('Type') !== XL ||
        hyper.getAttribute('TargetMode') !== 'External' ||
        !/\/c\/[\w-]{43}(?:[?#]|$)/.test(target)
      )
        continue;
      const before = publication(target, bases);
      const after = replacements.get(before.href) ?? before;
      if (replacements.has(before.href)) usedReplacements.add(before.href);
      const blip = first(pic, A, 'blip');
      const vector = first(pic, SVG, 'svgBlip');
      const png = byId.get(blip?.getAttributeNS(R, 'embed') ?? null);
      const svg = byId.get(vector?.getAttributeNS(R, 'embed') ?? null);
      if (
        !blip ||
        !png ||
        (vector && !svg) ||
        [png, ...(svg ? [svg] : [])].some(
          (node) => node.hasAttribute('TargetMode') || node.getAttribute('Type') !== `${R}/image`,
        )
      )
        throw new Error('Published picture has a missing or invalid embedded image relationship');
      const pngPart = related(slidePart, png.getAttribute('Target') ?? '');
      const svgPart = svg && related(slidePart, svg.getAttribute('Target') ?? '');
      if (
        !pngPart.startsWith('ppt/media/') ||
        !pngPart.endsWith('.png') ||
        (svgPart && (!svgPart.startsWith('ppt/media/') || !svgPart.endsWith('.svg'))) ||
        !files[pngPart]
      )
        throw new Error('Invalid embedded chart media');
      const pixels = pngDimensions(files[pngPart]!);
      const source = svgPart ? xml(files, svgPart).documentElement : null;
      const width = source ? Number(source.getAttribute('width')) : (pixels?.width ?? 0);
      const height = source ? Number(source.getAttribute('height')) : (pixels?.height ?? 0);
      if (![width, height].every((n) => Number.isSafeInteger(n) && n >= 1 && n <= 8192))
        throw new Error('Invalid embedded chart dimensions');
      const scale = (pixels?.width ?? width) / width;
      const savedPreset = source?.getAttribute('data-holochart-preset');
      const savedProjection = source?.getAttribute('data-holochart-projection');
      const next = unpack(
        await renderer.render(await readFigure(after.record), {
          format: 'pptx',
          width,
          height,
          preset:
            savedPreset === 'slide-16:9' || savedPreset === 'slide-4:3'
              ? savedPreset
              : wide
                ? 'slide-16:9'
                : 'slide-4:3',
          projection:
            options.projection ??
            (savedProjection === 'large' || savedProjection === 'standard'
              ? savedProjection
              : undefined),
          scale: scale >= 1 && scale <= 4 ? scale : 1,
        }),
      );
      const rendered = xml(next, 'ppt/slides/slide1.xml');
      const alt = first(first(rendered, P, 'pic')!, P, 'cNvPr')?.getAttribute('descr') ?? '';
      const originalAlt = props.getAttribute('descr');
      if (originalAlt && alt) summaries.set(originalAlt, alt);
      summaries.set(`Shared chart: ${before.href}`, `Shared chart: ${after.href}`);
      if (alt) props.setAttribute('descr', alt);
      click.setAttributeNS(R, 'r:id', append(XL, after.href, true));
      const replace = (part: string | undefined, node: Element, extension: string) => {
        let n = updated + 1;
        let name: string;
        do {
          name = `chart-refresh-${n++}.${extension}`;
        } while (files[`ppt/media/${name}`]);
        files[`ppt/media/${name}`] = next[`ppt/media/chart1.${extension}`]!;
        node.setAttributeNS(R, 'r:embed', append(`${R}/image`, `../media/${name}`));
        if (part) originals.add(part);
      };
      replace(pngPart, blip, 'png');
      replace(svgPart, vector ?? addSvgBlip(slide, blip), 'svg');
      previous.add(png).add(hyper);
      if (svg) previous.add(svg);
      updated++;
    }
    if (!previous.size) continue;
    const usedIds = attributesInUse(slide);
    for (const rel of previous)
      if (!usedIds.has(rel.getAttribute('Id') ?? '')) rels.documentElement!.removeChild(rel);
    save(files, slidePart, slide);
    save(files, relPart, rels);
    const notesTarget = Array.from(rels.getElementsByTagNameNS(REL, 'Relationship'))
      .find((node) => node.getAttribute('Type') === `${R}/notesSlide`)
      ?.getAttribute('Target');
    if (!notesTarget) continue;
    const notesPart = related(slidePart, notesTarget);
    if (!notesPart.startsWith('ppt/notesSlides/') || !files[notesPart]) continue;
    const notes = xml(files, notesPart);
    if (refreshNotes(notes, summaries)) save(files, notesPart, notes);
  }
  if (!updated) throw new Error('The deck has no linked Holochart pictures to refresh');
  if (usedReplacements.size !== replacements.size)
    throw new Error('A revision mapping did not match any picture in the deck');
  // Do not discard media still used by a slide, layout or master.
  for (const part of Object.keys(files).filter((name) => name.endsWith('.rels'))) {
    const owner = part.replace(/(^|\/)_rels\/(.*)\.rels$/, '$1$2');
    for (const rel of Array.from(xml(files, part).getElementsByTagNameNS(REL, 'Relationship'))) {
      const target = rel.getAttribute('Target');
      if (target && rel.getAttribute('TargetMode') !== 'External')
        originals.delete(related(owner, target));
    }
  }
  for (const part of originals) delete files[part];
  const types = xml(files, '[Content_Types].xml');
  let typesChanged = false;
  for (const override of Array.from(types.getElementsByTagNameNS(TYPES, 'Override'))) {
    if (originals.has(override.getAttribute('PartName')?.slice(1) ?? '')) {
      types.documentElement!.removeChild(override);
      typesChanged = true;
    }
  }
  for (const [extension, mime] of [
    ['png', 'image/png'],
    ['svg', 'image/svg+xml'],
  ] as const) {
    if (
      Array.from(types.getElementsByTagNameNS(TYPES, 'Default')).some(
        (node) => node.getAttribute('Extension') === extension,
      )
    )
      continue;
    const entry = types.createElementNS(TYPES, 'Default');
    entry.setAttribute('Extension', extension);
    entry.setAttribute('ContentType', mime);
    types.documentElement!.appendChild(entry);
    typesChanged = true;
  }
  if (typesChanged) save(files, '[Content_Types].xml', types);
  return { deck: Buffer.from(zipSync(files)), updated };
}
