/**
 * Accessible description of a `decisiontree` (ADR-030): the number of nodes and of levels, the
 * count of each status, and a table with one row per node (id, parent, status, the condition that
 * leads to it and its body). The cards themselves are DOM with tree semantics, so this is the
 * chart-level summary and the data table.
 */
import {
  accessibleText,
  countText,
  listText,
  traceNameText,
  type DescribeContext,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import type { DecisionTreeCalc } from './calc.ts';

export function describeDecisionTree(ctx: DescribeContext<DecisionTreeCalc>): TraceDescription {
  const { trace, calc } = ctx;
  const name = traceNameText(trace.name, ctx.index);
  const nodes = calc.nodes;
  const counts = new Map<string, number>();
  let levels = 0;
  for (const node of nodes) {
    levels = Math.max(levels, node.depth + 1);
    if (node.status) counts.set(node.status, (counts.get(node.status) ?? 0) + 1);
  }
  const statuses = [...counts].map(([status, count]) => `${count} ${accessibleText(status)}`);
  const sentences = [
    `Decision tree "${name}": ${countText(nodes.length, 'node')} on ${countText(levels, 'level')}${
      statuses.length > 0 ? `: ${listText(statuses)}` : ''
    }.`,
    ...(calc.dropped > 0
      ? [`${countText(calc.dropped, 'parent link')} left out: a node named itself or a cycle.`]
      : []),
  ];
  const row = (i: number): string[] => {
    const node = nodes[i]!;
    const parent = node.parent >= 0 ? nodes[node.parent]!.label : '';
    return [
      accessibleText(node.label),
      accessibleText(parent),
      accessibleText(node.status),
      accessibleText(node.edgeLabel),
      accessibleText(node.text),
    ];
  };
  const rows: string[][] = [];
  for (let i = 0; i < Math.min(nodes.length, ctx.maxRows); i++) rows.push(row(i));
  return {
    kind: 'decision tree',
    summary: sentences.join(' '),
    table: {
      caption: name,
      columns: ['Node', 'Parent', 'Status', 'Condition', 'Text'],
      rows,
      total: nodes.length,
      row,
    },
  };
}
