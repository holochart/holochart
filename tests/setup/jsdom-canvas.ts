// jsdom has no canvas backing store in this workspace. Its default getContext returns null
// anyway, but prints an unimplemented warning. Keep the same fallback without the noise.
if (
  typeof HTMLCanvasElement !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  navigator.userAgent.includes('jsdom/')
) {
  HTMLCanvasElement.prototype.getContext = () => null;
}
