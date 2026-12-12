export * from './markers.ts';
export {
  MARKER_SYMBOLS,
  SYMBOL_COUNT,
  SYMBOL_VARIANTS,
  resolveSymbol,
  symbolName,
  type SymbolDef,
} from './symbols.ts';
export { symbols } from './symbol-registry.ts';
export { customMarkersReady, isCustomSymbol, type CustomSymbolDefinition } from './custom.ts';
export {
  createMarkerMatrix,
  MARKER_MATRIX_VERTEX,
  MarkerMatrix,
  MarkerMatrixCell,
  type MarkerMatrixCellData,
  type MarkerMatrixStyle,
} from './matrix.ts';
