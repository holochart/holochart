import { median } from '../load/report.ts';

export const auditKeys = [
  'largest-contentful-paint',
  'total-blocking-time',
  'cumulative-layout-shift',
] as const;
export interface DocsSample {
  page: string;
  lcp: number;
  tbt: number;
  cls: number;
  /** Null means all scripted interactions were below Event Timing's 16 ms threshold. */
  inp: number | null;
  interactionCount: number;
}

export function summary(samples: DocsSample[], browser: string): string {
  const lines = [
    '### Docs Web Vitals (PL-M3)',
    '',
    `Navigation from Lighthouse desktop, plus three scripted interactions in Chromium ${browser} (SwiftShader).`,
    'The line and dashboard tests click the live chart. The playground clicks Run figure.',
    'INP here describes only the scripted interaction, not real-user INP. LCP and TBT are in milliseconds.',
    '',
    '| Page | Runs | LCP (median) | TBT (median) | CLS (max) | Scripted INP (worst) |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const page of new Set(samples.map((sample) => sample.page))) {
    const values = samples.filter((sample) => sample.page === page);
    const timings = values.flatMap((sample) => (sample.inp === null ? [] : [sample.inp]));
    lines.push(
      `| ${page} | ${values.length} | ${Math.round(median(values.map((sample) => sample.lcp)))} | ${Math.round(median(values.map((sample) => sample.tbt)))} | ${Math.max(...values.map((sample) => sample.cls)).toFixed(3)} | ${timings.length ? Math.max(...timings) + ' ms' : '<16 ms'} |`,
    );
  }
  return lines.join('\n') + '\n';
}
