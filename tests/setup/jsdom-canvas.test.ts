// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';

it('reports no canvas context in jsdom without logging a warning', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    const canvas = document.createElement('canvas');
    expect(canvas.getContext('2d')).toBeNull();
    expect(canvas.getContext('webgl2')).toBeNull();
    expect(error).not.toHaveBeenCalled();
  } finally {
    error.mockRestore();
  }
});
