import type { CalcCancel, CalcResponse } from './types.ts';

/** Version of the general sliced-calc protocol. @experimental */
export const CALC_PROTOCOL = 1;

/** Serializable input and the registered task to run. @experimental */
export interface CalcTaskRequest {
  readonly type: 'calc';
  readonly id: number;
  readonly task: string;
  readonly input: unknown;
  readonly slice?: number;
  readonly progress?: boolean;
}

/** Messages accepted by the sliced-calc handler. @experimental */
export type CalcTaskMessage = CalcTaskRequest | CalcCancel;

/** Serializable results and progress of a sliced calc. @experimental */
export type CalcTaskResponse =
  | Exclude<CalcResponse, { type: 'progress' | 'done' }>
  | { readonly type: 'progress'; readonly id: number; readonly value: unknown }
  | {
      readonly type: 'done';
      readonly id: number;
      readonly result: unknown;
      readonly elapsed: number;
    };

/** Collect unique transferable buffers, preserving aliases and excluding shared buffers. @experimental */
export function calcTransferables(value: unknown): ArrayBuffer[] {
  const buffers = new Set<ArrayBuffer>();
  const seen = new Set<object>();
  const visit = (value: unknown): void => {
    if (typeof value !== 'object' || value === null || seen.has(value)) return;
    seen.add(value);
    if (value instanceof ArrayBuffer) buffers.add(value);
    else if (ArrayBuffer.isView(value)) {
      if (value.buffer instanceof ArrayBuffer) buffers.add(value.buffer);
    } else if (value instanceof Map) {
      for (const [key, item] of value) {
        visit(key);
        visit(item);
      }
    } else if (value instanceof Set) {
      for (const item of value) visit(item);
    } else {
      for (const item of Object.values(value)) visit(item);
    }
  };
  visit(value);
  return [...buffers];
}

/** Clone ordinary buffers unless ownership is given to the worker; shared buffers stay shared. @experimental */
export function prepareCalcTask(
  request: CalcTaskRequest,
  move: boolean,
): {
  message: CalcTaskRequest;
  transfer: ArrayBuffer[];
} {
  const input: unknown = move ? request.input : structuredClone(request.input);
  return { message: { ...request, input }, transfer: calcTransferables(input) };
}
