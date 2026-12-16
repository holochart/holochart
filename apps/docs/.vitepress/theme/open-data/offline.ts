import { withBase } from 'vitepress';

/** Enable offline reuse of this page and its site assets after an online visit. */
export async function cacheOpenPage(): Promise<void> {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  try {
    const { serviceWorker } = navigator;
    await serviceWorker.register(withBase('/open/offline.js'));
    const { active } = await serviceWorker.ready;
    const startup = Array.from(
      document.head.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(
        'script[src],link[rel="modulepreload"],link[rel="preload"],link[rel="stylesheet"]',
      ),
      (element) => ('src' in element ? element.src : element.href),
    );
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const urls = resources
      .filter(({ initiatorType }) => ['script', 'link', 'css'].includes(initiatorType))
      .map(({ name }) => name);
    active?.postMessage({ type: 'save-open-page', urls: [...startup, ...urls] });
  } catch {
    // Opening files online works even when browser storage is unavailable.
  }
}
