import { describe, expect, it, vi } from 'vitest';
import { copyChartPng } from './plot-clipboard.ts';

class ClipboardItem {
  readonly types: Record<string, Promise<Blob>>;
  constructor(types: Record<string, Promise<Blob>>) {
    this.types = types;
  }
}

function clipboardDocument(
  write?: (items: ClipboardItem[]) => Promise<unknown>,
  Item: typeof ClipboardItem | null = ClipboardItem,
) {
  return {
    defaultView: {
      navigator: { clipboard: write ? { write } : undefined },
      ClipboardItem: Item,
      atob,
    },
  } as unknown as Document;
}

describe('modebar clipboard items', () => {
  it('starts the write before the PNG is ready and inserts its decoded bytes', async () => {
    let render!: (dataUrl: string) => void;
    const pending = new Promise<string>((resolve) => {
      render = resolve;
    });
    let decoded: Blob | undefined;
    const write = vi.fn(async ([item]: ClipboardItem[]) => {
      decoded = await item!.types['image/png'];
    });
    const work = copyChartPng(clipboardDocument(write), () => pending);
    expect(write).toHaveBeenCalledTimes(1);
    render('data:image/png;base64,iVBORw==');
    await work;
    expect(decoded?.type).toBe('image/png');
    expect(new Uint8Array(await decoded!.arrayBuffer())).toEqual(new Uint8Array([137, 80, 78, 71]));
  });

  it('rejects missing capabilities, non-PNG exports and denied writes', async () => {
    const draw = vi.fn(async () => 'data:image/jpeg;base64,aGVsbG8=');
    const read = async ([item]: ClipboardItem[]) => item!.types['image/png'];
    await expect(copyChartPng({ defaultView: null } as Document, draw)).rejects.toThrow(
      'not available',
    );
    await expect(copyChartPng(clipboardDocument(), draw)).rejects.toThrow('not available');
    await expect(copyChartPng(clipboardDocument(read, null), draw)).rejects.toThrow(
      'not available',
    );
    expect(draw).not.toHaveBeenCalled();
    await expect(copyChartPng(clipboardDocument(read), draw)).rejects.toThrow('Expected a PNG');
    const denied = vi.fn(async () => {
      throw new Error('Denied');
    });
    await expect(
      copyChartPng(clipboardDocument(denied), () => new Promise(() => {})),
    ).rejects.toThrow('Denied');
  });
});
