/** Package-local name of the shared trace readiness adapter. */
import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';

export type { LazyTraceRenderer } from '@mk7s/holochart-runtime/view';

// A local binding, not a re-export: rolldown's classic finance script (where the runtime is the
// main script's global) leaves a re-exported external name unbound.
export const lazyTraceRenderer = createLazyTraceRenderer;
