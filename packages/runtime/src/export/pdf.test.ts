import { describe, expect, it } from 'vitest';
import { renderPdf } from './pdf.ts';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="144" viewBox="0 0 96 144">
  <rect x="2" y="2" width="80" height="100" fill="rgb(30,121,220)"/>
  <text x="12" y="25" font-family="hc-export-font-0,sans-serif">Vector export</text>
</svg>`;

function pdfText(url: string): string {
  return atob(url.replace(/^data:application\/pdf;base64,/, ''));
}

describe('SVG to PDF', () => {
  it('produces a single sized page without rasterizing vector marks', async () => {
    const url = await renderPdf({ markup: svg, fonts: [] }, 96, 144, false);
    expect(url).toMatch(/^data:application\/pdf;base64,/);
    const pdf = pdfText(url);
    expect(pdf).toMatch(/^%PDF-1\.4/);
    expect(pdf).toContain('/MediaBox [0 0 72 108]');
    expect(pdf).toMatch(/\/Type \/Pages\s+\/Count 1\b/);
    expect(pdf).not.toContain('/Subtype /Image');
    expect(pdf).toContain('/BaseFont /Helvetica');
  });

  it('returns bare data and falls back without passing remote paths or invalid bytes to PDFKit', async () => {
    const data = await renderPdf(
      {
        markup: svg,
        fonts: [
          { name: 'hc-export-font-0', source: 'https://example.test/unavailable.otf' },
          { name: 'hc-export-font-1', source: 'data:font/otf;base64,AAAA' },
        ],
      },
      96,
      144,
      true,
    );
    expect(data).not.toMatch(/^data:/);
    const pdf = pdfText(data);
    expect(pdf).toContain('/BaseFont /Helvetica');
    expect(pdf).not.toContain('/FontFile');
  });
});
