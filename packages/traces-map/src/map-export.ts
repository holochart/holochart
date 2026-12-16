import type { ViewportRect } from '@mk7s/holochart-render';

export function paintAttribution(
  g: CanvasRenderingContext2D,
  rect: ViewportRect,
  element: HTMLElement,
) {
  const control = element.querySelector('.maplibregl-ctrl-attrib-inner');
  const text = control?.textContent?.replace(/\s+/g, ' ').trim();
  if (!text) return;

  const padding = 4;
  const lineHeight = 13;
  const maxWidth = Math.max(1, rect.width - padding * 2);
  g.font = '11px sans-serif';
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const combined = line ? line + ' ' + word : word;
    if (line && g.measureText(combined).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = combined;
  }
  lines.push(line);

  const width = Math.min(maxWidth, Math.max(...lines.map((part) => g.measureText(part).width)));
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  const top = bottom - lines.length * lineHeight - padding;
  g.fillStyle = 'rgba(255,255,255,0.88)';
  g.fillRect(right - width - padding * 2, top, width + padding * 2, bottom - top);
  g.fillStyle = '#333';
  g.textAlign = 'right';
  g.textBaseline = 'top';
  for (let i = 0; i < lines.length; i++) {
    g.fillText(lines[i]!, right - padding, top + 2 + i * lineHeight, maxWidth);
  }
}
