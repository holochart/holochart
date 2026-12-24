import type { FigureInput } from '@mk7s/holochart-core';
import { createShareLink, createSharePayload } from '@mk7s/holochart-core/share';
import info from '../package.json' with { type: 'json' };
import { expandFigure } from './agent.ts';
import { figureJson, type FigureJson } from './figure.ts';

export const DEFAULT_SHARE_VIEWER = 'https://mk7s.dev/holochart/v/';

/** Produce a local-only fragment URL using the same wire format as the browser. */
export async function shareLink(
  figure: FigureJson,
  viewer = DEFAULT_SHARE_VIEWER,
): Promise<string> {
  const payload = createSharePayload(
    JSON.parse(figureJson(await expandFigure(figure))) as FigureInput,
    {
      holochart: info.version,
    },
  );
  const link = await createShareLink(payload, viewer);
  if (link.kind !== 'link')
    throw new RangeError(
      'This chart is too large for a private link. Use the playground to publish it or export an image.',
    );
  return link.url;
}
