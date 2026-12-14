/**
 * Properties of the agent-facing checks (backlogv3 V3-AG5, V3-AG12) on generated figures, valid
 * and invalid: issue fixes, `repairFigure` and `guardUntrusted`. Runs in CI with a fixed seed and
 * nightly with fresh ones (`property-nightly.yml` picks up every file that imports fast-check).
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fixtureRegistry } from '../__fixtures__/modules.ts';
import { supplyDefaults } from '../defaults/supply-defaults.ts';
import type { AnyFigure } from '../defaults/types.ts';
import { guardUntrusted } from '../untrusted/untrusted.ts';
import { ERRORS_URL, ValidationError } from '../validate/issues.ts';
import { applyPatch } from '../validate/patch.ts';
import { repairFigure } from '../validate/repair.ts';
import { validate } from '../validate/validate.ts';
import { isPlainObject } from '../util/objects.ts';
import { figureArbitrary, type GeneratedFigure } from './schema-arbitrary.ts';

/** Copy plain objects and arrays; share the rest (functions, typed arrays, maps). */
function clone<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clone) as T;
  if (!isPlainObject(v)) return v;
  const out: Record<string, unknown> = Object.getPrototypeOf(v) === null ? Object.create(null) : {};
  for (const key of Object.keys(v)) {
    const value = clone(v[key]);
    // Preserve the generator's own data property without invoking the prototype setter.
    if (key === '__proto__') {
      Object.defineProperty(out, key, {
        value,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    } else {
      out[key] = value;
    }
  }
  return out as T;
}

/** Freeze plain objects and arrays, so a mutation throws. */
function deepFreeze<T>(v: T, seen = new Set<unknown>()): T {
  if ((Array.isArray(v) || isPlainObject(v)) && !seen.has(v)) {
    seen.add(v);
    for (const k of Object.keys(v)) deepFreeze((v as Record<string, unknown>)[k], seen);
    Object.freeze(v);
  }
  return v;
}

const registry = fixtureRegistry();
const check = (f: GeneratedFigure) =>
  validate(f.data, f.layout, registry, {
    config: f.config,
    datasets: (f as AnyFigure).datasets,
    suspicious: true,
  });

describe.each(['valid', 'invalid'] as const)('on %s figures', (mode) => {
  const figures = figureArbitrary(registry, { mode });

  // A generated figure can have many independent patches, each checked against a fresh copy.
  it('every issue links to the errors page, and its fix is a JSON Patch that applies', () => {
    fc.assert(
      fc.property(figures, (figure) => {
        for (const issue of check(figure)) {
          expect(issue.url?.startsWith(`${ERRORS_URL}#${issue.code}`)).toBe(true);
          if (!issue.fix) continue;
          expect(issue.fix.patch.length).toBeGreaterThan(0);
          // Each fix applies to the figure it was found in.
          const copy = clone({ data: figure.data, layout: figure.layout, config: figure.config });
          expect(() => applyPatch(copy, issue.fix!.patch)).not.toThrow();
        }
      }),
      { numRuns: 100 },
    );
  }, 60_000);

  it('repairFigure never throws, leaves its input alone, and its patch replays the repair', () => {
    fc.assert(
      fc.property(figures, fc.boolean(), (figure, all) => {
        const original = clone(figure);
        const out = repairFigure(
          deepFreeze(figure) as unknown as Record<string, unknown>,
          registry,
          {
            fixes: all ? 'all' : 'safe',
          },
        );
        expect(applyPatch(original, out.patch)).toEqual(out.figure);
        // A repaired figure still goes through the pipeline's first stage.
        supplyDefaults(out.figure as AnyFigure, registry, { onIssue: () => {} });
      }),
      { numRuns: 100 },
    );
  });

  it('guardUntrusted throws only at a limit and never adds a validation issue', () => {
    fc.assert(
      fc.property(figures, (figure) => {
        let out: GeneratedFigure;
        try {
          out = guardUntrusted(deepFreeze(figure), { base: 'https://app.example.com/' }).figure;
        } catch (error) {
          // The generator nests deeper than the limit now and then: that is the one way out.
          expect(error).toBeInstanceOf(ValidationError);
          expect((error as ValidationError).issue.code).toBe('limit-exceeded');
          return;
        }
        const codes = (f: GeneratedFigure) => check(f).map((i) => `${i.code} ${i.path}`);
        const before = new Set(codes(figure));
        for (const c of codes(out)) expect(before.has(c)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
