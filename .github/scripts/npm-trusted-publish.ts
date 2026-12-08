/** Catch first-time package names before a protected OIDC job can partially publish a release. */
export async function checkTrustedPublishNames(names: readonly string[]): Promise<void> {
  const results = await Promise.all(
    [...new Set(names)].map(async (name) => {
      const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}`, {
        headers: { accept: 'application/vnd.npm.install-v1+json' },
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      }).catch((cause: unknown) => {
        throw new Error(`Could not check ${name} on the npm registry.`, { cause });
      });
      await response.body?.cancel();
      if (response.status === 404) return name;
      if (!response.ok)
        throw new Error(`Could not check ${name} on npm (HTTP ${response.status}).`);
      return null;
    }),
  );
  const missing = results.filter((name) => name !== null);
  if (missing.length) {
    throw new Error(
      `Trusted publishing requires existing public npm package names. Bootstrap these before enabling OIDC: ${missing.join(', ')}. See docs/release/releasing.md.`,
    );
  }
}
