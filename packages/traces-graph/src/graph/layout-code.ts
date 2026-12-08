/**
 * The code a `graph` trace loads when a calc first waits for something (backlog G7, `pending.ts`):
 * the client of the layout worker, behind `loadLayoutCode`. Link bundling and the main-thread
 * handler load separately on demand.
 */
export { graphLayoutWorker, isLayoutAbort, graphSpatialInWorker } from '../worker/client.ts';
export { prepareGraphSpatial } from './prepare-spatial.ts';
