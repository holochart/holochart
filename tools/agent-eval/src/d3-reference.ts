import type { EvalTask } from './tasks.ts';

/** Reference programs for the three SVG comparison tasks. */
export function d3Reference(task: EvalTask): string {
  const columns = JSON.stringify(task.dataset.columns);
  const svg =
    'const svg = d3.select("#chart").append("svg").attr("width", 720).attr("height", 420);';
  if (task.family === 'bar') {
    return [
      svg,
      `const { queue, jobs } = ${columns};`,
      'const x = d3.scaleLinear(d3.extent([0, ...jobs]), [90, 680]);',
      'const y = d3.scaleBand(["High", "Normal", "Low"], [30, 355]).padding(0.3);',
      'svg.append("g").attr("transform", "translate(0,355)").call(d3.axisBottom(x));',
      'svg.append("g").attr("transform", "translate(90,0)").call(d3.axisLeft(y));',
      'svg.selectAll("rect").data(queue).join("rect").attr("data-mark", "bar")',
      '  .attr("x", x(0)).attr("y", y).attr("height", y.bandwidth())',
      '  .attr("width", (_, i) => x(jobs[i]) - x(0)).attr("fill", "#397090");',
    ].join('\n');
  }
  const step = task.expect.properties?.['data.0.line.shape'] === 'hv';
  const curve = step ? 'd3.curveStepAfter' : 'd3.curveLinear';
  const dash = step ? '' : '.attr("stroke-dasharray", "12 8")';
  return [
    svg,
    `const { minute, percent } = ${columns};`,
    'const x = d3.scaleLinear(d3.extent(minute), [70, 680]);',
    'const y = d3.scaleLinear(d3.extent(percent), [355, 30]);',
    'svg.append("g").attr("transform", "translate(0,355)").call(d3.axisBottom(x));',
    'svg.append("g").attr("transform", "translate(70,0)").call(d3.axisLeft(y));',
    `const line = d3.line().x((_, i) => x(minute[i])).y(d => y(d)).curve(${curve});`,
    'svg.append("path").datum(percent).attr("data-mark", "line").attr("d", line)',
    `  .attr("fill", "none").attr("stroke", "#397090").attr("stroke-width", 4)${dash};`,
  ].join('\n');
}
