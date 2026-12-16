import { readFileSync } from 'node:fs';
import { argv } from 'node:process';
import { pathToFileURL } from 'node:url';

const metrics = ['lines', 'functions', 'branches', 'statements'];

export function coverageJobSummary(report) {
  const groups = new Map();
  for (const [file, entry] of Object.entries(report)) {
    const name = /(?:^|\/)packages\/([^/]+)\/src\//.exec(file.replaceAll('\\', '/'))?.[1];
    if (!name) continue;
    const totals = groups.get(name) ?? metrics.map(() => [0, 0]);
    metrics.forEach((metric, index) => {
      totals[index][0] += entry[metric].covered;
      totals[index][1] += entry[metric].total;
    });
    groups.set(name, totals);
  }
  const format = (packageName, totals) =>
    `| ${packageName} | ${totals.map(([covered, total]) => (total ? `${((100 * covered) / total).toFixed(2)}%` : '—')).join(' | ')} |`;
  return [
    '### Unit coverage',
    '',
    '| Package | Lines | Functions | Branches | Statements |',
    '| --- | ---: | ---: | ---: | ---: |',
    format(
      'Workspace',
      metrics.map((key) => [report.total[key].covered, report.total[key].total]),
    ),
    ...[...groups]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, totals]) => format(name, totals)),
    '',
  ].join('\n');
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const report = JSON.parse(readFileSync(argv[2] ?? 'coverage/coverage-summary.json', 'utf8'));
  console.log(coverageJobSummary(report));
}
