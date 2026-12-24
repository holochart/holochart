import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BUILTIN_FONT_CSS_FAMILY,
  clearFontRegistry,
  defaultFontFace,
  defaultFontFacesPending,
  loadDefaultFontFaces,
  resolveDrawnFontURL,
  setDefaultFontFaces,
  setDefaultFontURL,
  subscribeFontChanges,
} from './text-fonts.ts';
import { embeddedFonts } from './text-state.ts';

afterEach(() => {
  setDefaultFontURL(null);
  setDefaultFontFaces(null);
  clearFontRegistry();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Minimal `FontFace` / `document.fonts` stand-ins (node has neither). */
function stubCSSFonts() {
  const added: FakeFontFace[] = [];
  class FakeFontFace {
    readonly family: string;
    readonly source: string;
    #resolve!: () => void;
    readonly loaded: Promise<FakeFontFace>;
    constructor(family: string, source: string) {
      this.family = family;
      this.source = source;
      this.loaded = new Promise((resolve) => {
        this.#resolve = () => resolve(this);
      });
    }
    load(): Promise<FakeFontFace> {
      return this.loaded;
    }
    finish(): void {
      this.#resolve();
    }
  }
  const fonts = {
    add: vi.fn((face: FakeFontFace) => added.push(face)),
    delete: vi.fn((face: FakeFontFace) => {
      const i = added.indexOf(face);
      if (i >= 0) added.splice(i, 1);
      return i >= 0;
    }),
  };
  vi.stubGlobal('FontFace', FakeFontFace);
  vi.stubGlobal('document', { fonts });
  return { added, fonts };
}

describe('configureText({ defaultFontFaces }): self-hosted faces', () => {
  it('lets a numeric weight replace the named face of the same weight and style', async () => {
    setDefaultFontFaces({
      regular: 'regular.otf',
      bold: 'named-bold.otf',
      weights: { 700: 'heavy.otf', 400: { italic: 'italic.otf' } },
    });
    await loadDefaultFontFaces([
      { family: 'A' },
      { family: 'A', weight: 'bold' },
      { family: 'A', style: 'italic' },
    ]);
    expect(resolveDrawnFontURL('A')).toBe('regular.otf');
    expect(resolveDrawnFontURL('A', 'bold')).toBe('heavy.otf');
    expect(resolveDrawnFontURL('A', 400, 'italic')).toBe('italic.otf');
    // The only italic face draws bold italic text too.
    expect(resolveDrawnFontURL('A', 'bold', 'italic')).toBe('italic.otf');
    // Three faces, all loaded: the named bold was replaced, not kept next to the numeric one.
    expect(defaultFontFacesPending()).toBe(false);
  });

  it('tells font-change subscribers when a face has loaded, so text is measured again', async () => {
    setDefaultFontFaces({ regular: 'regular.otf' });
    const listener = vi.fn();
    const stop = subscribeFontChanges(listener);
    await loadDefaultFontFaces([{ family: 'A' }]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(defaultFontFace('A')).toEqual({ weight: 400, style: 'normal', url: 'regular.otf' });
    stop();
  });
});

describe('data: URLs of built-in faces', () => {
  /** `OTTO` (the OpenType/CFF signature) as a base64 `data:` URL. */
  const OTTO = 'data:font/otf;base64,T1RUTw==';

  it('hands the bytes of a base64 data: URL to the engine under a short name', async () => {
    setDefaultFontFaces({ regular: OTTO });
    await loadDefaultFontFaces([{ family: 'A' }]);
    const name = resolveDrawnFontURL('A')!;
    expect(name).toMatch(/^holochart:font-\d+$/);
    expect(new TextDecoder().decode(embeddedFonts.get(name))).toBe('OTTO');
  });

  it('forgets the bytes when the faces are replaced, and never reuses a name', async () => {
    setDefaultFontFaces({ regular: OTTO });
    await loadDefaultFontFaces([{ family: 'A' }]);
    const name = resolveDrawnFontURL('A')!;
    setDefaultFontFaces({ regular: OTTO });
    expect(embeddedFonts.has(name)).toBe(false);
    await loadDefaultFontFaces([{ family: 'A' }]);
    // The engine caches parsed fonts and glyphs by name: another file must not get this one's.
    expect(resolveDrawnFontURL('A')).not.toBe(name);
  });

  it('draws data: URLs that are not base64, and ones without data, as they are', async () => {
    setDefaultFontFaces({ regular: 'data:font/otf,OTTO', bold: 'data:font/otf;base64' });
    await loadDefaultFontFaces([{ family: 'A' }, { family: 'A', weight: 'bold' }]);
    expect(resolveDrawnFontURL('A')).toBe('data:font/otf,OTTO');
    expect(resolveDrawnFontURL('A', 'bold')).toBe('data:font/otf;base64');
  });
});

describe('faces replaced while one is loading', () => {
  it('drops a face whose CSS face finishes loading after the faces were replaced', async () => {
    const { added, fonts } = stubCSSFonts();
    setDefaultFontFaces({ regular: 'old.otf' });
    const load = loadDefaultFontFaces([{ family: 'A' }]);
    await vi.waitFor(() => expect(added).toHaveLength(1));
    const old = added[0]!;
    expect([old.family, old.source]).toEqual([BUILTIN_FONT_CSS_FAMILY, 'url("old.otf")']);

    setDefaultFontFaces({ regular: 'new.otf' });
    expect(fonts.delete).toHaveBeenCalledWith(old);
    old.finish();
    await load;
    // The old file is not drawn with, and the new one still has to load.
    expect(resolveDrawnFontURL('A')).toBeUndefined();
    expect(defaultFontFacesPending()).toBe(true);

    const next = loadDefaultFontFaces([{ family: 'A' }]);
    await vi.waitFor(() => expect(added).toHaveLength(1));
    expect(added[0]!.source).toBe('url("new.otf")');
    added[0]!.finish();
    await next;
    expect(resolveDrawnFontURL('A')).toBe('new.otf');
  });
});

/**
 * Failed loads. Self-hosted faces resolve their URL synchronously, so failures need the shipped
 * faces' lazy chunks: they are mocked (like in text.test.ts) with loaders the test can fail, and
 * the module is loaded fresh so the "reported once" state starts clean.
 */
describe('built-in faces that fail to load', () => {
  type Fonts = typeof import('./text-fonts.ts');

  async function freshFonts() {
    const state = { loads: [] as string[], failing: new Set<string>() };
    const face = (file: string, weight: number, style: 'normal' | 'italic') => ({
      file,
      weight,
      style,
      load: async (): Promise<string> => {
        state.loads.push(file);
        if (state.failing.has(file)) throw new Error(`chunk ${file} failed`);
        return `/fonts/${file}`;
      },
    });
    vi.resetModules();
    vi.doMock('../fonts/default-font-files.ts', () => ({
      DEFAULT_FONT_FILES: [
        face('regular.otf', 400, 'normal'),
        face('bold.otf', 700, 'normal'),
        face('italic.otf', 400, 'italic'),
      ],
    }));
    const fonts: Fonts = await import('./text-fonts.ts');
    return { fonts, state };
  }

  afterEach(() => {
    vi.doUnmock('../fonts/default-font-files.ts');
    vi.resetModules();
  });

  it('never rejects, reports the first failure only, and leaves the text to the default font', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { fonts, state } = await freshFonts();
    state.failing.add('regular.otf').add('bold.otf');
    await expect(
      fonts.loadDefaultFontFaces([{ family: 'A' }, { family: 'A', weight: 'bold' }]),
    ).resolves.toBeUndefined();
    expect(state.loads).toEqual(['regular.otf', 'bold.otf']);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]![0])).toContain('built-in default font');
    // No built-in face has loaded: troika's own default font draws the text.
    expect(fonts.resolveDrawnFontURL('A')).toBeUndefined();
    expect(fonts.defaultFontFace('A')).toEqual({ weight: 400, style: 'normal', url: undefined });
  });

  it('retries failed faces only when asked to', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { fonts, state } = await freshFonts();
    state.failing.add('regular.otf');
    await fonts.loadDefaultFontFaces([{ family: 'A' }]);
    expect(state.loads).toEqual(['regular.otf']);

    // A follow-up check (`retryFailed: false`) skips the failed face but loads untried ones.
    state.failing.clear();
    const followUp = fonts.loadDefaultFontFaces(
      [{ family: 'A' }, { family: 'A', weight: 'bold' }],
      {
        retryFailed: false,
      },
    );
    await followUp;
    expect(state.loads).toEqual(['regular.otf', 'bold.otf']);
    expect(fonts.loadDefaultFontFaces([{ family: 'A' }], { retryFailed: false })).toBeNull();
    // Until the regular face loads, the closest loaded face stands in for it.
    expect(fonts.resolveDrawnFontURL('A')).toBe('/fonts/bold.otf');

    // Measuring does not restart a failed load either.
    expect(fonts.measurementFace({ family: 'A' })).toMatchObject({
      source: 'builtin',
      weight: 400,
    });
    expect(state.loads).toEqual(['regular.otf', 'bold.otf']);

    // A new request (the default) retries it.
    await fonts.loadDefaultFontFaces([{ family: 'A' }]);
    expect(state.loads).toEqual(['regular.otf', 'bold.otf', 'regular.otf']);
    expect(fonts.resolveDrawnFontURL('A')).toBe('/fonts/regular.otf');
  });

  it('counts failed faces as pending only for callers that retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { fonts, state } = await freshFonts();
    state.failing.add('regular.otf').add('bold.otf').add('italic.otf');
    await fonts.loadDefaultFontFaces([
      { family: 'A' },
      { family: 'A', weight: 'bold' },
      { family: 'A', style: 'italic' },
    ]);
    expect(fonts.defaultFontFacesPending(false)).toBe(false);
    expect(fonts.defaultFontFacesPending(true)).toBe(true);
  });
});

describe('shipped faces with a Latin subset', () => {
  type Fonts = typeof import('./text-fonts.ts');

  /** Faces whose loads the test settles by name (`regular`, `latin-bold`, …). */
  async function subsetFonts(base = '') {
    vi.resetModules();
    const loads = new Map<string, { resolve(url?: string): void; reject(error: Error): void }>();
    const load = (name: string) => () =>
      new Promise<string>((resolve, reject) => {
        loads.set(name, { resolve: (url = `${base}${name}.otf`) => resolve(url), reject });
      });
    const face = (name: string, weight: number) => ({
      weight,
      style: 'normal' as const,
      load: load(name),
      latin: { load: load(`latin-${name}`) },
    });
    vi.doMock('../fonts/default-font-files.ts', () => ({
      DEFAULT_FONT_FILES: [face('regular', 400), face('bold', 700)],
    }));
    const addFont = vi.fn<(url: string, data: ArrayBuffer) => void>();
    vi.doMock('./text-engine.ts', () => ({ loadTextEngine: async () => ({ addFont }) }));
    if (!base) vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('no network')));
    const fonts: Fonts = await import('./text-fonts.ts');
    const background: Promise<void>[] = [];
    const request = (requests: Parameters<Fonts['loadDefaultFontFaces']>[0]) =>
      fonts.loadDefaultFontFaces(requests, { onBackgroundLoad: (l) => background.push(l) });
    /** Loads start once the text chunk is there. */
    const asked = (names: string[]) => vi.waitFor(() => expect([...loads.keys()]).toEqual(names));
    return { fonts, loads, asked, background, request, addFont };
  }

  afterEach(() => {
    vi.doUnmock('../fonts/default-font-files.ts');
    vi.doUnmock('./text-engine.ts');
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('draws covered text with the subset and never asks for the full face', async () => {
    const { fonts, loads, asked, background, request } = await subsetFonts();
    const ready = request([{ family: 'A', text: 'Sales −2.5%' }]);
    await asked(['latin-regular']);
    loads.get('latin-regular')!.resolve();
    await ready;
    expect(background).toEqual([]);
    expect(fonts.resolveDrawnFontURL('A', 400, 'normal', 'Sales −2.5%')).toBe('latin-regular.otf');
  });

  it('waits only for the starter while bold loads, then draws bold', async () => {
    const { fonts, loads, asked, background, request } = await subsetFonts();
    const drawn = () => fonts.resolveDrawnFontURL('A', 'bold', 'normal', 'Title');
    const ready = request([{ family: 'A', weight: 'bold', text: 'Title' }]);
    await asked(['latin-bold', 'latin-regular']);
    loads.get('latin-regular')!.resolve();
    await ready;
    expect(drawn()).toBe('latin-regular.otf');
    expect(fonts.measurementFace({ family: 'A', weight: 'bold' }, 'Title').weight).toBe(400);

    loads.get('latin-bold')!.resolve();
    await background[0];
    expect(drawn()).toBe('latin-bold.otf');
    expect(fonts.measurementFace({ family: 'A', weight: 'bold' }, 'Title').weight).toBe(700);
  });

  it('leaves a label the subset cannot draw out until the full face loads', async () => {
    const { fonts, loads, asked, background, request } = await subsetFonts();
    const drawn = () => fonts.resolveDrawnFontURL('A', 400, 'normal', 'Café');
    expect(request([{ family: 'A', text: 'Café' }])).toBeNull(); // nothing to wait for
    await asked(['regular']);
    expect(drawn()).toBe('');
    loads.get('regular')!.resolve();
    await background[0];
    expect(drawn()).toBe('regular.otf');
  });

  it('waits for the exact face without a background callback, as image export needs', async () => {
    const { fonts, loads, asked } = await subsetFonts();
    const ready = fonts.loadDefaultFontFaces([{ family: 'A', weight: 'bold', text: 'Title' }]);
    await asked(['latin-bold']);
    loads.get('latin-bold')!.resolve();
    await ready;
    expect(fonts.resolveDrawnFontURL('A', 'bold', 'normal', 'Title')).toBe('latin-bold.otf');
  });

  it('keeps the starter when another face fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { fonts, loads, asked, background, request } = await subsetFonts();
    const ready = request([{ family: 'A', weight: 'bold', text: 'Title' }]);
    await asked(['latin-bold', 'latin-regular']);
    loads.get('latin-regular')!.resolve();
    loads.get('latin-bold')!.reject(new Error('offline'));
    await Promise.all([ready, ...background]);
    expect(fonts.resolveDrawnFontURL('A', 'bold', 'normal', 'Title')).toBe('latin-regular.otf');
  });

  it('hands a hosted face to the text engine from one request, under its own URL', async () => {
    const { fonts, loads, asked, addFont } = await subsetFonts('https://cdn.example/');
    const fetch = vi.fn(async () => new Response('OTTO'));
    vi.stubGlobal('fetch', fetch);
    const ready = fonts.loadDefaultFontFaces([{ family: 'A', weight: 'bold', text: 'Title' }]);
    await asked(['latin-bold']);
    loads.get('latin-bold')!.resolve();
    await ready;
    const url = 'https://cdn.example/latin-bold.otf';
    expect(fetch.mock.calls).toEqual([[url]]);
    expect(addFont.mock.calls).toEqual([[url, expect.any(ArrayBuffer)]]);
    expect(fonts.resolveDrawnFontURL('A', 'bold', 'normal', 'Title')).toBe(url);
  });

  it('leaves a face that cannot be fetched to the engine and CSS', async () => {
    const { fonts, loads, asked, addFont } = await subsetFonts('https://no-cors.example/');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('blocked')));
    const ready = fonts.loadDefaultFontFaces([{ family: 'A', text: 'Title' }]);
    await asked(['latin-regular']);
    loads.get('latin-regular')!.resolve();
    await ready;
    expect(addFont).not.toHaveBeenCalled();
    expect(fonts.resolveDrawnFontURL('A', 400, 'normal', 'Title')).toBe(
      'https://no-cors.example/latin-regular.otf',
    );
  });

  it('draws an embedded face by name, without a request', async () => {
    const { fonts, loads, asked, addFont } = await subsetFonts();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const ready = fonts.loadDefaultFontFaces([{ family: 'A', text: 'Title' }]);
    await asked(['latin-regular']);
    loads.get('latin-regular')!.resolve('data:font/otf;base64,T1RUTw==');
    await ready;
    const name = fonts.resolveDrawnFontURL('A', 400, 'normal', 'Title')!;
    expect(name).toBe('holochart:font-1');
    expect(addFont.mock.calls).toEqual([[name, expect.any(ArrayBuffer)]]);
    const { embeddedFonts } = await import('./text-state.ts');
    expect(String.fromCharCode(...embeddedFonts.get(name)!)).toBe('OTTO');
    expect(fetch).not.toHaveBeenCalled();
  });
});
