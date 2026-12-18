import { attr } from '@mk7s/holochart-core';
import { hierarchyTextFont } from '../hierarchy/attributes.ts';

/** `pathbar` of treemap and icicle traces (Plotly's `pathbar`). */
export function pathbarAttributes() {
  return attr.object(
    {
      visible: attr.boolean({
        dflt: true,
        editType: 'plot',
        description:
          'Whether the path bar is drawn: the ancestors of the current root (`level`) as a bar outside the `domain`, one pixel away. Clicking a segment goes up to it.',
      }),
      side: attr.enumerated({
        values: ['top', 'bottom'],
        dflt: 'top',
        editType: 'plot',
        description: 'Side of the chart the path bar is on.',
      }),
      edgeshape: attr.enumerated({
        values: ['>', '<', '|', '/', '\\'],
        dflt: '>',
        editType: 'plot',
        description: 'Shape of the edges between path bar segments.',
      }),
      thickness: attr.number({
        min: 12,
        editType: 'plot',
        description:
          'Thickness of the path bar in px. Default: `pathbar.textfont.size` plus 3 px on each side.',
      }),
      textfont: hierarchyTextFont(
        'Font of path bar labels. Defaults to `textfont`, with a color contrasting the segment.',
      ),
    },
    {
      editType: 'calc',
      description: 'The path bar: where the current root sits in the hierarchy.',
    },
  );
}

/** `textposition` of treemap and icicle labels. */
export function tileTextposition() {
  return attr.enumerated({
    values: [
      'top left',
      'top center',
      'top right',
      'middle left',
      'middle center',
      'middle right',
      'bottom left',
      'bottom center',
      'bottom right',
    ],
    dflt: 'top left',
    editType: 'plot',
    description:
      'Where labels sit in their tiles. Branch labels (headers) sit in the top padding, or the bottom one for the `bottom` positions.',
  });
}
