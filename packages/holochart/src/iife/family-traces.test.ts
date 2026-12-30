import { financeTraces } from '@mk7s/holochart-traces-finance';
import { tracesDecisionTree, tracesGraph, tracesGraph3d } from '@mk7s/holochart-traces-graph';
import * as graphPackage from '@mk7s/holochart-traces-graph';
import { hierTraces } from '@mk7s/holochart-traces-hier';
import { tracesMap } from '@mk7s/holochart-traces-map';
import { carpetTraces, sciTraces, smithTraces } from '@mk7s/holochart-traces-sci';
import { statsTraces } from '@mk7s/holochart-traces-stats';
import type { Registrable } from '@mk7s/holochart-runtime';
import { expect, it } from 'vitest';
import * as graphExports from '../exports-graph.ts';
import { FAMILY_TRACES } from './family-traces.ts';

const types = (modules: readonly Registrable[]): string[] =>
  modules.flatMap((module) => ('type' in module ? [module.type] : []));

it('lists every trace each on-demand family registers', () => {
  expect(FAMILY_TRACES).toEqual({
    stats: types(statsTraces),
    sci: types(sciTraces),
    carpet: types(carpetTraces).filter((type) => type !== 'contourcarpet'),
    contourcarpet: ['contourcarpet'],
    smith: types(smithTraces),
    hier: types(hierTraces),
    finance: types(financeTraces),
    graph: types([...tracesGraph, ...tracesDecisionTree]),
    graph3d: types(tracesGraph3d),
    map: types(tracesMap),
  });
});

it('puts every export of the graph package in one of its two scripts', () => {
  const rest = Object.keys(graphPackage).filter((name) => !(name in graphExports));
  expect(rest.sort()).toEqual([
    'GRAPH3D_ARRANGEMENTS',
    'forceLayout3d',
    'graph3d',
    'graph3dAttributes',
    'layeredLayout3d',
    'tracesGraph3d',
  ]);
});
