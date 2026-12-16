// @vitest-environment jsdom
import type { ComponentPointerEvent } from '@mk7s/holochart-runtime';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EditControls, type EditablePosition, type EditableText } from './edit-controls.ts';

const box = { left: 50, top: 40, width: 60, height: 30 };
let host: HTMLDivElement;
let controls: EditControls;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  controls = new EditControls(host);
  Object.defineProperties(host.firstElementChild, {
    clientWidth: { value: 180 },
    clientHeight: { value: 160 },
  });
});

afterEach(() => {
  controls.dispose();
  host.remove();
});

function press(key: string, shiftKey = false): void {
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }),
  );
}

function pointer(type: ComponentPointerEvent['type'], x: number, y: number): boolean {
  return controls.handlePointer({
    type,
    x,
    y,
    button: 0,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    native: undefined,
    cursor: undefined,
  });
}

it('applies queued keyboard nudges against the updated target', async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const first = vi.fn(() => pending);
  const second = vi.fn();
  const position: EditablePosition = { key: 'bar', name: 'Move bar', box, move: first };
  controls.update([position]);
  host.querySelector('button')!.focus();
  press('ArrowRight');
  press('ArrowUp', true);
  await vi.waitFor(() => expect(first).toHaveBeenCalledWith(1, 0));
  expect(second).not.toHaveBeenCalled();
  controls.update([{ ...position, box: { ...box, left: 51 }, move: second }]);
  release();
  await vi.waitFor(() => expect(second).toHaveBeenCalledWith(0, -10));
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
});

it('cancels a drag on leave and commits the next drag within the figure', async () => {
  const move = vi.fn();
  controls.update([{ key: 'bar', name: 'Move bar', box, drag: true, move }]);
  expect(pointer('down', 70, 55)).toBe(true);
  pointer('move', 100, 80);
  expect(host.querySelector('.hc-move-preview')).not.toBeNull();
  pointer('leave', 100, 80);
  expect(host.querySelector('.hc-move-preview')).toBeNull();
  expect(move).not.toHaveBeenCalled();

  pointer('down', 70, 55);
  pointer('move', 200, 100);
  pointer('up', 200, 100);
  await vi.waitFor(() => expect(move).toHaveBeenCalledWith(70, 45));
  expect(host.querySelector('.hc-move-preview')).toBeNull();
});

it('drops a stale text draft when the figure updates the value during editing', () => {
  const commit = vi.fn();
  const field: EditableText = {
    key: 'title',
    name: 'Edit title',
    value: 'Published',
    label: {
      text: 'Published',
      x: 10,
      y: 20,
      anchorX: 'left',
      anchorY: 'top',
      angle: 0,
      font: { family: 'sans-serif', size: 12 },
      color: [0, 0, 0, 1],
    },
    commit,
  };
  controls.update([field]);
  host.querySelector('button')!.click();
  host.querySelector('textarea')!.value = 'Stale draft';
  controls.update([{ ...field, value: 'Remote update' }]);
  expect(host.querySelector('textarea')).toBeNull();
  expect(commit).not.toHaveBeenCalled();

  host.querySelector('button')!.click();
  const input = host.querySelector('textarea')!;
  expect(input.value).toBe('Remote update');
  input.value = 'Saved';
  press('Enter');
  expect(commit).toHaveBeenCalledExactlyOnceWith('Saved');
});
