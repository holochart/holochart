import type { TraceAppend } from '@mk7s/holochart-runtime';
import type { WindowChange } from './line-stream.ts';

/** The window change of an append, in the terms the streaming buffers and views use. */
export function windowChange(append: TraceAppend): WindowChange {
  return append.at === 'end'
    ? { frontRemoved: append.trimmed, frontAdded: 0, endRemoved: 0, endAdded: append.count }
    : { frontRemoved: 0, frontAdded: append.count, endRemoved: append.trimmed, endAdded: 0 };
}
