/** Build and client agree on the URL without shipping an image-by-image lookup table. */
export function galleryMediaPath(path: string, version?: string): string {
  if (!/^\/?gallery\/(?:thumbs|posters)\/(?:[\w-]+\/)*[\w.-]+\.webp$/.test(path)) return path;
  const suffix = path.replace(/^\/?gallery\//, '');
  return version ? '/assets/gallery.' + version + '/' + suffix : '/gallery/' + suffix;
}
