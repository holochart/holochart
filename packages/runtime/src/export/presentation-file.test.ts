// @vitest-environment jsdom
import { strToU8, strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { writePresentation } from './presentation-file.ts';

const slide = {
  title: 'Quarterly revenue & expenses',
  alt: 'Growth < 12% "actuals"',
  notes: ['Growth < 12%.', 'Shared chart: https://mk7s.dev/holochart/v/#sample'],
  width: 640,
  height: 400,
  png: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
  svg: strToU8('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"/>'),
};

describe('PowerPoint picture deck', () => {
  it('associates each native title, SVG, PNG fallback, alt text and notes with its own slide', () => {
    const files = unzipSync(
      writePresentation([slide, { ...slide, title: 'Second', notes: ['Second note'] }]),
    );
    function part(path: string) {
      const doc = new DOMParser().parseFromString(strFromU8(files[path]!), 'application/xml');
      expect(doc.querySelector('parsererror'), path).toBeNull();
      return doc;
    }
    const first = part('ppt/slides/slide1.xml');
    expect(first.getElementsByTagName('a:t')[0]?.textContent).toBe(slide.title);
    expect(first.getElementsByTagName('p:cNvPr')[2]?.getAttribute('descr')).toBe(slide.alt);
    expect(first.getElementsByTagName('a:blip')[0]?.getAttribute('r:embed')).toBe('rId2');
    expect(first.getElementsByTagName('asvg:svgBlip')[0]?.getAttribute('r:embed')).toBe('rId3');
    const rels = Array.from(part('ppt/slides/_rels/slide1.xml.rels').documentElement.children);
    expect(rels.map((rel) => rel.getAttribute('Target'))).toEqual([
      '../slideLayouts/slideLayout1.xml',
      '../media/chart1.png',
      '../media/chart1.svg',
      '../notesSlides/notesSlide1.xml',
    ]);
    expect(files['ppt/media/chart1.png']).toEqual(slide.png);
    expect(strFromU8(files['ppt/media/chart1.svg']!)).toBe(strFromU8(slide.svg));
    expect(part('ppt/notesSlides/notesSlide1.xml').documentElement.textContent).toContain(
      slide.notes[1],
    );
    expect(part('ppt/notesSlides/notesSlide2.xml').documentElement.textContent).toBe('Second note');
    expect(part('ppt/slides/slide2.xml').documentElement.textContent).toBe('Second');
    expect(part('ppt/presentation.xml').getElementsByTagName('p:sldId')).toHaveLength(2);
    expect(strFromU8(files['_rels/.rels']!)).not.toContain('TargetMode="External"');
  });

  it('writes 4:3 geometry and rejects an empty deck', () => {
    const files = unzipSync(writePresentation([slide], true));
    expect(strFromU8(files['ppt/presentation.xml']!)).toContain('cx="9144000" cy="6858000"');
    expect(() => writePresentation([])).toThrow('at least one');
  });

  it('puts the hyperlink on the picture and leaves the media embedded', () => {
    const pictureLink = `https://charts.example/holochart/c/${'a'.repeat(43)}`;
    const files = unzipSync(writePresentation([{ ...slide, pictureLink }, slide]));
    const parser = new DOMParser();
    const page = parser.parseFromString(strFromU8(files['ppt/slides/slide1.xml']!), 'text/xml');
    const pic = page.getElementsByTagName('p:pic')[0]!;
    const link = pic.getElementsByTagName('a:hlinkClick')[0]!;
    const rels = strFromU8(files['ppt/slides/_rels/slide1.xml.rels']!);
    expect(rels).toContain(
      `Id="${link.getAttribute('r:id')}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${pictureLink}" TargetMode="External"`,
    );
    expect(pic.getElementsByTagName('a:blip')[0]?.hasAttribute('r:link')).toBe(false);
    expect(strFromU8(files['ppt/slides/_rels/slide2.xml.rels']!)).not.toContain('TargetMode');
  });
});
