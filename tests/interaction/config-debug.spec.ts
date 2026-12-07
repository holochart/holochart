import { expect, test } from '@playwright/test';
import { callChart, openInteraction } from './helpers.ts';

test('config.debug loads diagnostics on demand, logs plans/timings and becomes quiet when disabled', async ({
  page,
}) => {
  const requests: string[] = [],
    logs: string[] = [];
  page.on('request', (request) => {
    if (/\/pipeline\/debug\.ts(?:\?|$)/.test(request.url())) requests.push(request.url());
  });
  page.on('console', (message) => {
    if (message.type() === 'debug') logs.push(message.text());
  });
  await openInteraction(page, '_dev/interaction-scatter');
  expect(requests).toEqual([]);
  expect(logs.filter((message) => message.startsWith('[holochart]'))).toEqual([]);
  await callChart(page, 'update', { config: { debug: true } });
  expect(requests.length).toBeGreaterThan(0);
  expect(logs.some((message) => message.startsWith('[holochart] pipeline plan'))).toBe(true);
  expect(logs.some((message) => message.startsWith('[holochart] pipeline timings'))).toBe(true);
  await callChart(page, 'restyle', { 'marker.color': 'purple' }, [0]);
  expect(logs.some((message) => message.includes('scatter.marker.color:'))).toBe(true);
  await callChart(page, 'update', { config: { debug: false } });
  logs.length = 0;
  await callChart(page, 'relayout', { 'xaxis.range': [0, 12] });
  expect(logs.filter((message) => message.startsWith('[holochart]'))).toEqual([]);
});
