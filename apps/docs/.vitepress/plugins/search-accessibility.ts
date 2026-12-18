const BUTTON = '/vitepress/dist/client/theme-default/components/VPNavBarSearchButton.vue';
const KEYS = 'class="DocSearch-Button-Keys"';
const ARIA_LABEL = ` :aria-label="translate('button.buttonAriaLabel')"`;

/**
 * VitePress's search button shows "Search" and a shortcut hint (Ctrl K) under the label "Search".
 * Hide the decorative hint from assistive technology and drop the `aria-label`: the button is then
 * named by its visible text, "Search", and the label can no longer differ from what is shown (axe
 * 4.14 reports `label-content-name-mismatch` for the hint). Below 768 px the button shows only its
 * icon; `custom.css` keeps the text there for assistive technology.
 */
export function searchAccessibilityPlugin() {
  return {
    name: 'holochart-search-accessibility',
    enforce: 'pre' as const,
    transform(source: string, id: string) {
      if (!id.replaceAll('\\', '/').endsWith(BUTTON)) return null;
      return transformSearchButton(source);
    },
  };
}

/** The button's source with the hint hidden and the `aria-label` dropped; null if it changed. */
export function transformSearchButton(source: string): string | null {
  if (!source.includes(KEYS) || !source.includes(ARIA_LABEL)) return null;
  return source.replace(KEYS, `${KEYS} aria-hidden="true"`).replace(ARIA_LABEL, '');
}
