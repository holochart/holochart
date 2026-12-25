/** Code of its own chunk: `code` once it has loaded, and `load` to load it. */
export interface LazyCode<M> {
  code?: M;
  load(): Promise<M>;
}

/** Load a chunk once, on first use. A failed load is tried again by the next caller. */
export function lazyCode<M>(importer: () => Promise<M>): LazyCode<M> {
  let loading: Promise<M> | undefined;
  const lazy: LazyCode<M> = {
    load: () =>
      (loading ??= importer().then(
        (mod) => (lazy.code = mod),
        (error: unknown) => {
          loading = undefined;
          throw error;
        },
      )),
  };
  return lazy;
}
