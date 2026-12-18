import { scriptAssetURL } from 'holochart:script-asset-base';

/** A sibling classic script, shared by charts in the same document. */
export function companion<T>(name: string, globalName: string) {
  let supplied: T | undefined;
  const requests = new WeakMap<Document, Promise<T>>();
  return {
    provide(value: T) {
      supplied = value;
    },
    async load(doc = document): Promise<T> {
      if (supplied) return supplied;
      // A page may load the companion with its own script tag first.
      const installed = (doc.defaultView as (Window & Record<string, T>) | null)?.[globalName];
      if (installed) return installed;
      let pending = requests.get(doc);
      if (!pending) {
        pending = new Promise<T>((resolve, reject) => {
          const script = doc.createElement('script');
          script.src = scriptAssetURL(`./holochart-${name}.iife.min.js`, doc).href;
          const finish = (value?: T) => {
            script.remove();
            if (value) resolve(value);
            else reject(new Error(`The Holochart ${name} companion did not load.`));
          };
          script.onload = () =>
            finish((doc.defaultView as (Window & Record<string, T>) | null)?.[globalName]);
          script.onerror = () => finish();
          doc.head.append(script);
        }).catch((error: unknown) => {
          requests.delete(doc);
          throw error;
        });
        requests.set(doc, pending);
      }
      return pending;
    },
  };
}
