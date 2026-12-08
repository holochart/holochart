/** Hide the decorative shortcut hint from the VitePress button's accessible label text. */
export function searchAccessibilityPlugin() {
  return {
    name: 'holochart-search-accessibility',
    enforce: 'pre' as const,
    transform(source: string, id: string) {
      if (
        !id
          .replaceAll('\\', '/')
          .endsWith('/vitepress/dist/client/theme-default/components/VPNavBarSearchButton.vue')
      )
        return null;
      const keys = 'class="DocSearch-Button-Keys"';
      if (!source.includes(keys)) return null;
      return source.replace(keys, `${keys} aria-hidden="true"`);
    },
  };
}
