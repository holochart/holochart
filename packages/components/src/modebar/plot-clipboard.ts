/** Write the item from the click handler so the activation lasts through the render. */
export async function copyChartPng(doc: Document, draw: () => Promise<string>): Promise<void> {
  const view = doc.defaultView;
  if (!view?.navigator.clipboard?.write || !view.ClipboardItem) {
    throw new Error('The image clipboard is not available.');
  }
  const type = 'image/png';
  const image = draw().then((url) => {
    const prefix = 'data:image/png;base64,';
    if (!url.startsWith(prefix)) throw new Error('Expected a PNG export.');
    const bytes = Uint8Array.from(view.atob(url.slice(prefix.length)), (c) => c.charCodeAt(0));
    return new Blob([bytes], { type });
  });
  // A browser may reject the write without reading the item promise.
  void image.catch(() => {});
  await Promise.all([
    view.navigator.clipboard.write([new view.ClipboardItem({ [type]: image })]),
    image,
  ]);
}
