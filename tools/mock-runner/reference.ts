import {
  ensureVendored,
  resolveServed,
  vendorUrl,
  type VendorPackage,
} from '../bench/src/compare/libraries.ts';

export const PLOTLY_REFERENCE = {
  name: 'plotly.js-dist-min',
  version: '4.1.1',
  integrity:
    'sha512-4Jg6n9FKcn5WBuqHESZmueEBYOLjGlsz8ivzMCl03WCX+GAAOgIALvdONwIi54JDMq0tkxbu+vs5Yj7QSPQtgg==',
  file: 'plotly.min.js',
};

export const PLOTLY_STRICT = {
  name: 'plotly.js-strict-dist-min',
  version: PLOTLY_REFERENCE.version,
  integrity:
    'sha512-/M2gRAF8LeqafKIO/bUU+DQk7RlonVbwpPb2G/jZsfqCl/DttBfvF+wQfZ6vT9y9EKy47eDI/zfIWC/uA1L6TQ==',
  file: 'plotly-strict.min.js',
};

export function plotlyScript(bundle: VendorPackage): string {
  ensureVendored(bundle);
  const path = resolveServed(vendorUrl(bundle));
  if (!path) throw new Error('The Plotly reference script could not be resolved.');
  return path;
}
