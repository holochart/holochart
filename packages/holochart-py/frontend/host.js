/**
 * A minimal anywidget-style model for hosts without a widget manager (the Streamlit and Dash
 * components): the view in widget.js reads and writes it exactly as it does a Jupyter model.
 *
 * `onSave(changed, model)` runs after the view calls `save_changes()`, with the names it set since
 * the last save; `onSend(message)` receives `model.send()` events.
 */
export function createModel(initial, { onSave, onSend } = {}) {
  const state = { ...initial };
  const listeners = new Map();
  let changed = new Set();
  const emit = (event, ...args) => {
    for (const listener of [...(listeners.get(event) ?? [])]) listener(...args);
  };
  return {
    get(key) {
      return state[key];
    },
    /** From the view: record the value; the host hears about it on save_changes(). */
    set(key, value) {
      state[key] = value;
      changed.add(key);
    },
    save_changes() {
      const keys = changed;
      changed = new Set();
      if (keys.size > 0) onSave?.(keys, this);
    },
    send(message) {
      onSend?.(message, this);
    },
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(listener);
    },
    off(event, listener) {
      if (listener) listeners.get(event)?.delete(listener);
      else listeners.delete(event);
    },
    /** From the host: change a value and notify the view, like a trait synced from Python. */
    update(values) {
      for (const [key, value] of Object.entries(values)) {
        if (state[key] === value) continue;
        state[key] = value;
        emit(`change:${key}`);
      }
    },
    /** From the host: a custom message (restyle, relayout, extend, prepend). */
    message(content, buffers = []) {
      emit('msg:custom', content, buffers);
    },
  };
}

/** Selected indices by trace (Int32Arrays from the view) as plain arrays, for JSON hosts. */
export function indicesJSON(indices) {
  const out = {};
  for (const [curve, list] of Object.entries(indices ?? {})) out[curve] = Array.from(list);
  return out;
}
