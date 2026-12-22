/** PDFKit registers the embedded ICC profile by its URL. In a classic script that key has no
 * import.meta.url, but it still needs to be stable for both registration and lookup. */
export function iifeAllPdfPlugin() {
  return {
    name: 'holochart:iife-all-pdf',
    transform(code: string, id: string) {
      if (!/[\\/]pdfkit[\\/]js[\\/]pdfkit\.browser\.mjs$/.test(id)) return;
      const locate = /const getIccProfilePath = \(\) => \{[\s\S]*?\n\};/;
      if (!locate.test(code) || !code.includes('registerFile(getIccProfilePath(),'))
        throw new Error('PDFKit no longer registers its embedded ICC profile by URL');
      return code
        .replace(
          locate,
          'const getIccProfilePath = () => "/holochart/pdfkit/sRGB_IEC61966_2_1.icc";',
        )
        .replace('let iccProfilePath;\n', '');
    },
  };
}
