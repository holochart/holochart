import type { Viewport } from '@mk7s/holochart-render';

const listeners = new WeakMap<Viewport, Set<() => void>>();

/** Observe a new MapLibre camera before Holochart draws the corresponding overlay. */
export function onMapFrame(viewport: Viewport, listener: () => void): () => void {
  let list = listeners.get(viewport);
  if (!list) listeners.set(viewport, (list = new Set()));
  list.add(listener);
  return () => list.delete(listener);
}

export function notifyMapFrame(viewport: Viewport): void {
  for (const listener of listeners.get(viewport) ?? []) listener();
}
