/**
 * Supply-defaults of the ternary subplots (CHART-3), following plotly.js
 * `plots/ternary/layout_defaults.js`.
 */
import {
  scaledFontSize,
  setIn,
  type FullLayout,
  type FullTrace,
  type LayoutDefaultsContext,
} from '@mk7s/holochart-core';
import {
  combine,
  supplyAxisLook,
  supplyFont,
  supplySubplotDomain,
  supplySubplots,
  type Coerce,
} from '../polar/layout-defaults.ts';
import { ternaryAttributes } from './layout-attributes.ts';
import { COMPONENTS } from './subplot.ts';

/** `fullLayout` key of the ternary subplot ids, in order. */
const TERNARY_SUBPLOTS = '_ternarySubplots';

/** The ternary subplot ids of a defaulted layout. */
export function ternarySubplotIds(fullLayout: FullLayout): readonly string[] {
  return (fullLayout[TERNARY_SUBPLOTS] as readonly string[] | undefined) ?? [];
}

/** Whether a (defaulted) trace is drawn on a ternary subplot. */
export function isTernaryTrace(trace: FullTrace): boolean {
  return trace._module?.categories.includes('ternary') === true;
}

/** Supply the ternary subplots' defaults. */
export function supplyTernaryLayoutDefaults(
  layoutIn: Readonly<Record<string, unknown>>,
  layoutOut: FullLayout,
  ctx: LayoutDefaultsContext,
): void {
  supplySubplots(
    'ternary',
    TERNARY_SUBPLOTS,
    ternaryAttributes,
    isTernaryTrace,
    layoutIn,
    layoutOut,
    ctx,
    (_id, index, count, out, coerce) => {
      supplySubplotDomain(index, count, out, coerce, layoutOut);
      const background = combine(coerce('bgcolor') as string, String(layoutOut.paper_bgcolor));
      const { font } = layoutOut;
      let min = 0;
      for (const k of COMPONENTS) {
        const c: Coerce = (path, ...dflt) => coerce(`${k}axis.${path}`, ...dflt);
        c('uirevision', out['uirevision']);
        c('title.text', `Component ${k.toUpperCase()}`);
        min += c('min') as number;
        for (const affix of ['showtickprefix', 'tickprefix', 'showticksuffix', 'ticksuffix']) {
          c(affix);
        }
        c('labelalias');
        const color = supplyAxisLook(c, font, background);
        supplyFont(c, 'title.font', font, color, scaledFontSize(font.size, 1.2));
        c('hoverformat');
      }
      // Minimums that leave nothing to show are all dropped.
      if (min >= (coerce('sum') as number)) {
        for (const k of COMPONENTS) setIn(out, `${k}axis.min`, 0);
      }
    },
  );
}
