import { dirname, resolve } from 'node:path';

export const packedHolochartModule = /[/\\]node_modules[/\\]@mk7s[/\\]holochart-/;

/** Rewrite the relative module worker URLs shipped in the Holochart tarballs. */
export function rewriteWorkerUrls(code, id, workerUrl) {
  return code.replace(
    /new Worker\(new URL\((['"])(\.\/[\w.-]+\.js)\1,\s*import\.meta\.url\)/g,
    (_, _quote, path) => `new Worker(${workerUrl(resolve(dirname(id), path))}`,
  );
}
