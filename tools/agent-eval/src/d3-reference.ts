import type { EvalTask } from './tasks.ts';

/** Reference programs for the SVG comparison tasks. */
export function d3Reference(task: EvalTask): string {
  const columns = JSON.stringify(task.dataset.columns);
  const svg =
    'const svg = d3.select("#chart").append("svg").attr("width", 720).attr("height", 420);';
  if (task.family === 'scatter') {
    return [
      svg,
      `const { distance, concentration, uncertainty } = ${columns};`,
      'const x = d3.scaleLinear(d3.extent(distance), [70, 680]);',
      'const y = d3.scaleLinear([4, 20], [355, 30]);',
      'svg.append("g").attr("transform", "translate(0,355)").call(d3.axisBottom(x));',
      'svg.append("g").attr("transform", "translate(70,0)").call(d3.axisLeft(y));',
      'svg.selectAll("line.error").data(concentration).join("line").attr("data-mark", "error")',
      '  .attr("x1", (_, i) => x(distance[i])).attr("x2", (_, i) => x(distance[i]))',
      '  .attr("y1", (value, i) => y(value + uncertainty[i]))',
      '  .attr("y2", (value, i) => y(value - uncertainty[i])).attr("stroke", "#397090");',
      'svg.selectAll("circle").data(concentration).join("circle").attr("data-mark", "point")',
      '  .attr("cx", (_, i) => x(distance[i])).attr("cy", y).attr("r", 4).attr("fill", "#397090");',
    ].join('\n');
  }
  if (task.id === 'bar-queue-horizontal-legend') {
    return [
      svg,
      `const { queue, jobs } = ${columns};`,
      'const x = d3.scaleBand(queue, [70, 680]).padding(0.3);',
      'const y = d3.scaleLinear([0, d3.max(jobs)], [355, 50]);',
      'svg.append("g").attr("transform", "translate(0,355)").call(d3.axisBottom(x));',
      'svg.append("g").attr("transform", "translate(70,0)").call(d3.axisLeft(y));',
      'svg.selectAll("rect.bar").data(queue).join("rect").attr("data-mark", "bar")',
      '  .attr("x", x).attr("y", (_, i) => y(jobs[i])).attr("width", x.bandwidth())',
      '  .attr("height", (_, i) => y(0) - y(jobs[i])).attr("fill", "#397090");',
      'const legend = svg.append("g").attr("transform", "translate(70,23)");',
      'legend.append("text").text("Job state");',
      'legend.append("rect").attr("data-mark", "legend-key").attr("x", 100).attr("y", -11)',
      '  .attr("width", 10).attr("height", 10).attr("fill", "#397090");',
      'legend.append("text").attr("x", 116).text("Waiting");',
    ].join('\n');
  }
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
