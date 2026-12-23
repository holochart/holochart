// @vitest-environment jsdom
/** The share dialog: private links, what it offers when a link is too long, and the playground hand-off. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Chart } from '@mk7s/holochart-runtime';

const share = vi.hoisted(() => ({
  link: vi.fn(),
  payload: vi.fn(),
  controls: vi.fn(),
}));
vi.mock('@mk7s/holochart-core/share', () => ({ createShareLink: share.link }));
vi.mock('@mk7s/holochart-runtime/share', () => ({ chartToSharePayload: share.payload }));
vi.mock('./slide-controls-loader.ts', () => ({
  loadSlideControls: share.controls,
  provideSlideControls: vi.fn(),
}));

const { openChartShare } = await import('./share-menu.ts');

const PAYLOAD = { figure: { data: [{ type: 'bar', y: [1] }] } };
const URL_ = 'https://mk7s.dev/holochart/v/#s=abc';
const mount = vi.fn();
let chart: Chart;
let opener: HTMLButtonElement;

const dialog = (): HTMLDialogElement | null => document.querySelector('dialog');
const byText = <T extends HTMLElement>(text: string): T | undefined =>
  [...document.querySelectorAll<T>('dialog button, dialog a')].find(
    (el) => el.textContent === text,
  ) as T | undefined;
const status = (): string => document.querySelector('[role=status]')?.textContent ?? '';
const field = (label: string) =>
  document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[aria-label="${label}"]`)!;
/** Let the dialog's promises settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

function clipboard(value: unknown): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
}

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  share.payload.mockReturnValue(PAYLOAD);
  share.link.mockResolvedValue({ kind: 'link', url: URL_ });
  share.controls.mockResolvedValue(mount);
  const element = document.createElement('div');
  opener = document.createElement('button');
  document.body.append(element, opener);
  chart = { element } as unknown as Chart;
});
afterEach(() => {
  document.body.replaceChildren();
  Reflect.deleteProperty(navigator, 'clipboard');
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('a figure that fits in a link', () => {
  it('offers the link and the playground, with the figure only in the URL fragment', async () => {
    openChartShare(chart);
    expect(byText<HTMLButtonElement>('Copy private link')!.disabled).toBe(true);
    await settle();
    expect(byText<HTMLButtonElement>('Copy private link')!.disabled).toBe(false);
    expect(field('Private chart URL').value).toBe(URL_);
    const links = [...document.querySelectorAll<HTMLAnchorElement>('dialog a')];
    expect(links.map((a) => new URL(a.href).search)).toEqual(['', '?publish=1']);
    for (const a of links) {
      expect(new URL(a.href).hash).toBe('#s=abc');
      expect(a.rel).toBe('noopener noreferrer');
    }
    expect(mount).toHaveBeenCalledExactlyOnceWith(chart, expect.any(HTMLElement));
  });

  it('copies the link', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    clipboard({ writeText });
    openChartShare(chart);
    await settle();
    byText('Copy private link')!.click();
    await settle();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(URL_);
    expect(status()).toBe('Private link copied.');
    expect(field('Private chart URL').hidden).toBe(true);
  });

  it.each([
    ['there is no clipboard', undefined],
    ['the clipboard refuses', { writeText: () => Promise.reject(new Error('denied')) }],
  ])('shows the link to copy by hand when %s', async (_why, value) => {
    clipboard(value);
    openChartShare(chart);
    await settle();
    byText('Copy private link')!.click();
    await settle();
    expect(field('Private chart URL').hidden).toBe(false);
    expect(document.activeElement).toBe(field('Private chart URL'));
  });

  it('shows what the link leaves out', async () => {
    share.payload.mockImplementation((_chart, options) => {
      options.onWarning({ message: 'Functions are left out.' });
      return PAYLOAD;
    });
    openChartShare(chart);
    await settle();
    expect(status()).toBe('Functions are left out.');
  });
});

describe('a figure too large for a link', () => {
  beforeEach(() => share.link.mockResolvedValue({ kind: 'too-large' }));

  it('offers its JSON', async () => {
    openChartShare(chart);
    await settle();
    expect(status()).toContain('too large for a private link');
    byText('Select figure JSON')!.click();
    expect(field('Figure JSON').hidden).toBe(false);
    expect(JSON.parse(field('Figure JSON').value)).toEqual(PAYLOAD.figure);
  });

  it('hands the figure only to the playground tab it opened, once', async () => {
    const target = { postMessage: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(target as unknown as Window);
    openChartShare(chart);
    await settle();
    byText('Open playground to publish')!.click();
    const url = new URL(String(open.mock.calls[0]![0]));
    const id = url.searchParams.get('transfer');
    expect(url.searchParams.get('from')).toBe(window.location.origin);
    expect(url.href).not.toContain('bar');

    const ready = (source: unknown, origin: string, data: unknown): void => {
      const event = new MessageEvent('message', { origin, data });
      Object.defineProperty(event, 'source', { value: source });
      window.dispatchEvent(event);
    };
    ready(window, url.origin, { ready: id });
    ready(target, 'https://evil.example', { ready: id });
    ready(target, url.origin, { ready: 'another' });
    expect(target.postMessage).not.toHaveBeenCalled();
    ready(target, url.origin, { ready: id });
    ready(target, url.origin, { ready: id });
    expect(target.postMessage).toHaveBeenCalledExactlyOnceWith(
      { sharedFigure: id, payload: PAYLOAD },
      url.origin,
    );
  });

  it('says so when the tab is blocked, and links an empty playground once', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    openChartShare(chart);
    await settle();
    byText('Open playground to publish')!.click();
    byText('Open playground to publish')!.click();
    expect(status()).toContain('Could not open a new tab');
    expect(document.querySelectorAll('dialog a')).toHaveLength(1);
  });
});

describe('the dialog', () => {
  it('goes away on close and gives the focus back', async () => {
    const close = openChartShare(chart, opener);
    await settle();
    byText('Close')!.click();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(close).not.toThrow();
  });

  it('adds nothing when it was closed before the link was ready', async () => {
    openChartShare(chart)();
    await settle();
    expect(dialog()).toBeNull();
    expect(mount).not.toHaveBeenCalled();
  });

  it('explains a figure that cannot be serialized and missing export options', async () => {
    share.payload.mockImplementation(() => {
      throw new Error('cycle');
    });
    share.controls.mockRejectedValue(new Error('offline'));
    openChartShare(chart);
    await settle();
    expect(status()).toBe('This chart could not be serialized into a link.');
    expect(dialog()!.textContent).toContain('Export options are unavailable.');
  });
});
