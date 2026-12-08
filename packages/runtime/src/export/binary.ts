export function encodeBase64(bytes: Uint8Array): string {
  const binary: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192) {
    binary.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  }
  return btoa(binary.join(''));
}
