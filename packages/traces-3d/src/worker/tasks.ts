import { isoTasks } from './iso-task.ts';
import { streamTasks } from './stream-task.ts';
/** Algorithms share transport, cancellation and one hosted worker. */
export const fieldTasks = { ...isoTasks, ...streamTasks };
