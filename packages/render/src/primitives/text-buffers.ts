import type { BufferGeometry } from 'three';

/**
 * Troika 0.52 replaces a resized glyph attribute, then disposes the geometry. Three's
 * disposal handler can only free attributes still attached to it, so the replaced GPU
 * buffer is lost. Dispose before replacement while the old attributes are reachable.
 * Same-length updates still reuse their attribute and need no disposal.
 */
export function releaseReplacedTextBuffers(geometry: BufferGeometry | undefined): void {
  if (!geometry) return;
  const setAttribute = geometry.setAttribute;
  const deleteAttribute = geometry.deleteAttribute;
  geometry.setAttribute = function (name, attribute) {
    const old = this.getAttribute(name);
    if (old && old !== attribute) this.dispose();
    return setAttribute.call(this, name, attribute);
  };
  geometry.deleteAttribute = function (name) {
    if (this.getAttribute(name)) this.dispose();
    return deleteAttribute.call(this, name);
  };
}
