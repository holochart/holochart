import { registry } from '../../packages/holochart/src/index.ts';
import { guardUntrusted } from '../../packages/core/src/untrusted/untrusted.ts';
import { validate } from '../../packages/core/src/validate/validate.ts';
import { isPlainObject } from '../../packages/core/src/util/objects.ts';
import { isTypedArraySpec } from '../../packages/core/src/serialize/typed-array.ts';
import {
  decodeSharePayload,
  shareFigure,
  type SharePayload,
} from '../../packages/core/src/serialize/share.ts';
import type { EncodedFigure } from '../../packages/core/src/serialize/serialize.ts';

const HOSTED_LIMITS = {
  maxTraces: 96,
  maxArrayLength: 300_000,
  maxTotalValues: 1_250_000,
  maxDepth: 32,
};
const ASSET = /^(?:data:image\/(?:png|jpe?g|webp|gif);base64,)[a-z0-9+/=]+$/i;
const FORBIDDEN = /(?:^|[.[])(?:__proto__|prototype|constructor)(?=$|[.\]])/;

/** Bounds on typed-array row structures and portable asset types, before decoding or rendering. */
function checkPortable(value: unknown, field = ''): void {
  if (Array.isArray(value)) {
    for (const item of value) checkPortable(item, field);
  } else if (isPlainObject(value)) {
    if (isTypedArraySpec(value)) {
      const shape =
        typeof value.shape === 'string'
          ? value.shape.split(',').map(Number)
          : typeof value.shape === 'number'
            ? [value.shape]
            : value.shape;
      if (
        shape &&
        (shape.length < 1 ||
          shape.length > 3 ||
          shape.some(
            (n) => !Number.isSafeInteger(n) || n < 0 || n > HOSTED_LIMITS.maxArrayLength,
          ) ||
          shape.slice(0, -1).reduce((a, b) => a * b, 1) > HOSTED_LIMITS.maxArrayLength)
      )
        throw new Error('Invalid or oversized typed-array shape.');
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      if (FORBIDDEN.test(key)) throw new Error('Unsupported figure property.');
      checkPortable(child, key);
    }
  } else if (
    typeof value === 'string' &&
    value &&
    ['source', 'image', 'matcap'].includes(field) &&
    !ASSET.test(value)
  ) {
    throw new Error('Published chart images must be embedded raster data.');
  }
}

/** Validate before accepting a published snapshot. This policy never enables outbound access. */
export function validatePublication(input: unknown): SharePayload {
  const payload = decodeSharePayload(input);
  if (!payload.figure) throw new Error('Publishing requires a chart.');
  return { ...payload, figure: validateRenderFigure(payload.figure, payload.theme?.template) };
}

/** Validate direct renders exactly as publications, without retaining the submitted config. */
export function validateRenderFigure(input: unknown, template?: unknown): EncodedFigure {
  if (!isPlainObject(input) || !Array.isArray(input['data']))
    throw new Error('Expected a figure with a data array.');
  const encoded = {
    ...input,
    ...(template !== undefined && {
      layout: {
        ...(isPlainObject(input['layout']) ? input['layout'] : {}),
        template,
      },
    }),
    // Preserve chart presentation, not input-supplied execution or network options.
    config: { untrusted: true, allowedOrigins: [] },
  };
  const guarded = guardUntrusted(encoded, { allowedOrigins: [], limits: HOSTED_LIMITS });
  if (guarded.issues.length) throw new Error('The chart contains links or blocked resources.');
  checkPortable(encoded);
  const figure = encoded as EncodedFigure;
  const { data, layout, config, datasets } = shareFigure({ v: 1, holochart: 'render', figure })!;
  const problem = validate(data, layout, registry.core, {
    config,
    ...(datasets && { datasets }),
  }).find((issue) => issue.severity === 'error');
  if (problem)
    throw new Error(`The chart is not valid at ${problem.path || 'the figure'} (${problem.code}).`);
  return figure;
}

export function hasRenderTheme(name: string) {
  return registry.core.getTemplate(name) !== undefined;
}
