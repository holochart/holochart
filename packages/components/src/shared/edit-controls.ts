import type { ComponentPointerEvent } from '@mk7s/holochart-runtime';
import { labelBounds, type LabelItem } from '../axes/geometry.ts';
import { ensureStyle, shieldEvents } from './dom.ts';
import { measureStyled, oracleMeasure } from './text.ts';

export { annotationEditFields, moveAnnotation } from '../annotations/edit.ts';
export { axisEditFields } from '../axes/edit.ts';
export { colorbarEditFields } from '../colorbar/edit.ts';
export { legendEditFields } from '../legend/edit.ts';
export { titleEditFields } from '../title/edit.ts';

export interface EditableText {
  key: string;
  name: string;
  value: string;
  label: LabelItem;
  commit(value: string): void;
}

interface EditBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface EditablePosition {
  key: string;
  name: string;
  box: EditBox;
  /** The component delegates its pointer drag here. Keyboard movement is always available. */
  drag?: boolean;
  move(dx: number, dy: number): void | Promise<unknown>;
}

export type EditableField = EditableText | EditablePosition;

interface EditTarget {
  field: EditableField;
  button: HTMLButtonElement;
  bounds: EditBox;
}

const CSS =
  '.hc-text-editor{position:absolute;inset:0;z-index:4;pointer-events:none}' +
  '.hc-text-editor *{position:absolute;box-sizing:border-box}' +
  '.hc-text-edit{padding:0;border:0;background:none}' +
  '.hc-text-edit:focus-visible{outline:2px solid Highlight;outline-offset:1px}' +
  '.hc-text-edit-input{min-height:26px;' +
  'padding:2px 5px;border:1px solid currentColor;background:Canvas;color:CanvasText;' +
  'font:inherit;pointer-events:auto;resize:vertical}' +
  '.hc-move-preview{border:2px dashed Highlight}';

/** The keys that move a target, as `aria-keyshortcuts`: left, right, up, down. */
const ARROWS = 'ArrowLeft ArrowRight ArrowUp ArrowDown';

/** Editing controls for components drawn on the canvas. */
export class EditControls {
  readonly #root: HTMLDivElement;
  readonly #targets = new Map<string, EditTarget>();
  #active: { target: EditTarget; input: HTMLTextAreaElement } | undefined;
  #drag: { key: string; x: number; y: number; preview?: HTMLElement } | undefined;
  #movement = Promise.resolve();

  constructor(container: HTMLElement) {
    const root = container.ownerDocument.createElement('div');
    root.className = 'hc-text-editor';
    shieldEvents(root);
    container.append(root);
    ensureStyle(root, 'holochart-text-editor-style', CSS);
    this.#root = root;
  }

  update(fields: readonly EditableField[]): void {
    const gone = new Set(this.#targets.keys());
    for (const field of fields) {
      gone.delete(field.key);
      const bounds = 'label' in field ? textBounds(field.label) : field.box;
      let target = this.#targets.get(field.key);
      if (!target) {
        const button = this.#root.ownerDocument.createElement('button');
        button.className = 'hc-text-edit';
        button.type = 'button';
        button.addEventListener('click', () => this.#open(field.key));
        button.addEventListener('keydown', (event) => this.#nudge(event, field.key));
        this.#root.append(button);
        target = { field, button, bounds };
        this.#targets.set(field.key, target);
      }
      if (this.#active?.target === target && textOf(field) !== textOf(target.field))
        this.#close(false);
      target.field = field;
      target.bounds = bounds;
      target.button.setAttribute('aria-label', field.name);
      if ('move' in field) target.button.setAttribute('aria-keyshortcuts', ARROWS);
      place(target.button, bounds);
    }
    for (const key of gone) {
      const target = this.#targets.get(key)!;
      if (this.#active?.target === target) this.#close(false);
      if (this.#drag?.key === key) this.#cancelDrag();
      target.button.remove();
      this.#targets.delete(key);
    }
    this.#positionInput();
  }

  keyAt(x: number, y: number, kind: 'text' | 'drag' = 'text'): string | undefined {
    for (const [key, { field, bounds }] of this.#targets) {
      const eligible = kind === 'text' ? 'label' in field : 'drag' in field && field.drag;
      if (eligible && inside(bounds, x, y)) return key;
    }
    return undefined;
  }

  dispose(): void {
    this.#cancelDrag();
    this.#close(false);
    this.#root.remove();
    this.#targets.clear();
  }

  #open(key: string): void {
    const target = this.#targets.get(key);
    if (!target || !('label' in target.field) || this.#active?.target === target) return;
    this.#close(true);
    const input = this.#root.ownerDocument.createElement('textarea');
    input.className = 'hc-text-edit-input';
    input.rows = Math.min(5, target.field.value.split('\n').length);
    input.value = target.field.value;
    input.setAttribute('aria-label', target.field.name);
    input.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.isComposing || (event.key === 'Enter' && event.shiftKey)) return;
      if (event.key !== 'Enter' && event.key !== 'Escape') return;
      event.preventDefault();
      this.#close(event.key === 'Enter');
      target.button.focus({ preventScroll: true });
    });
    input.addEventListener('blur', () => {
      if (this.#active?.input === input) this.#close(true);
    });
    this.#active = { target, input };
    this.#root.append(input);
    this.#positionInput();
    input.focus({ preventScroll: true });
    input.select();
  }

  #positionInput(): void {
    const active = this.#active;
    if (!active) return;
    const viewWidth = this.#root.clientWidth;
    const { left, top, width } = active.target.bounds;
    const inputWidth = Math.min(viewWidth, Math.max(120, width));
    place(active.input, {
      left: clamp(left, 0, viewWidth - inputWidth),
      top: Math.max(0, top),
      width: inputWidth,
    });
  }

  #close(commit: boolean): void {
    const active = this.#active;
    if (!active) return;
    this.#active = undefined;
    const { field } = active.target;
    const { value } = active.input;
    active.input.remove();
    if (commit && 'commit' in field && value !== field.value) field.commit(value);
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    const drag = this.#drag;
    if (!drag) {
      const open = event.type === 'dblclick';
      if (!open && event.type !== 'down' && event.type !== 'move') return false;
      const key = this.keyAt(event.x, event.y, open ? 'text' : 'drag');
      if (key === undefined) return false;
      if (open) {
        this.#open(key);
        return true;
      }
      event.cursor = 'move';
      if (event.type === 'down' && event.button === 0) {
        this.#drag = { key, x: event.x, y: event.y };
        return true;
      }
      return false;
    }
    const target = this.#targets.get(drag.key);
    if (!target || event.type === 'leave') {
      this.#cancelDrag();
      return false;
    }
    const dx = event.x - drag.x;
    const dy = event.y - drag.y;
    const { bounds } = target;
    const boundedX = clamp(
      dx,
      -bounds.left,
      Math.max(0, this.#root.clientWidth - bounds.width) - bounds.left,
    );
    const boundedY = clamp(
      dy,
      -bounds.top,
      Math.max(0, this.#root.clientHeight - bounds.height) - bounds.top,
    );
    if (event.type === 'move') {
      event.cursor = 'move';
      if (!drag.preview && Math.hypot(dx, dy) >= 3) {
        const outline = this.#root.ownerDocument.createElement('div');
        outline.className = 'hc-move-preview';
        this.#root.append(outline);
        drag.preview = outline;
      }
      if (drag.preview)
        place(drag.preview, {
          ...bounds,
          left: bounds.left + boundedX,
          top: bounds.top + boundedY,
        });
    } else if (event.type === 'up') {
      this.#cancelDrag();
      if (Math.hypot(dx, dy) >= 3 && (boundedX || boundedY))
        this.#move(drag.key, boundedX, boundedY);
    }
    return true;
  }

  #cancelDrag(): void {
    this.#drag?.preview?.remove();
    this.#drag = undefined;
  }

  #nudge(event: KeyboardEvent, key: string): void {
    const field = this.#targets.get(key)?.field;
    if (!field || !('move' in field)) return;
    const step = event.shiftKey ? 10 : 1;
    const arrow = ARROWS.split(' ').indexOf(event.key);
    if (arrow < 0) return;
    event.preventDefault();
    event.stopPropagation();
    const d = arrow % 2 ? step : -step;
    this.#move(key, arrow < 2 ? d : 0, arrow < 2 ? 0 : d);
  }

  #move(key: string, dx: number, dy: number): void {
    this.#movement = this.#movement
      .then(async () => {
        const field = this.#targets.get(key)?.field;
        if (field && 'move' in field) await field.move(dx, dy);
      })
      .catch(() => undefined);
  }
}

function textOf(field: EditableField): string | undefined {
  return 'label' in field ? field.value : undefined;
}

function textBounds(label: LabelItem): EditBox {
  const { width, height } = measureStyled(label, oracleMeasure);
  const b = labelBounds(width, height, label.anchorX, label.anchorY, label.angle);
  return {
    left: label.x + b.minX - 2,
    top: label.y + b.minY - 2,
    width: b.maxX - b.minX + 4,
    height: b.maxY - b.minY + 4,
  };
}

function place(element: HTMLElement, box: Partial<EditBox>): void {
  for (const [side, px] of Object.entries(box)) element.style.setProperty(side, `${px}px`);
}

function inside({ left, top, width, height }: EditBox, x: number, y: number): boolean {
  return x >= left && x <= left + width && y >= top && y <= top + height;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}
