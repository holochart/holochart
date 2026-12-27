import { describe, expect, it } from 'vitest';
import { textFontFrom } from './text-style.ts';

const from = (font: Record<string, unknown>) => textFontFrom((field) => font[field]);

describe('textFontFrom', () => {
  it('keeps every font field that changes the text', () => {
    const font = {
      family: 'Mono',
      size: 14,
      weight: 'bold',
      style: 'italic',
      variant: 'small-caps',
      textcase: 'upper',
      lineposition: 'under+over',
      shadow: 'auto',
    };
    expect(from({ ...font, color: 'red' })).toEqual(font);
  });

  it('fills in family and size, and leaves out what changes nothing', () => {
    expect(
      from({
        size: -1,
        weight: 'heavy',
        style: 'normal',
        variant: 'normal',
        textcase: 'normal',
        lineposition: 'none',
        shadow: 'none',
      }),
    ).toEqual({ family: 'sans-serif', size: 12 });
  });
});
