import type { openChartShare } from './share-menu.ts';

let supplied: typeof openChartShare | undefined;

/** The classic notebook bundle installs its local companion without requesting a script. @internal */
export function provideShareMenu(open: typeof openChartShare) {
  supplied = open;
}

export async function loadShareMenu(_doc: Document): Promise<typeof openChartShare> {
  return supplied ?? (await import('./share-menu.ts')).openChartShare;
}
