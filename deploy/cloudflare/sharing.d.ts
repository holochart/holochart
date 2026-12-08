export interface SharingEnv {
  DOCS_ORIGIN?: string;
  SHARING_ORIGIN?: string;
  SHARING_EDGE_KEY?: string;
  PUBLIC_ORIGIN?: string;
  EMBED_ORIGIN?: string;
}

export function serveHolochart(
  request: Request,
  env: SharingEnv,
  fetchImpl?: typeof fetch,
  edge?: { cache?: Pick<Cache, 'match' | 'put'>; waitUntil?: (task: Promise<unknown>) => void },
): Promise<Response>;
