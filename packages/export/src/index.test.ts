import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRenderer, render } from './index.ts';

const hooks = vi.hoisted(() => ({ launch: vi.fn(), renderInBrowser: vi.fn() }));
vi.mock('./browser.ts', () => hooks);

const figure = { data: [{ y: [1, 4, 2] }] };
const uri = 'data:image/png;base64,cG5n';
const newContext = vi.fn();
const closeBrowser = vi.fn();
const closeContext = vi.fn();
const once = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  closeContext.mockResolvedValue(undefined);
  closeBrowser.mockResolvedValue(undefined);
  newContext.mockResolvedValue({ close: closeContext });
  hooks.launch.mockResolvedValue({ newContext, close: closeBrowser, once });
  hooks.renderInBrowser.mockResolvedValue(uri);
});
afterEach(() => vi.useRealTimers());

describe('managed Node renderer', () => {
  it('starts lazily, reuses one browser across concurrent calls, and closes each context', async () => {
    const renderer = createRenderer();
    expect(hooks.launch).not.toHaveBeenCalled();
    const [first, second] = await Promise.all([renderer.render(figure), renderer.render(figure)]);
    expect(first.toString()).toBe('png');
    expect(second.toString()).toBe('png');
    expect(hooks.launch).toHaveBeenCalledTimes(1);
    expect(newContext).toHaveBeenCalledTimes(2);
    expect(closeContext).toHaveBeenCalledTimes(2);
    expect(renderer.close()).toBe(renderer.close());
    await renderer.close();
    expect(closeBrowser).toHaveBeenCalledTimes(1);
    await expect(renderer.render(figure)).rejects.toThrow('closed');
  });

  it('closes Chromium for one-shot failures and rejects malformed input before launch', async () => {
    await expect(render('{"layout":{}}')).rejects.toThrow('data array');
    expect(hooks.launch).not.toHaveBeenCalled();
    hooks.renderInBrowser.mockRejectedValueOnce(new Error('export failed'));
    await expect(render(figure)).rejects.toThrow('export failed');
    expect(closeContext).toHaveBeenCalledTimes(1);
    expect(closeBrowser).toHaveBeenCalledTimes(1);
  });

  it('closes a timed-out context and can render again with the same browser', async () => {
    vi.useFakeTimers();
    const renderer = createRenderer({ timeout: 25 });
    hooks.renderInBrowser.mockImplementationOnce(() => new Promise(() => {}));
    const failure = expect(renderer.render(figure)).rejects.toThrow('timed out after 25 ms');
    await vi.advanceTimersByTimeAsync(25);
    await failure;
    expect(closeContext).toHaveBeenCalledTimes(1);
    expect((await renderer.render(figure)).toString()).toBe('png');
    expect(hooks.launch).toHaveBeenCalledTimes(1);
    await renderer.close();
  });

  it('retries a failed launch and rejects bytes from the wrong exporter', async () => {
    hooks.launch.mockRejectedValueOnce(new Error('launch failed'));
    const renderer = createRenderer();
    await expect(renderer.render(figure)).rejects.toThrow('launch failed');
    hooks.renderInBrowser.mockResolvedValueOnce('data:image/jpeg;base64,eA==');
    await expect(renderer.render(figure)).rejects.toThrow('did not return a png export');
    expect(hooks.launch).toHaveBeenCalledTimes(2);
    expect(closeContext).toHaveBeenCalledTimes(1);
    await renderer.close();
  });
});
