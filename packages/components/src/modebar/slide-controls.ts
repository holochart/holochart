import type { Chart } from '@mk7s/holochart-runtime';
import { copySlideWithFeedback, type SlideLook } from './slide-clipboard.ts';

/** Shared export selector stays outside the classic entry and the link codec. */
export function mountSlideControls(chart: Chart, parent: HTMLElement) {
  const doc = parent.ownerDocument;
  const options = doc.createElement('details');
  const summary = doc.createElement('summary');
  summary.textContent = 'Export options';
  options.append(summary);
  function choice(name: string, choices: [string, string][]) {
    const label = doc.createElement('label');
    label.textContent = `${name} `;
    const select = doc.createElement('select');
    for (const [value, text] of choices) {
      const option = doc.createElement('option');
      option.textContent = text;
      option.value = value;
      select.append(option);
    }
    label.append(select);
    options.append(label);
    return select;
  }
  const profile = choice('Export preset', [
    ['', 'Current chart'],
    ['slide-16:9', 'Slides 16:9 (1920 × 1080)'],
    ['slide-4:3', 'Slides 4:3 (1440 × 1080)'],
  ]);
  const projection = choice('Projection text', [
    ['standard', 'Standard (24 px)'],
    ['large', 'Large (32 px)'],
  ]);
  const note = doc.createElement('p');
  note.textContent =
    'Current chart keeps the size and look for PNG and SVG downloads. PowerPoint defaults to a 16:9 slide.';
  options.append(note);
  projection.disabled = true;
  profile.addEventListener('change', () => {
    projection.disabled = !profile.value;
  });
  function look(): SlideLook {
    return profile.value
      ? {
          preset: profile.value as SlideLook['preset'],
          projection: projection.value as SlideLook['projection'],
        }
      : {};
  }
  const status = doc.createElement('p');
  status.setAttribute('role', 'status');
  const row = doc.createElement('div');
  row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
  const button = (label: string, action: () => void) => {
    const el = doc.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.addEventListener('click', action);
    row.append(el);
    return el;
  };
  const copy = button('Copy for slides', () => void copySlide(false));
  const retry = button('Copy slide as PNG only', () => void copySlide(true));
  retry.hidden = true;
  async function copySlide(pngOnly: boolean) {
    copy.disabled = retry.disabled = true;
    status.textContent = 'Preparing slide images…';
    const result = await copySlideWithFeedback(
      doc,
      (input) => chart.toImage(input),
      pngOnly,
      look(),
    );
    status.textContent = result.message;
    retry.hidden = !result.retry;
    copy.disabled = retry.disabled = false;
  }
  for (const [format, label] of [
    ['png', 'PNG'],
    ['svg', 'SVG'],
    ['pptx', 'PowerPoint'],
  ] as const) {
    button(`Download ${label}`, () => {
      void chart.downloadImage({ ...look(), format }).catch(() => {
        status.textContent = `Could not download ${label}.`;
      });
    });
  }
  parent.append(options, row, status);
}
