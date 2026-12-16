import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** The globe already renders without its optional WebGPU effect. Keep that path buildable in CI. */
export function optionalGlobeEffect(examples: string) {
  const prefix = '\0holochart:optional-globe-effect:';
  const installed = existsSync(join(examples, 'node_modules/@mk7s/hologpu/package.json'));
  return {
    name: 'holochart:optional-globe-effect',
    enforce: 'pre' as const,
    resolveId(id: string) {
      if (!installed && (id === '@mk7s/hologpu' || id === '@mk7s/hologpu/effects/dither'))
        return prefix + id;
    },
    load(id: string) {
      if (id === prefix + '@mk7s/hologpu')
        return 'export async function createEffect() { throw new Error("Optional HoloGPU build is not installed"); }';
      if (id === prefix + '@mk7s/hologpu/effects/dither') return 'export default {};';
    },
  };
}
