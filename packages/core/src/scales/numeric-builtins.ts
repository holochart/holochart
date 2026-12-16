import { numericScaleTicks } from './numeric-ticks.ts';
import type { NumericScaleModule } from './registry.ts';
export const numericBuiltins: readonly Readonly<NumericScaleModule>[] =
  /* @__PURE__ */ Object.freeze(
    (
      [
        // Numeric additions use the same registration boundary as plugins; legacy mappings stay native.
        {
          type: 'symlog',
          forward: (value) => Math.sign(value) * Math.log1p(Math.abs(value)),
          inverse: (linear) => Math.sign(linear) * Math.expm1(Math.abs(linear)),
          ticks: numericScaleTicks,
        },
        {
          type: 'sqrt',
          forward: (value) => Math.sign(value) * Math.sqrt(Math.abs(value)),
          inverse: (linear) => Math.sign(linear) * linear * linear,
          ticks: numericScaleTicks,
        },
        {
          type: 'logit',
          forward: (value) => (value > 0 && value < 1 ? Math.log(value) - Math.log1p(-value) : NaN),
          inverse: (linear) => {
            const value =
              linear >= 0 ? 1 / (1 + Math.exp(-linear)) : Math.exp(linear) / (1 + Math.exp(linear));
            // Keep pointer/export ranges representable in the open probability domain.
            return Math.max(Number.MIN_VALUE, Math.min(1 - Number.EPSILON / 2, value));
          },
          ticks: numericScaleTicks,
        },
      ] satisfies NumericScaleModule[]
    ).map((definition) => Object.freeze(definition)),
  );
