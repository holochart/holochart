function hasFlag(mode: unknown, flag: string): boolean {
  return typeof mode === 'string' && mode.split('+').includes(flag);
}

/** Whether a defaulted `mode` draws markers / lines / text. */
export const hasMarkers3d = (mode: unknown): boolean => hasFlag(mode, 'markers');
export const hasLines3d = (mode: unknown): boolean => hasFlag(mode, 'lines');
export const hasText3d = (mode: unknown): boolean => hasFlag(mode, 'text');
