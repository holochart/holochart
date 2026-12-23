/**
 * A managed page uses at most seven WebGL contexts. One slot is reserved for shared chart
 * rendering; text uses CPU bytes and exports reuse the chart renderer. Unrelated WebGL clients
 * must participate explicitly; this cannot detect their contexts or change browser limits.
 */
import type { RendererFactory, RendererParameters } from './renderer-driver.ts';

/** Maximum number of managed WebGL contexts per page. @experimental */
export const MAX_WEBGL_CONTEXTS = 7;

/** The owner of a managed context. @experimental */
export type ContextOwner = 'chart' | 'shared' | 'map';

const counts: Record<ContextOwner, number> = { chart: 0, shared: 0, map: 0 };
let total = 0;

/** Live managed native chart renderers with a dedicated context. */
export function dedicatedContextCount(): number {
  return counts.chart;
}

/** Allocation rejected by the managed context limit, without implying WebGL is unavailable. @experimental */
export class ContextBudgetError extends Error {
  constructor(owner: ContextOwner) {
    super(`${MAX_WEBGL_CONTEXTS}-context budget is exhausted (${owner}). Dispose a chart or map.`);
    this.name = 'ContextBudgetError';
  }
}

/** Managed allocation counts, including reservations made before constructors run. @experimental */
export function contextBudget(): Readonly<Record<ContextOwner, number>> & {
  readonly total: number;
  readonly limit: number;
} {
  return {
    ...counts,
    total,
    limit: MAX_WEBGL_CONTEXTS,
  };
}

/** Whether no managed context can be created at all, not even a shared one. @internal */
export function contextsSpent(): boolean {
  return total >= MAX_WEBGL_CONTEXTS;
}

/** Whether a dedicated chart or map can be created while keeping room for shared charts. @internal */
export function hasDedicatedContextSlot(): boolean {
  return total < MAX_WEBGL_CONTEXTS - (counts.shared ? 0 : 1);
}

/**
 * Reserve before creating a WebGL renderer or map. Release after disposing it, and also if its
 * constructor fails. The returned release is idempotent. Maps rendering Holochart in their own
 * context reserve only `map`; an overlay reserves its chart context separately.
 * @experimental
 */
export function reserveWebGLContext(owner: ContextOwner): () => void {
  if (!Object.hasOwn(counts, owner))
    throw new Error(`Unknown WebGL context owner: ${String(owner)}`);
  if (contextsSpent() || (owner !== 'shared' && !hasDedicatedContextSlot()))
    throw new ContextBudgetError(owner);
  counts[owner]++;
  total++;
  let active = true;
  return () => {
    if (active) {
      active = false;
      counts[owner]--;
      total--;
    }
  };
}

/** Reserve before allocation, release constructor failures and exclude non-WebGL test drivers. @internal */
export function createBudgetedRenderer(
  factory: RendererFactory,
  parameters: RendererParameters,
  owner: 'chart' | 'shared',
) {
  const release = reserveWebGLContext(owner);
  try {
    const renderer = factory(parameters);
    if (!(renderer as { isWebGLRenderer?: boolean }).isWebGLRenderer) release();
    return { renderer, release };
  } catch (error) {
    release();
    throw error;
  }
}
