/** Turn a compressed docs asset into a WASM URL the DuckDB worker can load. */
export async function unpackDuckdbEngine(url: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error('The Parquet engine could not be loaded.');
  const bytes = response.body.pipeThrough(new DecompressionStream('gzip'));
  const wasm = await new Response(bytes, {
    headers: { 'content-type': 'application/wasm' },
  }).blob();
  signal.throwIfAborted();
  return URL.createObjectURL(wasm);
}
