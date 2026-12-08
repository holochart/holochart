(() => {
  const root = document.getElementById('embed');
  const chart = document.getElementById('chart');
  if (!root || !chart || !root.dataset.viewer) return;
  const viewer = new URL(root.dataset.viewer, location.origin);
  if (viewer.origin !== location.origin) return;
  const iframe = document.createElement('iframe');
  iframe.title = 'Interactive Holochart';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.src = viewer.href;
  // Chromium may not propagate the embedding element's used color-scheme across origins.
  // A host may send a hint, but it can only select the two presentation modes.
  let hinted;
  function sendTheme() {
    if (hinted)
      iframe.contentWindow?.postMessage(
        { type: 'holochart:color-scheme', scheme: hinted },
        viewer.origin,
      );
  }
  window.addEventListener('message', (event) => {
    if (
      window.parent === window ||
      event.source !== window.parent ||
      event.data?.type !== 'holochart:color-scheme'
    )
      return;
    const scheme = event.data.scheme;
    if (scheme === 'light' || scheme === 'dark') {
      hinted = scheme;
      sendTheme();
    }
  });
  iframe.addEventListener('load', sendTheme);
  function resize() {
    if (window.parent !== window)
      window.parent.postMessage(
        {
          type: 'holochart:resize',
          version: 1,
          height: Number(root.dataset.height),
        },
        '*',
      );
  }
  window.addEventListener('message', (event) => {
    if (
      event.origin !== viewer.origin ||
      event.source !== iframe.contentWindow ||
      event.data?.type !== 'holochart:viewer-ready'
    )
      return;
    if (!root.hasAttribute('data-live')) performance.mark('holochart:embed-first-draw');
    root.dataset.live = '';
    sendTheme();
    iframe.removeAttribute('aria-hidden');
    resize();
  });
  chart.appendChild(iframe);
  resize();
})();
