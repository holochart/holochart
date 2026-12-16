import type { Chart } from '@mk7s/holochart';

/**
 * A visible transcript of what screen readers are told about some charts: each chart's
 * `describe()` (accessible name, chart type, axes, one line per trace and the generated overview),
 * in a `<details>` the showcase demos put under their charts. While open it refreshes every
 * `refreshMs`, so live charts show what a screen reader would hear now.
 *
 * Data tables are left out (they can hold millions of rows); their captions are listed instead.
 */
export interface TranscriptEntry {
  /** Heading for this chart in the transcript. */
  readonly label: string;
  readonly chart: Chart;
}

export interface Transcript {
  /** Rebuild now (also done on open and every `refreshMs` while open). */
  refresh(): Promise<void>;
  dispose(): void;
}

export function transcript(
  parent: HTMLElement,
  entries: () => readonly TranscriptEntry[],
  options: { id?: string; refreshMs?: number; summary?: string } = {},
): Transcript {
  const doc = parent.ownerDocument;
  const details = doc.createElement('details');
  details.className = 'hc-transcript';
  details.id = options.id ?? 'transcript';
  details.style.cssText =
    'margin-top:10px;font:13px/1.5 system-ui,sans-serif;border:1px solid rgba(127,127,127,.35);' +
    'border-radius:6px;padding:6px 10px';
  const summary = doc.createElement('summary');
  summary.style.cursor = 'pointer';
  summary.textContent = options.summary ?? 'Screen-reader transcript: what describe() says';
  const body = doc.createElement('div');
  body.style.cssText = 'max-height:360px;overflow:auto';
  details.append(summary, body);
  parent.appendChild(details);

  let busy = false;
  const refresh = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      const sections: HTMLElement[] = [];
      for (const { label, chart } of entries()) {
        const d = await chart.describe().catch(() => undefined);
        const section = doc.createElement('section');
        const h = doc.createElement('h4');
        h.style.margin = '8px 0 2px';
        h.textContent = label;
        section.appendChild(h);
        const lines = d
          ? [
              d.label,
              d.summary,
              ...d.axes,
              ...d.traces,
              d.overview,
              ...d.tables.map((t) => `Data table: ${t.caption}.`),
            ].filter((line) => line.trim() !== '')
          : ['(not drawn yet)'];
        const list = doc.createElement('ul');
        list.style.cssText = 'margin:0;padding-left:18px';
        for (const line of lines) {
          const li = doc.createElement('li');
          li.textContent = line;
          list.appendChild(li);
        }
        section.appendChild(list);
        sections.push(section);
      }
      body.replaceChildren(...sections);
    } finally {
      busy = false;
    }
  };

  const onToggle = (): void => {
    if (details.open) void refresh();
  };
  details.addEventListener('toggle', onToggle);
  const timer = setInterval(() => {
    if (details.open) void refresh();
  }, options.refreshMs ?? 3000);

  return {
    refresh,
    dispose() {
      clearInterval(timer);
      details.removeEventListener('toggle', onToggle);
      details.remove();
    },
  };
}
