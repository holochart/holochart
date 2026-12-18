import { attr } from '@mk7s/holochart-core';

/**
 * Cell-label font: `size` and `color` default to `'auto'` (fitted size, contrasting color).
 * @internal
 */
export const cellTextFont = /* @__PURE__ */ (() =>
  attr.object(
    {
      family: attr.string({
        noBlank: true,
        strict: true,
        editType: 'plot',
        description: 'CSS font-family list. Default: `layout.font.family`.',
      }),
      size: attr.number({
        min: 1,
        extras: ['auto'],
        dflt: 'auto',
        editType: 'plot',
        description:
          "Font size in CSS px, or `'auto'`: the largest size (up to `layout.font.size`) at which labels fit their cells.",
      }),
      color: attr.color({
        editType: 'style',
        description: 'Text color. Default: black or white, whichever contrasts with the cell.',
      }),
      weight: attr.integer({
        min: 1,
        max: 1000,
        extras: ['normal', 'bold'],
        editType: 'plot',
        description: 'Font weight: a CSS numeric weight (1–1000), `normal` or `bold`.',
      }),
      style: attr.enumerated({
        values: ['normal', 'italic'],
        editType: 'plot',
        description: 'Font style.',
      }),
    },
    { editType: 'plot', description: 'Font of the cell labels (`texttemplate`).' },
  ))();
