/** Receive one structured-clone from the chart's tab. This does not contact the share service. */
export function receivePlaygroundTransfer(
  host: Window,
  id: string,
  origin: string | null,
): Promise<unknown> {
  const unavailable = () =>
    new Error(
      'The chart could not reach this tab. Paste its figure JSON into the playground instead.',
    );
  const opener = host.opener as Window | null;
  if (!opener || !origin || !/^[a-f0-9-]{36}$/.test(id)) return Promise.reject(unavailable());
  try {
    const url = new URL(origin);
    if (url.origin !== origin || !/^https?:$/.test(url.protocol))
      return Promise.reject(unavailable());
  } catch {
    return Promise.reject(unavailable());
  }
  return new Promise((resolve, reject) => {
    const finish = () => {
      host.clearTimeout(timer);
      host.removeEventListener('message', receive);
      host.opener = null;
    };
    const receive = (event: MessageEvent) => {
      if (event.source !== opener || event.origin !== origin || event.data?.sharedFigure !== id)
        return;
      finish();
      resolve(event.data.payload);
    };
    const timer = host.setTimeout(() => {
      finish();
      reject(unavailable());
    }, 8_000);
    host.addEventListener('message', receive);
    opener.postMessage({ ready: id }, origin);
  });
}
