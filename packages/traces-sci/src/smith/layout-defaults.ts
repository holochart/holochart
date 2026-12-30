/**
 * Supply-defaults of the Smith charts (CHART-11), following plotly.js
 * `plots/smith/layout_defaults.js`.
 */
import type { FullLayout, FullTrace, LayoutDefaultsContext } from '@mk7s/holochart-core';
import { isArrayLike } from '@mk7s/holochart-core';
import {
  combine,
  supplyAxisLook,
  supplySubplotDomain,
  supplySubplots,
  type Coerce,
} from '../polar/layout-defaults.ts';
import { smithAttributes } from './layout-attributes.ts';
import { AXES } from './subplot.ts';

/** `fullLayout` key of the Smith chart ids, in order. */
const SMITH_SUBPLOTS = '_smithSubplots';

const TICKVALS: readonly number[] = [0.2, 0.5, 1, 2, 5];

/** The Smith chart ids of a defaulted layout. */
export function smithSubplotIds(fullLayout: FullLayout): readonly string[] {
  return (fullLayout[SMITH_SUBPLOTS] as readonly string[] | undefined) ?? [];
}

/** Whether a (defaulted) trace is drawn on a Smith chart. */
export function isSmithTrace(trace: FullTrace): boolean {
  return trace._module?.categories.includes('smith') === true;
}

/** Supply the Smith charts' defaults. */
export function supplySmithLayoutDefaults(
  layoutIn: Readonly<Record<string, unknown>>,
  layoutOut: FullLayout,
  ctx: LayoutDefaultsContext,
): void {
  supplySubplots(
    'smith',
    SMITH_SUBPLOTS,
    smithAttributes,
    isSmithTrace,
    layoutIn,
    layoutOut,
    ctx,
    (_id, index, count, out, coerce) => {
      supplySubplotDomain(index, count, out, coerce, layoutOut);
      const background = combine(coerce('bgcolor') as string, String(layoutOut.paper_bgcolor));
      let values = TICKVALS;
      for (const name of Object.values(AXES)) {
        // Unlike the other subplots' axes, these have no ticks unless asked for.
        const c: Coerce = (path, ...dflt) =>
          coerce(`${name}.${path}`, ...(path === 'ticks' ? [] : dflt));
        if (c('visible')) {
          const own = c('tickvals', values);
          if (isArrayLike(own)) values = Array.from(own, Number);
          for (const affix of ['showtickprefix', 'tickprefix', 'showticksuffix', 'ticksuffix']) {
            c(affix);
          }
          c('labelalias');
          c('side');
          // Coerces `tickvals` again, which keeps what is set.
          supplyAxisLook(
            (path, ...dflt) => (path === 'tickvals' ? own : c(path, ...dflt)),
            layoutOut.font,
            background,
          );
        }
        c('hoverformat');
        // The imaginary axis repeats the real one's values on both sides of 0.
        values = [...values.map((v) => -v).reverse(), 0, ...values];
      }
    },
  );
}
