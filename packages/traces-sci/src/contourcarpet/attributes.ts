/**
 * `contourcarpet` attribute schema (CHART-11, ADR-002), following plotly.js
 * `traces/contourcarpet/attributes.js`: a grid of values over `a` and `b`, the carpet it is on, and
 * the attributes of `contour` without its hover and its heatmap coloring.
 */
import { attr } from '@mk7s/holochart-core';
import { contourStyleAttributes } from '../contour/attributes.ts';

const coordinate = (letter: 'a' | 'b') =>
  attr.dataArray({
    editType: 'calc',
    role: 'data',
    description: `\`${letter}\` of each ${letter === 'a' ? 'column' : 'row'} of \`z\`: numbers, or dates or category names if the carpet holds those. Without it, the \`${letter}\` values of the carpet. With 1D \`z\`, the \`${letter}\` of each point.`,
  });

const start = (letter: 'a' | 'b') =>
  attr.any({
    dflt: 0,
    editType: 'calc',
    description: `\`${letter}\` of the first ${letter === 'a' ? 'column' : 'row'} with \`${letter}type: 'scaled'\`; the next ones step by \`d${letter}\`.`,
  });

const step = (letter: 'a' | 'b') =>
  attr.number({
    dflt: 1,
    editType: 'calc',
    description: `Step between ${letter === 'a' ? 'columns' : 'rows'} with \`${letter}type: 'scaled'\` (milliseconds for dates).`,
  });

const coordinateType = (letter: 'a' | 'b') =>
  attr.enumerated({
    values: ['array', 'scaled'],
    dflt: 'array',
    editType: 'calc',
    description: `\`'array'\`: place the ${letter === 'a' ? 'columns' : 'rows'} at \`${letter}\`; \`'scaled'\`: at \`${letter}0\` + i × \`d${letter}\`.`,
  });

function contourAttributes<const Z>(zorder: Z) {
  const { contours, line, ...rest } = contourStyleAttributes(zorder);
  return {
    ...rest,
    contours: {
      ...contours,
      children: {
        ...contours.children,
        coloring: attr.enumerated({
          values: ['fill', 'lines', 'none'],
          dflt: 'fill',
          editType: 'calc',
          description:
            "How levels are colored: flat bands between levels (`'fill'`), colored lines only (`'lines'`), or plain `line.color` lines (`'none'`). Not used by constraint contours.",
        }),
        labelfont: {
          ...contours.children.labelfont,
          examples: [{ size: 11, color: '#222' }],
        },
      },
      examples: [
        { start: 0, end: 5, size: 0.5, showlabels: true },
        { type: 'constraint', operation: '>', value: 1.2 },
      ],
    },
    line: { ...line, examples: [{ color: '#444', width: 1, smoothing: 1 }] },
  };
}

/**
 * The attributes of `contourcarpet` traces.
 *
 * @experimental
 * @example
 * ```ts
 * Object.keys(contourcarpetAttributes.children); // ['carpet', 'z', 'a', 'a0', …]
 * ```
 */
export const contourcarpetAttributes = /* @__PURE__ */ (() =>
  attr.object(
    {
      carpet: attr.string({
        editType: 'calc',
        description:
          "The `carpet` id of the carpet this trace is drawn on. Without a match, it is the figure's first carpet. The trace takes the x and y axis of its carpet.",
      }),
      z: attr.dataArray({
        editType: 'calc',
        role: 'data',
        description:
          'Values to contour: a 2D array (`z[row][column]`, a row per `b` with a value per `a`), or a 1D array with one value per point. Gaps are filled from the values around them.',
      }),
      a: coordinate('a'),
      a0: start('a'),
      da: step('a'),
      atype: coordinateType('a'),
      b: coordinate('b'),
      b0: start('b'),
      db: step('b'),
      btype: coordinateType('b'),
      transpose: attr.boolean({
        dflt: false,
        editType: 'calc',
        description: 'Swap rows and columns of a 2D `z` (`z[column][row]`).',
      }),
      ...contourAttributes(
        attr.integer({
          dflt: 0,
          editType: 'plot',
          description:
            'Drawing order among the traces of the subplot: higher is on top. At equal `zorder`, contours on a carpet are below the lines of the carpet.',
        }),
      ),
    },
    {
      description:
        'Contours on a carpet: level lines of a grid of values over the two parameters of its axes, drawn as filled bands or lines, with level labels, or as constraint contours shading where the values break an inequality.',
      examples: [
        {
          type: 'contourcarpet',
          a: [4, 5, 6],
          b: [1, 2],
          z: [
            [1, 2, 4],
            [2, 4, 7],
          ],
        },
      ],
    },
  ))();
