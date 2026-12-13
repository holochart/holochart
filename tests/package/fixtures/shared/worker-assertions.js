/** The installed-package expectations shared by the Playwright and Vitest fixtures. */
export function expectWorkerResults(report, expect) {
  expect(report.rows.map((row) => row.type)).toEqual([
    'scatter',
    'histogram2d',
    'histogram2dcontour',
    'contour',
    'isosurface',
    'volume',
    'volume-raymarch',
    'streamtube',
    'graph-force',
  ]);
  expect(report.rows.filter((row) => !row.equal || !row.attached)).toEqual([]);
  expect(report.rows.filter((row) => row.comparison === 'png')).toHaveLength(8);
  expect(report.rows.find((row) => row.type === 'graph-force')?.comparison).toBe('position-bytes');
  expect(report.graphDefault).toEqual({
    small: { mode: 'auto', jobs: 0 },
    large: { mode: 'auto', jobs: 1 },
    disabled: { mode: false, jobs: 0 },
  });
  // Require completed jobs from all four worker transports.
  expect(report.completed).toEqual(
    expect.arrayContaining([
      'scatter-spatial',
      'histogram2d',
      'contour-field',
      'contour-grid',
      'iso',
      'streamtube',
      'graph:force',
    ]),
  );
  expect(report.warnings.filter((message) => /worker|fallback/i.test(message))).toEqual([]);
}
