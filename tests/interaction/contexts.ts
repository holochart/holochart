import type { Page } from '@playwright/test';

/** Count WebGL contexts as they are created, and how many are still alive. */
export async function countContexts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const contexts: WebGL2RenderingContext[] = [];
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      const context = (getContext as (...args: unknown[]) => unknown).call(this, type, ...rest);
      if (/^webgl/.test(type) && context && !contexts.includes(context as WebGL2RenderingContext)) {
        contexts.push(context as WebGL2RenderingContext);
      }
      return context;
    } as typeof getContext;
    window.__contexts = {
      get created() {
        return contexts.length;
      },
      live: () => contexts.filter((gl) => !gl.isContextLost()).length,
    };
  });
}
