/** A small OOXML writer for picture slides. No browser, Node API or render code. */
import { strToU8, zipSync, type Zippable } from 'fflate';

export const PPTX_MIME =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packaging = 'http://schemas.openxmlformats.org/package/2006';
const presentation = 'application/vnd.openxmlformats-officedocument.presentationml.';
const draw = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const ns = `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="${draw}" xmlns:r="${office}"`;
const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const EMU = 914400;
const slideHeight = 7.5 * EMU;

export interface PictureSlide {
  readonly title: string;
  readonly alt: string;
  readonly notes: readonly string[];
  readonly pictureLink?: string;
  readonly width: number;
  readonly height: number;
  readonly png: Uint8Array;
  readonly svg: Uint8Array;
}

function xml(text: string): string {
  // XML 1.0 excludes C0 controls other than tab, LF and CR.
  return (
    text
      // eslint-disable-next-line no-control-regex -- keep only the code points allowed by XML 1.0
      .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  );
}

function rels(...links: [kind: string, target: string][]) {
  return `<Relationships xmlns="${packaging}/relationships">${links
    .map(
      ([kind, target], i) =>
        `<Relationship Id="rId${i + 1}" Type="${office}/${kind}" Target="${xml(target)}"${kind === 'hyperlink' ? ' TargetMode="External"' : ''}/>`,
    )
    .join('')}</Relationships>`;
}

function box(x: number, y: number, w: number, h: number) {
  return `<a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm>`;
}

const rootGroup =
  '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
  '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const shapes = (items = '') => `<p:cSld><p:spTree>${rootGroup}${items}</p:spTree></p:cSld>`;
const colors =
  '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
const inheritColors = '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
const shape = (id: number, name: string, ph: string, position: string, body: string) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr/><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr>${position}</p:spPr>${body}</p:sp>`;

function textBody(text: readonly string[], size: number) {
  return (
    '<p:txBody><a:bodyPr/><a:lstStyle/>' +
    text
      .map((line) => `<a:p><a:r><a:rPr sz="${size}"/><a:t>${xml(line)}</a:t></a:r></a:p>`)
      .join('') +
    '</p:txBody>'
  );
}

function notesText(notes: readonly string[]) {
  return shape(
    3,
    'Speaker notes',
    '<p:ph type="body" idx="1"/>',
    box(0.7 * EMU, 4.7 * EMU, 6.1 * EMU, 4.4 * EMU),
    textBody(
      notes.flatMap((line) => line.split(/\r?\n/)),
      1200,
    ),
  );
}

function picture(slide: PictureSlide, width: number) {
  const top = slide.title ? 0.85 * EMU : 0.25 * EMU;
  const availableHeight = slideHeight - top - 0.25 * EMU;
  const availableWidth = width - 0.5 * EMU;
  const ratio = Math.min(availableWidth / slide.width, availableHeight / slide.height);
  const w = Math.max(1, slide.width * ratio);
  const h = Math.max(1, slide.height * ratio);
  const props = `id="3" name="Chart" descr="${xml(slide.alt)}"`;
  const nonVisual = slide.pictureLink
    ? `<p:cNvPr ${props}><a:hlinkClick r:id="rId5" tooltip="Open published chart"/></p:cNvPr>`
    : `<p:cNvPr ${props}/>`;
  // The ordinary DrawingML image relationship is always a real PNG, even in SVG-aware editors.
  return (
    `<p:pic><p:nvPicPr>${nonVisual}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
    '<p:blipFill><a:blip r:embed="rId2"><a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId3"/></a:ext></a:extLst></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill>' +
    `<p:spPr>${box((width - w) / 2, top + (availableHeight - h) / 2, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
  );
}

function theme(): string {
  const palette = {
    dk1: '17202D',
    lt1: 'FFFFFF',
    dk2: '24364D',
    lt2: 'F4F8FF',
    accent1: '0072B2',
    accent2: 'D55E00',
    accent3: '009E73',
    accent4: 'CC79A7',
    accent5: '56B4E9',
    accent6: 'E69F00',
    hlink: '005A9C',
    folHlink: '674BA0',
  };
  const entries = Object.entries(palette)
    .map(([key, value]) => `<a:${key}><a:srgbClr val="${value}"/></a:${key}>`)
    .join('');
  const font = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const line = `<a:ln w="12700">${fill}</a:ln>`;
  return (
    `<a:theme xmlns:a="${draw}" name="Holochart"><a:themeElements><a:clrScheme name="Holochart">${entries}</a:clrScheme>` +
    `<a:fontScheme name="Holochart"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme>` +
    `<a:fmtScheme name="Holochart"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`
  );
}

export function writePresentation(
  slides: readonly PictureSlide[],
  fourByThree = false,
): Uint8Array {
  if (slides.length === 0) throw new RangeError('A PowerPoint deck needs at least one chart.');
  const width = fourByThree ? 10 * EMU : 12192000;
  const files: Zippable = {};
  const put = (name: string, value: string) => {
    files[name] = strToU8(xmlDeclaration + value);
  };
  const types: [string, string][] = [];
  const part = (name: string, type: string, value: string) => {
    put(name, value);
    types.push([name, presentation + type + '+xml']);
  };
  put('_rels/.rels', rels(['officeDocument', 'ppt/presentation.xml']));
  part(
    'ppt/presentation.xml',
    'presentation.main',
    `<p:presentation ${ns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${width}" cy="${slideHeight}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
  );
  put(
    'ppt/_rels/presentation.xml.rels',
    rels(
      ['slideMaster', 'slideMasters/slideMaster1.xml'],
      ['notesMaster', 'notesMasters/notesMaster1.xml'],
      ...slides.map((_, i): [string, string] => ['slide', `slides/slide${i + 1}.xml`]),
    ),
  );
  put('ppt/theme/theme1.xml', theme());
  types.push(['ppt/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml']);
  part(
    'ppt/slideMasters/slideMaster1.xml',
    'slideMaster',
    `<p:sldMaster ${ns}>${shapes()}${colors}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
  );
  put(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    rels(['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']),
  );
  part(
    'ppt/slideLayouts/slideLayout1.xml',
    'slideLayout',
    `<p:sldLayout ${ns} type="blank" preserve="1">${shapes()}${inheritColors}</p:sldLayout>`,
  );
  put(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    rels(['slideMaster', '../slideMasters/slideMaster1.xml']),
  );
  const slidePreview = shape(
    2,
    'Slide preview',
    '<p:ph type="sldImg"/>',
    box(EMU * 0.7, EMU * 0.9, EMU * 6.1, EMU * 3.43),
    '',
  );
  part(
    'ppt/notesMasters/notesMaster1.xml',
    'notesMaster',
    `<p:notesMaster ${ns}>${shapes(slidePreview + notesText(['']))}${colors}</p:notesMaster>`,
  );
  put('ppt/notesMasters/_rels/notesMaster1.xml.rels', rels(['theme', '../theme/theme1.xml']));
  for (const [i, slide] of slides.entries()) {
    const n = i + 1;
    const title = slide.title
      ? shape(
          2,
          'Slide title',
          '<p:ph type="title"/>',
          box(EMU * 0.27, EMU * 0.13, width - EMU * 0.54, EMU * 0.69),
          textBody([slide.title], 2600),
        )
      : '';
    part(
      `ppt/slides/slide${n}.xml`,
      'slide',
      `<p:sld ${ns}>${shapes(title + picture(slide, width))}${inheritColors}</p:sld>`,
    );
    part(
      `ppt/notesSlides/notesSlide${n}.xml`,
      'notesSlide',
      `<p:notes ${ns}>${shapes(slidePreview + notesText(slide.notes))}${inheritColors}</p:notes>`,
    );
    put(
      `ppt/slides/_rels/slide${n}.xml.rels`,
      rels(
        ['slideLayout', '../slideLayouts/slideLayout1.xml'],
        ['image', `../media/chart${n}.png`],
        ['image', `../media/chart${n}.svg`],
        ['notesSlide', `../notesSlides/notesSlide${n}.xml`],
        ...(slide.pictureLink ? [['hyperlink', slide.pictureLink] as [string, string]] : []),
      ),
    );
    put(
      `ppt/notesSlides/_rels/notesSlide${n}.xml.rels`,
      rels(
        ['notesMaster', '../notesMasters/notesMaster1.xml'],
        ['slide', `../slides/slide${n}.xml`],
      ),
    );
    files[`ppt/media/chart${n}.png`] = [slide.png, { level: 0 }];
    files[`ppt/media/chart${n}.svg`] = slide.svg;
  }
  put(
    '[Content_Types].xml',
    `<Types xmlns="${packaging}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="svg" ContentType="image/svg+xml"/>${types.map(([name, value]) => `<Override PartName="/${name}" ContentType="${value}"/>`).join('')}</Types>`,
  );
  return zipSync(files);
}
