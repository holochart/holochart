/**
 * Code of its own chunk: `code` once it has loaded, `load` to load it, and `need` to load it if
 * `wanted` and not there yet: `undefined` when there is nothing to wait for.
 */
export interface LazyCode<M> {
  code?: M;
  load(): Promise<M>;
  need(wanted: unknown): Promise<M> | undefined;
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
    need: (wanted) => (wanted && !lazy.code ? lazy.load() : undefined),
  };
  return lazy;
}
