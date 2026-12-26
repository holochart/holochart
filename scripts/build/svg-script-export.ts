import { SCRIPT_ASSET_BASE } from './script-asset-base.ts';

const SVG_FROM_IMAGE = /[\\/]runtime[\\/]src[\\/]export[\\/]image\.ts$/;

/** Classic scripts fetch the serializers beside the main script, only for vector export. */
export function svgScriptExportPlugin() {
  let found = false;
  return {
    name: 'holochart:script-svg-export',
    transform(code: string, id: string) {
      if (!SVG_FROM_IMAGE.test(id)) return;
      for (const name of ['svg', 'pdf', 'pptx']) {
        const boundary = new RegExp(`import\\(['"]\\./${name}\\.ts['"]\\)`, 'g');
        if (!boundary.test(code))
          throw new Error(`${name.toUpperCase()} export dynamic import changed`);
        code = code.replace(boundary, `import(scriptAssetURL('./holochart-${name}-export.js'))`);
      }
      found = true;
      return `import { scriptAssetURL } from '${SCRIPT_ASSET_BASE}';\n` + code;
    },
    buildEnd() {
      if (!found) throw new Error('The script SVG export boundary was not found');
    },
  };
}

/** Use the same renderer utilities and font registry as the main script. */
export function svgScriptRendererPlugin() {
  const id = '\0holochart:script-svg-renderer';
  return {
    name: 'holochart:script-svg-renderer',
    resolveId(source: string) {
      if (source === '@mk7s/holochart-render' || source === '@mk7s/holochart-render/line-geometry')
        return id;
    },
    load(source: string) {
      if (source === id) {
        return `export const { END_BEVEL, END_MITER, END_ROUND, END_SQUARE, LineStep, MARKER_SYMBOLS, OWN_EPS,
          arcCount, buildColorscaleLUT, colorAt, computeArcShape, computeSegmentFrame, dashDistance, dashPeriod,
          embeddedFonts, getDefaultFontURL, lineCursor, patternsReady, quadReach, rectCount, rectScreenGeometry,
          sampleColorscale, scalarAt, withPatterns, writeLinePoint, writeLineSentinel } = globalThis.Holochart.render;`;
      }
    },
  };
}
