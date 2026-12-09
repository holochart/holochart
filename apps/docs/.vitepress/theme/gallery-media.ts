import { withBase } from 'vitepress';
import { galleryMediaPath } from '../gallery-media-path.ts';

declare const __HOLOCHART_GALLERY_VERSION__: string | undefined;

export function galleryImageURL(path: string): string {
  return withBase(galleryMediaPath(path, __HOLOCHART_GALLERY_VERSION__));
}
