import { attr, traceFontSchema } from '@mk7s/holochart-core';

/**
 * Cell-label font: `size` and `color` default to `'auto'` (fitted size, contrasting color).
 * @internal
 */
export const cellTextFont = /* @__PURE__ */ (() => {
  const font = traceFontSchema('Font of the cell labels (`texttemplate`).', 'plot', 'style', false);
  return attr.object(
    {
      ...font.children,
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
    },
    { editType: 'plot', description: font.description },
  );
})();
