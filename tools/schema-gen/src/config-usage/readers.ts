/** Reviewed config consumers. Witnesses must be executable AST reads, not comments or declarations. */
export interface ReadWitness {
  file: string;
  read?: string;
  call?: { name: string; argument?: string; expression?: string };
}
const runtime = (file: string, read: string): ReadWitness => ({
  file: `packages/runtime/src/${file}.ts`,
  read,
});
const components = (file: string, read: string): ReadWitness => ({
  file: `packages/components/src/${file}.ts`,
  read,
});
const mount = (read: string) => runtime('pipeline/mount', `config.${read}`);
const defaults = (read: string): ReadWitness => ({
  file: 'packages/core/src/defaults/supply-defaults.ts',
  read: `fullConfig.${read}`,
});
const image = (read: string) => [
  components('modebar/actions', 'chart.fullConfig.toImageButtonOptions'),
  components('modebar/actions', `o.${read}`),
];
const edit = (file: string, argument: string): ReadWitness[] => [
  components('shared/editing', 'config.edits[key]'),
  {
    file: `packages/components/src/${file}.ts`,
    call: { name: 'editEnabled', argument },
  },
];

export const CONFIG_READERS: Readonly<Record<string, readonly ReadWitness[]>> = {
  responsive: [mount('responsive')],
  staticPlot: [mount('staticPlot')],
  displayModeBar: [components('modebar/modebar', 'config.displayModeBar')],
  shareable: [components('modebar/buttons', 'input.config.shareable')],
  modeBarButtonsToRemove: [components('modebar/buttons', 'input.config.modeBarButtonsToRemove')],
  modeBarButtonsToAdd: [components('modebar/buttons', 'input.config.modeBarButtonsToAdd')],
  scrollZoom: [runtime('fx/settings', 'config.scrollZoom')],
  topojsonURL: [
    { file: 'packages/traces-geo/src/geo/location-data.ts', read: 'chart.fullConfig.topojsonURL' },
  ],
  doubleClick: [runtime('fx/settings', 'config.doubleClick')],
  doubleClickDelay: [runtime('fx/settings', 'config.doubleClickDelay')],
  editable: [components('shared/editing', 'config.editable')],
  'edits.annotationPosition': edit('annotations/annotations', 'annotationPosition'),
  'edits.annotationTail': edit('annotations/annotations', 'annotationTail'),
  'edits.annotationText': edit('annotations/annotations', 'annotationText'),
  'edits.axisTitleText': edit('axes/axes', 'axisTitleText'),
  'edits.colorbarTitleText': edit('colorbar/colorbar', 'colorbarTitleText'),
  'edits.colorbarPosition': edit('colorbar/colorbar', 'colorbarPosition'),
  'edits.legendText': edit('legend/legend', 'legendText'),
  'edits.legendPosition': edit('legend/legend', 'legendPosition'),
  'edits.shapePosition': edit('shapes/view', 'shapePosition'),
  'edits.titleText': edit('title/title', 'titleText'),
  locale: [defaults('locale')],
  locales: [defaults('locales')],
  ariaLabel: [runtime('a11y/describe', 'input.fullConfig.ariaLabel')],
  'a11y.summaries': [runtime('pipeline/description', 'a11y.summaries')],
  'a11y.dataTable': [mount('a11y.dataTable')],
  'a11y.keyboard': [mount('a11y.keyboard')],
  'a11y.patterns': [defaults('a11y.patterns')],
  'a11y.reducedMotion': [defaults('a11y.reducedMotion')],
  'toImageButtonOptions.format': image('format'),
  'toImageButtonOptions.filename': image('filename'),
  'toImageButtonOptions.width': image('width'),
  'toImageButtonOptions.height': image('height'),
  'toImageButtonOptions.scale': image('scale'),
  pixelRatio: [mount('pixelRatio')],
  maxPixelRatio: [mount('maxPixelRatio')],
  antialias: [mount('antialias')],
  powerPreference: [mount('powerPreference')],
  sharedRenderer: [mount('sharedRenderer')],
  offscreen: [mount('offscreen')],
  worker: [runtime('pipeline/run', 'runtime.full.fullConfig.worker')],
  renderHover: [runtime('pipeline/interaction', 'runtime.figure.config.renderHover')],
  strict: [defaults('strict')],
  untrusted: [runtime('pipeline/run', 'figure.config.untrusted')],
  allowedOrigins: [
    { file: 'packages/core/src/untrusted/untrusted.ts', read: 'config.allowedOrigins' },
  ],
  debug: [
    runtime('pipeline/update-plan', 'config.debug'),
    {
      file: 'packages/runtime/src/pipeline/run.ts',
      call: { name: 'debugEnabled', expression: 'runtime.figure.config' },
    },
  ],
};
