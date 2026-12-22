import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../../packages/holochart/package.json', import.meta.url));
const threeSource = path.dirname(require.resolve('three/src/Three.Core.js'));
const constructorModule = fileURLToPath(
  new URL('../../packages/render/src/primitives/three-3d-constructors.ts', import.meta.url),
);
const moved = {
  AmbientLight: 'lights/AmbientLight.js',
  DirectionalLight: 'lights/DirectionalLight.js',
  HemisphereLight: 'lights/HemisphereLight.js',
  MeshLambertMaterial: 'materials/MeshLambertMaterial.js',
  MeshMatcapMaterial: 'materials/MeshMatcapMaterial.js',
  MeshPhongMaterial: 'materials/MeshPhongMaterial.js',
  MeshPhysicalMaterial: 'materials/MeshPhysicalMaterial.js',
  MeshStandardMaterial: 'materials/MeshStandardMaterial.js',
  MeshToonMaterial: 'materials/MeshToonMaterial.js',
  ShadowMaterial: 'materials/ShadowMaterial.js',
} as const;

export const classic3DThreeNames = new Set(Object.keys(moved));

const bundled = new Set(
  [...Object.values(moved), 'lights/DirectionalLightShadow.js'].map((file) =>
    path.join(threeSource, file),
  ),
);

const addonThree = '\0holochart-iife:addon-three';
const sharedPrefix = '\0holochart-iife:shared-three:';

/** These source imports use the main script's Three.js classes and constants. */
const shared = new Map([
  ['cameras/OrthographicCamera.js', 'OrthographicCamera'],
  ['constants.js', 'MultiplyOperation, TangentSpaceNormalMap'],
  ['core/Object3D.js', 'Object3D'],
  ['lights/Light.js', 'Light'],
  ['lights/LightShadow.js', 'LightShadow'],
  ['materials/Material.js', 'Material'],
  ['math/Color.js', 'Color'],
  ['math/Euler.js', 'Euler'],
  ['math/Vector2.js', 'Vector2'],
]);

/**
 * three exports `LightShadow` from 0.186. Built against an older three (the `three (min)` CI leg;
 * releases bundle the catalog's three), the add-on bundles `LightShadow` itself, with the Three.js
 * sources it needs that the main script does not share.
 */
const sharesLightShadow = /\bLightShadow\b/.test(
  readFileSync(path.join(threeSource, 'Three.Core.js'), 'utf8'),
);
if (!sharesLightShadow) {
  shared.delete('lights/LightShadow.js');
  // LightShadow and its math need more constants than the main script shares; they are values.
  shared.delete('constants.js');
}

/**
 * Three.js modules the add-on's constructors import that the main script cannot share as such:
 * `clamp` through `MathUtils`, and `warnOnce` (three 0.187+, for a deprecated
 * `MeshPhysicalMaterial` property), which three 0.180 doesn't export. A copy of it: three's own
 * also routes through `setConsoleFunction`, which Holochart doesn't use. A later three that
 * imports more from these modules fails the build on the missing export.
 */
const shims = new Map([
  ['math/MathUtils.js', "import { MathUtils } from 'three'; export const clamp = MathUtils.clamp;"],
  [
    'utils.js',
    `const seen = new Set();
export function warnOnce(...params) {
  const message = params.join(' ');
  if (seen.has(message)) return;
  seen.add(message);
  console.warn('THREE.' + params[0], ...params.slice(1));
}`,
  ],
]);

const threeFile = (id: string): string => path.relative(threeSource, id).split(path.sep).join('/');

export function ownsClassic3DThree(id: string): boolean {
  const file = path.normalize(id);
  if (bundled.has(file)) return true;
  if (sharesLightShadow || !file.startsWith(threeSource + path.sep)) return false;
  return !shared.has(threeFile(file));
}

/** Bundle just the 3D constructors. Resolve their bases and shared state through the main script. */
export function resolveClassic3DThree(source: string, importer: string | undefined) {
  if (!importer || !source.startsWith('.')) return undefined;
  const id = path.resolve(path.dirname(importer), source);
  if (id === constructorModule) return addonThree;
  if (!ownsClassic3DThree(importer)) return undefined;
  if (bundled.has(id)) return id;
  const file = threeFile(id);
  if (shared.has(file) || (sharesLightShadow && shims.has(file))) {
    return sharedPrefix + file;
  }
  if (!sharesLightShadow) return id;
  throw new Error(`The classic 3D add-on has an unshared Three.js dependency: ${file}`);
}

export function loadClassic3DThree(id: string): string | undefined {
  if (id === addonThree) {
    return Object.entries(moved)
      .map(
        ([name, file]) =>
          `export { ${name} } from ${JSON.stringify(path.join(threeSource, file))};`,
      )
      .join('\n');
  }
  if (!id.startsWith(sharedPrefix)) return undefined;
  const file = id.slice(sharedPrefix.length);
  return shims.get(file) ?? `export { ${shared.get(file)} } from 'three';`;
}
