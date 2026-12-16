import type { EvalTask } from './tasks.ts';
import { traceFixture } from './trace-fixture.ts';

const workspace = {
  name: 'workspace_allocations',
  columns: {
    title: ['Office', 'Engineering', 'Support', 'Platform', 'Applications'],
    parent: ['', 'Office', 'Office', 'Engineering', 'Engineering'],
    square_meters: [100, 50, 20, 28, 16],
    occupancy: [0.8, 0.9, 0.55, 0.97, 0.84],
  },
};
const workspaceColumns = { labels: 'title', parents: 'parent', values: 'square_meters' };
const subscriptions = {
  name: 'subscriber_plans',
  columns: {
    tier: ['Individual', 'Team', 'Enterprise'],
    accounts: [78, 45, 12],
    offset: [0, 0.12, 0],
  },
};
const subscriptionColumns = { labels: 'tier', values: 'accounts' };
const repair = {
  name: 'repair_workflow',
  columns: {
    node: ['Intake', 'Screen', 'Repair', 'Reuse', 'Recycle'],
    source: [0, 1, 1, 2, 2],
    target: [1, 2, 4, 3, 4],
    units: [74, 39, 35, 30, 9],
    x: [0.05, 0.26, 0.56, 0.92, 0.91],
    y: [0.52, 0.51, 0.4, 0.25, 0.71],
    route_color: ['#4666aa', '#39966c', '#8866aa', '#39966c', '#8866aa'],
  },
};
const flowColumns = {
  'node.label': 'node',
  'link.source': 'source',
  'link.target': 'target',
  'link.value': 'units',
};
const nodeOrder = 'Node IDs 0–4 follow the node column’s order.';
const inventory = {
  name: 'branch_inventory',
  columns: {
    branch: ['North', 'West', 'Central', 'South'],
    assets: [59, 37, 73, 44],
    failure_percent: [1.5, 3.2, 0.8, 2.4],
    row_color: ['#f5f7ff', '#edf1fd', '#f5f7ff', '#edf1fd'],
  },
};
const tableColumns = {
  'cells.values.0': 'branch',
  'cells.values.1': 'assets',
  'cells.values.2': 'failure_percent',
};
const header = { values: ['Branch', 'Assets', 'Failure rate (%)'] };
const tableHeading =
  'Use columns in the order Branch, Assets, Failure rate (%), with those headings.';

export const HIERARCHY_AND_TABLE_TASKS: readonly EvalTask[] = [
  traceFixture({
    id: 'sunburst-office-remainder',
    family: 'pie',
    request:
      'Show workspace area as a sunburst. Each listed area is additional to its child areas.',
    dataset: workspace,
    type: 'sunburst',
    columns: workspaceColumns,
    trace: { branchvalues: 'remainder' },
  }),
  traceFixture({
    id: 'sunburst-office-two-levels',
    family: 'pie',
    request: 'Make a sunburst of workspace allocations showing at most two hierarchy levels.',
    dataset: workspace,
    type: 'sunburst',
    columns: workspaceColumns,
    trace: { maxdepth: 2 },
  }),
  traceFixture({
    id: 'sunburst-office-radial-text',
    family: 'pie',
    request:
      'Show the workspace hierarchy in a sunburst rotated 40 degrees, with radial labels inside the sectors.',
    dataset: workspace,
    type: 'sunburst',
    columns: workspaceColumns,
    trace: { rotation: 40, insidetextorientation: 'radial' },
  }),
  traceFixture({
    id: 'treemap-office-binary-padding',
    family: 'pie',
    request:
      'Give workspace allocations a treemap with binary tile packing and four pixels between sibling tiles.',
    dataset: workspace,
    type: 'treemap',
    columns: workspaceColumns,
    trace: { tiling: { packing: 'binary', pad: 4 } },
  }),
  traceFixture({
    id: 'treemap-office-hidden-pathbar',
    family: 'pie',
    request:
      'Draw a workspace treemap with alternating slice-dice packing. Hide its drill-down path bar.',
    dataset: workspace,
    type: 'treemap',
    columns: workspaceColumns,
    trace: { tiling: { packing: 'slice-dice' }, pathbar: { visible: false } },
  }),
  traceFixture({
    id: 'treemap-office-occupancy-color',
    family: 'pie',
    request:
      'Size the workspace treemap by allocated square meters and use occupancy as the tile color, on Viridis.',
    dataset: workspace,
    type: 'treemap',
    columns: { ...workspaceColumns, 'marker.colors': 'occupancy' },
    trace: { marker: { colorscale: 'Viridis' } },
  }),
  traceFixture({
    id: 'treemap-office-raised-tiles',
    family: 'pie',
    request: 'Show office space as a treemap with 24 pixels of depth and 25 degrees of tilt.',
    dataset: workspace,
    type: 'treemap',
    columns: workspaceColumns,
    trace: { depth: 24, tilt: 25 },
  }),
  traceFixture({
    id: 'icicle-office-bottom-up',
    family: 'pie',
    request:
      'Use an icicle for workspace with vertical levels, flipped so the root is at the bottom.',
    dataset: workspace,
    type: 'icicle',
    columns: workspaceColumns,
    trace: { tiling: { orientation: 'v', flip: 'y' } },
  }),
  traceFixture({
    id: 'icicle-office-input-order',
    family: 'pie',
    request:
      'Make an office icicle. Preserve input order within each level and give its root the color #506680.',
    dataset: workspace,
    type: 'icicle',
    columns: workspaceColumns,
    trace: { sort: false, root: { color: '#506680' } },
  }),
  traceFixture({
    id: 'pie-subscriptions-pulled-tier',
    family: 'pie',
    request:
      'Make a pie of subscriber tiers. Pull slices outward by the per-tier amounts in the offset column.',
    dataset: subscriptions,
    type: 'pie',
    columns: { ...subscriptionColumns, pull: 'offset' },
  }),
  traceFixture({
    id: 'pie-subscriptions-counterclockwise',
    family: 'pie',
    request:
      'Draw subscriber tiers counterclockwise with a rotation of 45 degrees. Preserve their input order.',
    dataset: subscriptions,
    type: 'pie',
    columns: subscriptionColumns,
    trace: { direction: 'counterclockwise', rotation: 45, sort: false },
  }),
  traceFixture({
    id: 'donut-subscriptions-right-panel',
    family: 'pie',
    request:
      'Make a subscriber donut with a hole fraction of 0.55, in the right half of the figure’s x domain.',
    dataset: subscriptions,
    type: 'pie',
    columns: subscriptionColumns,
    trace: { hole: 0.55, domain: { x: [0.5, 1] } },
  }),
  traceFixture({
    id: 'sankey-repair-vertical-flow',
    family: 'flow',
    request: `Show device flow through repair as a vertical Sankey diagram. ${nodeOrder}`,
    dataset: repair,
    type: 'sankey',
    columns: flowColumns,
    trace: { orientation: 'v' },
  }),
  traceFixture({
    id: 'sankey-repair-fixed-positions',
    family: 'flow',
    request: `Fix the repair Sankey nodes at the supplied x and y positions. ${nodeOrder}`,
    dataset: repair,
    type: 'sankey',
    columns: { ...flowColumns, 'node.x': 'x', 'node.y': 'y' },
    trace: { arrangement: 'fixed' },
  }),
  traceFixture({
    id: 'sankey-repair-route-colors',
    family: 'flow',
    request: `Color the repair Sankey links by route_color from the table. ${nodeOrder}`,
    dataset: repair,
    type: 'sankey',
    columns: { ...flowColumns, 'link.color': 'route_color' },
  }),
  traceFixture({
    id: 'sankey-repair-node-spacing',
    family: 'flow',
    request: `Make the repair Sankey with 18-pixel nodes and 22 pixels of padding between nodes. ${nodeOrder}`,
    dataset: repair,
    type: 'sankey',
    columns: flowColumns,
    trace: { node: { thickness: 18, pad: 22 } },
  }),
  traceFixture({
    id: 'sankey-repair-arrowheads',
    family: 'flow',
    request: `Show repair flow with 12-pixel arrowheads on the Sankey links. ${nodeOrder}`,
    dataset: repair,
    type: 'sankey',
    columns: flowColumns,
    trace: { link: { arrowlen: 12 } },
  }),
  traceFixture({
    id: 'table-inventory-compact-height',
    family: 'table',
    request: `Make an inventory table with a 26-pixel header and 18-pixel body rows. ${tableHeading}`,
    dataset: inventory,
    type: 'table',
    columns: tableColumns,
    trace: { header: { ...header, height: 26 }, cells: { height: 18 } },
  }),
  traceFixture({
    id: 'table-inventory-number-alignment',
    family: 'table',
    request: `Present the inventory as a table. Align branch names left and numeric cells right. ${tableHeading}`,
    dataset: inventory,
    type: 'table',
    columns: tableColumns,
    trace: { header, cells: { align: ['left', 'right', 'right'] } },
  }),
  traceFixture({
    id: 'table-inventory-reorder-columns',
    family: 'table',
    request: `Make an inventory table. Keep data in the input order Branch, Assets, Failure rate (%), with those headers. Reorder the display to put Assets first and Branch second.`,
    dataset: inventory,
    type: 'table',
    columns: tableColumns,
    trace: { header, columnorder: [1, 0, 2] },
  }),
  traceFixture({
    id: 'table-inventory-relative-widths',
    family: 'table',
    request: `Make an inventory table. Set relative widths of 3 for Branch, 1 for Assets, and 2 for Failure rate (%). ${tableHeading}`,
    dataset: inventory,
    type: 'table',
    columns: tableColumns,
    trace: { header, columnwidth: [3, 1, 2] },
  }),
  traceFixture({
    id: 'table-inventory-header-colors',
    family: 'table',
    request: `Present the inventory as a table. Set its header background to #24354b and header text to #ffffff. ${tableHeading}`,
    dataset: inventory,
    type: 'table',
    columns: tableColumns,
    trace: { header: { ...header, fill: { color: '#24354b' }, font: { color: '#ffffff' } } },
  }),
  traceFixture({
    id: 'table-inventory-number-format',
    family: 'table',
    request: `Make an inventory table. Format Assets as integers and Failure rate (%) to one decimal place, without rescaling the values. ${tableHeading}`,
    dataset: inventory,
    type: 'table',
    columns: tableColumns,
    trace: { header, cells: { format: ['', 'd', '.1f'] } },
  }),
  traceFixture({
    id: 'table-inventory-branch-stripes',
    family: 'table',
    request: `Show the inventory as a table. Color the Branch cells using row_color and leave the other columns white. ${tableHeading}`,
    dataset: inventory,
    type: 'table',
    columns: { ...tableColumns, 'cells.fill.color.0': 'row_color' },
    trace: { header, cells: { fill: { color: [[], '#ffffff', '#ffffff'] } } },
  }),
];
