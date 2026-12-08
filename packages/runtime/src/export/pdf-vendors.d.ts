// The subset used by the lazy PDF writer. In particular, PDFKit 0.21 has browser exports for
// Uint8Array fonts and byte streams that are not covered by the Node-centric declarations.
declare module 'pdfkit' {
  export interface StandardFontData {
    readonly name: string;
  }

  export function registerStdFonts(...fonts: StandardFontData[]): void;

  export default class PDFDocument {
    constructor(options: { size: [number, number]; margin: number; pdfVersion: '1.4' });
    registerFont(name: string, source: Uint8Array): this;
    font(name: string): this;
    end(): void;
  }
}

declare module 'pdfkit/output' {
  import type PDFDocument from 'pdfkit';
  export function toBytes(document: PDFDocument): Promise<Uint8Array>;
}

declare module 'pdfkit/standard-fonts/Helvetica' {
  import type { StandardFontData } from 'pdfkit';
  const Helvetica: StandardFontData;
  export default Helvetica;
}

declare module 'svg-to-pdfkit' {
  import type PDFDocument from 'pdfkit';
  export default function svgToPdf(
    doc: PDFDocument,
    svg: string,
    x: number,
    y: number,
    options: {
      fontCallback: (family: string) => string;
      warningCallback: (warning: string) => void;
    },
  ): void;
}
