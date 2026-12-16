import type { Template, LocaleModule } from '@mk7s/holochart-core';
import type { TraceModule } from './trace.ts';
import type { ComponentModule } from './components.ts';

/** A named template (`layout.template: 'name'`), registrable with `register`. @experimental */
export interface TemplateModule {
  readonly kind: 'template';
  readonly name: string;
  readonly template: Template;
  /** Apply this template when `layout.template` is unset. */
  readonly default?: boolean;
}

/**
 * Anything `register(...)` accepts. Locale modules (plan E17.6) are plotly.js's shape, so Plotly
 * locale files register as they are.
 * @experimental
 */
export type Registrable = TraceModule | ComponentModule | TemplateModule | LocaleModule;
