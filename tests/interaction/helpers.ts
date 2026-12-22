import { expect, test, type Page } from '@playwright/test';

/** What `examples/_dev/interaction-*.ts` expose on `window.__interaction`. */
export interface LoggedEvent {
  name: string;
  payload: Record<string, unknown> & {
    points?: { curveNumber: number; pointNumber: number; x: unknown; y: unknown }[];
  };
}

/** Time for the sandbox to compile the module graph and install the example. */
const BOOT_TIMEOUT_MS = 30_000;

/**
 * Open an interaction example in the sandbox at its fixed test size and wait for its first frame.
 * (Interaction examples are tagged `no-visual-test`, so they run in the normal sandbox mode.)
 * `query` adds parameters the example reads itself (`{ geo: 'globe' }` → `&geo=globe`).
 */
export async function openInteraction(
  page: Page,
  id: string,
  query: Readonly<Record<string, string>> = {},
): Promise<void> {
  const extra = Object.entries(query)
    .map(([key, value]) => `&${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('');
  for (let attempt = 1; ; attempt++) {
    await page.goto(`/?example=${id}&size=meta${extra}`, { waitUntil: 'load' });
    try {
      await page.waitForFunction(
        () => (window as unknown as { __interaction?: unknown }).__interaction !== undefined,
        undefined,
        { timeout: BOOT_TIMEOUT_MS },
      );
      await page.evaluate(async () => {
        const hook = (
          window as unknown as { __interaction: { chart: { ready: Promise<unknown> } } }
        ).__interaction;
        await hook.chart.ready;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      return;
    } catch (error) {
      // Vite may reload the page once after optimizing a newly discovered dependency.
      const message = error instanceof Error ? error.message : String(error);
      if (!/Execution context was destroyed|navigation/i.test(message) || attempt >= 2) throw error;
    }
  }
}

/** Page coordinates of a data point on subplot `xy`. */
export async function toPage(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([dx, dy]) => {
      interface Axis {
        scale: { d2p(v: unknown): number };
      }
      const hook = (
        window as unknown as {
          __interaction: {
            chart: {
              three: { root: { canvas: HTMLCanvasElement } };
              subplots: Map<
                string,
                {
                  rect: { x: number; y: number; width: number; height: number };
                  xaxis: Axis;
                  yaxis: Axis;
                }
              >;
            };
          };
        }
      ).__interaction;
      const box = hook.chart.three.root.canvas.getBoundingClientRect();
      const sp = hook.chart.subplots.get('xy');
      if (!sp) throw new Error('no xy subplot');
      return {
        x: box.left + sp.rect.x + sp.xaxis.scale.d2p(dx),
        y: box.top + sp.rect.y + sp.rect.height - sp.yaxis.scale.d2p(dy),
      };
    },
    [x, y] as const,
  );
}

/**
 * Like {@link toPage}, but the whole-pixel position a mouse reports there: the top left corner of
 * the page pixel that holds the point. Firefox and WebKit round every pointer position; Chromium
 * keeps fractions only for injected events. Use it where a single pixel matters.
 */
export async function toPagePixel(
  page: Page,
  x: number,
  y: number,
): Promise<{ x: number; y: number }> {
  const p = await toPage(page, x, y);
  return { x: Math.floor(p.x), y: Math.floor(p.y) };
}

/** The chart's events so far (and clear the log with `clear`). */
export async function events(page: Page, clear = false): Promise<LoggedEvent[]> {
  return page.evaluate((reset) => {
    const hook = (window as unknown as { __interaction: { events: LoggedEvent[] } }).__interaction;
    const out = JSON.parse(JSON.stringify(hook.events)) as LoggedEvent[];
    if (reset) hook.events.length = 0;
    return out;
  }, clear);
}

/** Wait for an event by name and return the latest one. */
export async function waitForEvent(page: Page, name: string): Promise<LoggedEvent> {
  await expect
    .poll(async () => (await events(page)).some((e) => e.name === name), { timeout: 10_000 })
    .toBe(true);
  const all = await events(page);
  return all.filter((e) => e.name === name).at(-1) as LoggedEvent;
}

/** Axis ranges in use (linear coordinates) of the `xy` subplot. */
export async function ranges(page: Page): Promise<{ x: number[]; y: number[] }> {
  return page.evaluate(() => {
    const hook = (
      window as unknown as {
        __interaction: {
          chart: { axes: Map<string, { scale: { range: readonly number[] } }> };
        };
      }
    ).__interaction;
    return {
      x: [...(hook.chart.axes.get('x')?.scale.range ?? [])],
      y: [...(hook.chart.axes.get('y')?.scale.range ?? [])],
    };
  });
}

/** Call a chart method in the page (e.g. `setDragmode('pan')`) and wait for its frame. */
export async function callChart(page: Page, method: string, ...args: unknown[]): Promise<void> {
  await page.evaluate(
    async ([m, a]) => {
      const chart = (
        window as unknown as {
          __interaction: { chart: Record<string, (...x: unknown[]) => Promise<unknown>> };
        }
      ).__interaction.chart;
      await chart[m as string]?.(...(a as unknown[]));
    },
    [method, args] as const,
  );
}

/** Drag with the primary button through `steps` intermediate moves. */
export async function dragBetween(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  steps = 8,
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  // Previews are drawn, and their events emitted, once per frame. A slow browser (WebKit in CI)
  // can take the whole drag within one frame; a person's drag never ends that fast.
  await nextFrame(page);
  await page.mouse.up();
}

/** Resolve once the page has run the animation frame callbacks requested before this call. */
async function nextFrame(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
}

/**
 * A touch gesture through CDP `Input.dispatchTouchEvent` (Playwright's `touchscreen` only taps;
 * the context needs `hasTouch: true`): one finger per path of page positions. The fingers land
 * together on their first positions, move together through each next position in `steps` moves
 * (the browser sees them as they would come from a real touch screen, `touch-action` included),
 * then lift together — or, with `liftOneByOne`, one at a time from the last. Skips the calling
 * test on Firefox and WebKit, which have no CDP.
 */
export async function touchGesture(
  page: Page,
  paths: readonly (readonly { x: number; y: number }[])[],
  { steps = 6, liftOneByOne = false }: { steps?: number; liftOneByOne?: boolean } = {},
): Promise<void> {
  // Not a product limit: the gesture is injected through the DevTools protocol, which only
  // Chromium has. Taps (`page.touchscreen.tap`) run everywhere; real touch on Safari and Firefox
  // is on the manual checklist (docs/release/browser-support.md).
  test.skip(
    page.context().browser()?.browserType().name() !== 'chromium',
    'multi-step touch gestures are injected with CDP Input.dispatchTouchEvent (Chromium only)',
  );
  const cdp = await page.context().newCDPSession(page);
  const points = (seg: number, t: number) =>
    paths.map((path, id) => {
      const a = path[Math.min(seg, path.length - 1)] as { x: number; y: number };
      const b = path[Math.min(seg + 1, path.length - 1)] as { x: number; y: number };
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, id };
    });
  const send = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    touchPoints: { x: number; y: number; id: number }[],
  ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', points(0, 0));
  const segments = Math.max(...paths.map((p) => p.length)) - 1;
  for (let seg = 0; seg < segments; seg++) {
    for (let i = 1; i <= steps; i++) await send('touchMove', points(seg, i / steps));
  }
  if (liftOneByOne) {
    const last = points(segments, 0);
    for (let n = last.length - 1; n >= 0; n--) await send('touchEnd', last.slice(0, n));
  } else {
    await send('touchEnd', []);
  }
  await cdp.detach();
}
