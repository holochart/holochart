/** Preserve the runtime's existing demand-load boundaries in every distribution format. @internal */
export interface A11yFeatures {
  readonly summarizeChart: typeof import('./summary.ts').summarizeChart;
  readonly traceFacts: typeof import('./insights.ts').traceFacts;
  readonly DataTableView: typeof import('./table-view.ts').DataTableView;
  readonly tableStyle: typeof import('./table-view.ts').tableStyle;
}

let supplied: A11yFeatures | undefined;

/** Used by hosts that inline the classic companion instead of making asset requests. @internal */
export function provideA11yFeatures(features: A11yFeatures): void {
  supplied = features;
}

export async function loadChartSummary() {
  return supplied ?? import('./summary.ts');
}

export async function loadTraceFacts() {
  return supplied ?? import('./insights.ts');
}

export async function loadDataTable() {
  return supplied ?? import('./table-view.ts');
}
