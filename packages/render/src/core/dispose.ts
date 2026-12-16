/** Continue releasing GPU resources when one disposer fails. */
export function disposeSafely(step: () => void): void {
  try {
    step();
  } catch (error) {
    console.warn('[holochart] disposing GPU resources failed:', error);
  }
}
