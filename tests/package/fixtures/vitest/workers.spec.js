import { expect, test } from 'vitest';
import { expectWorkerResults } from './worker-assertions.js';
import { runWorkerProbe } from './worker-probe.js';

test('packed charts complete worker jobs with matching output and intact inputs', async () => {
  expectWorkerResults(await runWorkerProbe(), expect);
});
