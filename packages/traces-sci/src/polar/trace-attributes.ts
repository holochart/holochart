import { attr } from '@mk7s/holochart-core';
import { subplotAttribute } from './layout-attributes.ts';

/** `r`, `theta` and their implicit forms, shared with `barpolar`. */
export const polarCoordinateAttributes = {
  r: attr.dataArray({ editType: 'calc', role: 'data', description: 'Radial coordinates.' }),
  theta: attr.dataArray({
    editType: 'calc',
    role: 'data',
    description:
      'Angular coordinates: numbers in `thetaunit` on a linear angular axis, category names on a category axis.',
  }),
  r0: attr.any({
    dflt: 0,
    editType: 'calc',
    description: 'Alternative to `r`: the first radial coordinate, stepped by `dr`.',
  }),
  dr: attr.number({ dflt: 1, editType: 'calc', description: 'Radial step of the implicit `r`.' }),
  theta0: attr.any({
    dflt: 0,
    editType: 'calc',
    description: 'Alternative to `theta`: the first angular coordinate, stepped by `dtheta`.',
  }),
  dtheta: attr.number({
    editType: 'calc',
    description:
      'Angular step of the implicit `theta`. Defaults to the subplot period (a full turn, or the category count) divided by the number of points.',
  }),
  thetaunit: attr.enumerated({
    values: ['radians', 'degrees', 'gradians'],
    dflt: 'degrees',
    editType: 'calc',
    description: 'Unit of `theta` (and `theta0`, `dtheta`) on linear angular axes.',
  }),
  subplot: subplotAttribute,
} as const;

/** Polar hover flags (`hoverinfo`). */
export const polarHoverinfo = /* @__PURE__ */ (() =>
  attr.flaglist({
    flags: ['r', 'theta', 'text', 'name'],
    extras: ['all', 'none', 'skip'],
    arrayOk: true,
    editType: 'none',
    description:
      "Which fields hover labels show (`r: …`, `θ: …`, the text and the trace name); `'skip'` also turns hover events off for this trace. Default `'all'`.",
  }))();
