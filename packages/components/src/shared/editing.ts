import type { FullConfig } from '@mk7s/holochart-core';
import type { ComponentDrawContext, ComponentPointerEvent } from '@mk7s/holochart-runtime';
import { findChart } from './host.ts';
import { PendingViewPrimitive } from './lazy-view.ts';
import type { EditControls, EditableField } from './edit-controls.ts';

type EditModule = typeof import('./edit-controls.ts');
type Fields = readonly EditableField[] | ((module: EditModule) => readonly EditableField[]);

/** A fine-grained flag overrides `editable` even when explicitly set to false. */
export function editEnabled(ctx: ComponentDrawContext, key: keyof FullConfig['edits']): boolean {
  const config = ctx.fullConfig;
  if (ctx.exporting || config?.staticPlot) return false;
  if (config?.edits?.[key]) return true;
  if (config?.editable !== true) return false;
  const input = findChart(ctx)?.config as { edits?: Partial<FullConfig['edits']> } | undefined;
  return input?.edits?.[key] !== false;
}

/** Focus ring around a point-sized handle, in container pixels. */
export function editHandleBox(x: number, y: number) {
  return { left: x - 6, top: y - 6, width: 12, height: 12 };
}

/** Mount the optional DOM controls only on charts with editing targets. */
export function updateEditControls(
  editor: LazyEditControls | undefined,
  ctx: ComponentDrawContext,
  fields: Fields,
): LazyEditControls | undefined {
  const chart = findChart(ctx);
  if (!chart || (typeof fields !== 'function' && !fields.length)) {
    editor?.dispose();
    return undefined;
  }
  editor ??= new LazyEditControls(chart.element);
  editor.update(ctx, fields);
  return editor;
}

class LazyEditControls {
  readonly #container: HTMLElement;
  #editor: EditControls | undefined;
  #loading = false;
  #fields: Fields = [];
  #disposed = false;
  /** The editing code, once loaded. */
  module: EditModule | undefined;

  constructor(container: HTMLElement) {
    this.#container = container;
  }

  /** Fetch the controls. After a failed download, the next draw tries again. */
  #load(ctx: ComponentDrawContext): void {
    this.#loading = true;
    const pending = new PendingViewPrimitive(
      import('./edit-controls.ts')
        .then((module) => {
          if (this.#disposed) return;
          this.module = module;
          this.#editor = new module.EditControls(this.#container);
          this.update(ctx, this.#fields);
        })
        .catch((error: unknown) => {
          console.warn('holochart: loading the edit controls failed', error);
        })
        .then(() => {
          this.#loading = false;
          ctx.remove(pending);
        }),
    );
    ctx.add(pending);
  }

  update(ctx: ComponentDrawContext, fields: Fields): void {
    this.#fields = fields;
    if (this.#editor && this.module)
      this.#editor.update(typeof fields === 'function' ? fields(this.module) : fields);
    else if (!this.#loading) this.#load(ctx);
  }

  contains(x: number, y: number): boolean {
    return this.#editor?.keyAt(x, y) !== undefined;
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    return this.#editor?.handlePointer(event) ?? false;
  }

  dispose(): void {
    this.#disposed = true;
    this.#editor?.dispose();
  }
}
