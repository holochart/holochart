import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

export function originArgument(input: string): string {
  const url = new URL(input);
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.href !== url.origin + '/'
  )
    throw new Error('Use a bare HTTPS origin, or a loopback HTTP origin for staging.');
  return url.origin;
}

export function authorizeEdge(headers: Headers, edgeKey: string, origins: readonly string[]) {
  const supplied = Buffer.from(headers.get('x-holochart-edge-key') ?? '');
  const key = Buffer.from(edgeKey);
  if (supplied.length !== key.length || !timingSafeEqual(supplied, key)) return undefined;
  const origin = headers.get('x-holochart-site');
  if (!origin || !origins.includes(origin)) return undefined;
  const ip = headers.get('x-holochart-client') ?? '';
  return { origin, client: isIP(ip) ? ip : 'edge' };
}
