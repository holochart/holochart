import { fork, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RenderError, type Rendered, type RunRender } from './options.ts';

const workerPath = fileURLToPath(new URL('./worker.ts', import.meta.url));
interface Slot {
  child?: ChildProcess;
  busy: boolean;
}

/** A worker's result: image bytes and, when asked for, a text description. */
function isRendered(value: unknown): value is Rendered {
  if (typeof value !== 'object' || value === null) return false;
  const { bytes, description } = value as Record<string, unknown>;
  return (
    bytes instanceof Uint8Array && (description === undefined || typeof description === 'string')
  );
}

export function createRenderPool({
  workers = 1,
  deadline = 15_000,
  hourlyLimit = 600,
  worker = workerPath,
  now = Date.now,
} = {}): { run: RunRender; close(): Promise<void> } {
  if (!Number.isInteger(workers) || workers < 1 || workers > 2)
    throw new Error('Render workers must be 1 or 2.');
  const slots: Slot[] = Array.from({ length: workers }, () => ({ busy: false }));
  let hour = -1;
  let total = 0;
  let closed = false;

  function retire(slot: Slot, child: ChildProcess) {
    // Disconnect first to let Playwright close Chromium. SIGKILL is a backstop for a wedged worker.
    if (child.connected) child.disconnect();
    const kill = setTimeout(() => child.kill('SIGKILL'), 750);
    kill.unref();
    child.once('exit', () => clearTimeout(kill));
    // Keep this slot unavailable until the old worker actually exits.
    if (slot.child === child) slot.busy = true;
  }

  function getWorker(slot: Slot) {
    if (slot.child?.connected) return slot.child;
    const child = fork(worker, [], {
      serialization: 'advanced',
      execArgv: ['--conditions=source', '--max-old-space-size=256'],
      env: Object.fromEntries(
        ['PATH', 'HOME', 'TMPDIR', 'PLAYWRIGHT_BROWSERS_PATH', 'LANG', 'TZ'].map((key) => [
          key,
          process.env[key],
        ]),
      ),
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    slot.child = child;
    child.once('exit', () => {
      if (slot.child !== child) return;
      delete slot.child;
      slot.busy = false;
    });
    return child;
  }

  return {
    async run(job) {
      const free = slots.find((entry) => !entry.busy);
      if (closed || !free) throw new RenderError(503, 'The renderer is busy. Try again shortly.');
      const slot: Slot = free;
      const currentHour = Math.floor(now() / 3_600_000);
      if (hour !== currentHour) {
        hour = currentHour;
        total = 0;
      }
      if (total >= hourlyLimit)
        throw new RenderError(429, 'The render budget for this hour is exhausted.');
      total++;
      const child = getWorker(slot);
      slot.busy = true;
      return new Promise<Rendered>((resolve, reject) => {
        function cleanup() {
          clearTimeout(timer);
          child.off('message', receive);
          child.off('exit', failed);
          child.off('error', failed);
          child.off('disconnect', failed);
        }
        function receive(message: unknown) {
          // A reply that is neither a valid result nor a refusal means the worker is broken:
          // retire it like a crash instead of handing its output to the client.
          const reply = typeof message === 'object' && message !== null ? message : {};
          const { ok, result } = reply as Record<string, unknown>;
          const rendered = ok === true && isRendered(result) ? result : undefined;
          if (!rendered && ok !== false) return failed();
          cleanup();
          slot.busy = false;
          if (rendered) resolve(rendered);
          else
            reject(
              new RenderError(422, 'The figure could not be rendered within the service limits.'),
            );
        }
        function failed() {
          cleanup();
          if (child.exitCode === null && child.signalCode === null && child.pid !== undefined)
            retire(slot, child);
          else if (slot.child === child) {
            delete slot.child;
            slot.busy = false;
          }
          reject(new RenderError(503, 'The renderer restarted. Try again shortly.'));
        }
        const timer = setTimeout(() => {
          cleanup();
          retire(slot, child);
          reject(new RenderError(504, 'The render exceeded its time budget.'));
        }, deadline);
        child.once('message', receive);
        child.once('exit', failed);
        child.once('error', failed);
        child.once('disconnect', failed);
        child.send(job, (error) => {
          if (error && child.listeners('message').includes(receive)) failed();
        });
      });
    },
    async close() {
      closed = true;
      await Promise.all(
        slots.map(async (slot) => {
          const child = slot.child;
          if (!child || child.exitCode !== null || child.signalCode !== null) return;
          const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
          retire(slot, child);
          await exited;
        }),
      );
    },
  };
}
