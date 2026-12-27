/**
 * `quiver` attribute schema (CHART-7, ADR-002), following plotly.js `traces/quiver/attributes.js`:
 * a position and a vector per arrow, how long vectors are drawn, and the arrows' style.
 */
import { attr, traceFontSchema } from '@mk7s/holochart-core';
import { colorscaleAttributes } from '../shared/colorscale.ts';

const coordinate = (letter: 'x' | 'y') =>
  attr.dataArray({
    editType: 'calc',
    role: 'data',
    description: `${letter} coordinates of the arrows: numbers, dates or category names depending on the axis type.`,
  });

const start = (letter: 'x' | 'y') =>
  attr.any({
    dflt: 0,
    editType: 'calc',
    description: `Starting ${letter} coordinate when \`${letter}\` is not given: arrow \`i\` is at \`${letter}0 + i·d${letter}\`.`,
  });

const step = (letter: 'x' | 'y') =>
  attr.number({
    dflt: 1,
    editType: 'calc',
    description: `Step between implicit ${letter} coordinates (see \`${letter}0\`).`,
  });

const component = (letter: 'u' | 'v', axis: 'x' | 'y') =>
  attr.dataArray({
    editType: 'calc',
    role: 'data',
    description: `${axis} component of each arrow's vector. Default: 0 for every arrow.`,
  });

const componentFormat = (letter: 'u' | 'v') =>
  attr.string({
    dflt: '',
    editType: 'none',
    description: `d3-format of \`${letter}\` in hover labels. Default: the number as it is.`,
  });

const selectionStyle = (which: 'selected' | 'unselected') =>
  attr.object(
    {
      marker: attr.object(
        {
          color: attr.color({
            editType: 'style',
            description: `Color of ${which} arrows.`,
          }),
          line: attr.object(
            {
              width: attr.number({
                min: 0,
                editType: 'style',
                description: `Line width of ${which} arrows, in px.`,
              }),
            },
            {
              editType: 'style',
              description: `Lines of ${which} arrows.`,
              examples: [{ width: 3 }],
            },
          ),
        },
        {
          editType: 'style',
          description: `Style of ${which} arrows.`,
          examples: [{ color: '#d62728', line: { width: 3 } }],
        },
      ),
      textfont: attr.object(
        {
          color: attr.color({
            editType: 'style',
            description: `Text color of ${which} arrows.`,
          }),
        },
        {
          editType: 'style',
          description: `Text style of ${which} arrows.`,
          examples: [{ color: '#d62728' }],
        },
      ),
    },
    {
      editType: 'style',
      description:
        which === 'selected'
          ? 'Style of the arrows in the current selection.'
          : 'Style of the arrows outside the current selection. By default they fade to 20% opacity.',
      examples: [{ marker: { color: '#d62728' } }],
    },
  );

/**
 * The attributes of `quiver` traces.
 *
 * @experimental
 * @example
 * ```ts
 * Object.keys(quiverAttributes.children); // ['x', 'x0', 'dx', 'y', 'y0', 'dy', 'u', 'v', …]
 * ```
 */
export const quiverAttributes = /* @__PURE__ */ (() =>
  attr.object(
    {
      x: coordinate('x'),
      x0: start('x'),
      dx: step('x'),
      y: coordinate('y'),
      y0: start('y'),
      dy: step('y'),
      u: component('u', 'x'),
      v: component('v', 'y'),
      arrowref: attr.enumerated({
        values: ['paper', 'data'],
        dflt: 'data',
        editType: 'calc',
        description:
          "What an arrow's direction is measured in. `'data'`: its ends are data points, so a zoom that stretches one axis turns and stretches the arrows. `'paper'`: screen directions, so `u = v` always points at 45°.",
      }),
      lengthmode: attr.enumerated({
        values: ['scaled', 'raw'],
        dflt: 'scaled',
        editType: 'calc',
        description:
          "`'scaled'` sizes all arrows together so that the longest about fills the space between points. `'raw'` draws `u` and `v` at their length in axis units (with `arrowref: 'paper'`, arrows are always scaled).",
      }),
      lengthfactor: attr.number({
        min: 0,
        dflt: 1,
        editType: 'calc',
        description: 'Multiplies the length of every arrow.',
      }),
      anchor: attr.enumerated({
        values: ['tip', 'tail', 'center'],
        dflt: 'tail',
        editType: 'calc',
        description: 'Which part of the arrow sits at its `x` and `y`.',
      }),
      uhoverformat: componentFormat('u'),
      vhoverformat: componentFormat('v'),
      hoverinfo: attr.flaglist({
        flags: ['x', 'y', 'u', 'v', 'text', 'name'],
        extras: ['all', 'none', 'skip'],
        arrayOk: true,
        editType: 'none',
        description:
          "Which fields hover labels show; `'skip'` also turns hover events off for this trace. Default `'all'`.",
      }),
      text: attr.string({
        dflt: '',
        arrayOk: true,
        editType: 'calc',
        description: 'Text drawn at the `x` and `y` of each arrow, and shown in its hover label.',
      }),
      textposition: attr.enumerated({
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
        dflt: 'middle center',
        arrayOk: true,
        editType: 'calc',
        description: 'Where the text sits relative to the `x` and `y` of its arrow.',
      }),
      textfont: {
        ...traceFontSchema(
          'Font of `text`, each field one value or one per arrow. Defaults to `layout.font`.',
          'plot',
          'style',
        ),
        examples: [{ size: 12, color: '#444444' }],
      },
      marker: attr.object(
        {
          arrowsize: attr.number({
            min: 0.3,
            dflt: 1,
            editType: 'calc',
            description:
              'Size of the arrow heads, relative to the line width. A head is never longer than 70% of its arrow.',
          }),
          line: attr.object(
            {
              width: attr.number({
                min: 0,
                dflt: 2,
                editType: 'style',
                description: 'Line width of the arrows, in px.',
              }),
              dash: attr.string({
                dflt: 'solid',
                editType: 'style',
                description:
                  "Dash style of the arrows: `'solid'`, `'dot'`, `'dash'`, `'longdash'`, `'dashdot'`, `'longdashdot'`, or a list of px lengths such as `'5px,10px'`.",
              }),
            },
            {
              editType: 'style',
              description: 'Lines of the arrows.',
              examples: [{ width: 1.5, dash: 'dot' }],
            },
          ),
          color: attr.color({
            arrayOk: true,
            editType: 'style',
            description:
              'Arrow color: one color, or one color or number per arrow; numbers are mapped through the colorscale. With a colorscale and no numbers here, the length of each vector sets its color.',
          }),
          ...colorscaleAttributes({
            colorAttr: 'marker.color',
            showscale: true,
            showscaleDflt: true,
            coloraxis: true,
          }),
        },
        {
          editType: 'calc',
          description: 'Style of the arrows.',
          examples: [{ color: '#1f77b4', arrowsize: 1.5 }],
        },
      ),
      selected: selectionStyle('selected'),
      unselected: selectionStyle('unselected'),
    },
    {
      editType: 'calc',
      description:
        'A vector field: an arrow per point, from its `x` and `y` along its `u` and `v`, colored by one color, by its length or by a value.',
      examples: [{ type: 'quiver', x: [0, 1], y: [0, 1], u: [1, 0], v: [0, 1] }],
    },
  ))();
