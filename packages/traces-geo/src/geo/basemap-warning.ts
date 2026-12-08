// The view and the location pass can await the same load. The options may differ by whether
// they need extras, but a failed topology request is still the same underlying error.
const warned = new WeakSet<object>();

export function warnMissingBasemap(resolution: number, error: unknown): void {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  if (typeof cause === 'object' && cause !== null) {
    if (warned.has(cause)) return;
    warned.add(cause);
  }
  console.warn(
    `[holochart] the 1:${resolution}m basemap could not be loaded; ` +
      'its layers and traces located by its features are not drawn.',
    error,
  );
}
