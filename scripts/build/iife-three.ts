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

export function ownsClassic3DThree(id: string): boolean {
  return bundled.has(path.normalize(id));
}

/** Bundle just the 3D constructors. Resolve their bases and shared state through the main script. */
export function resolveClassic3DThree(source: string, importer: string | undefined) {
  if (!importer || !source.startsWith('.')) return undefined;
  const id = path.resolve(path.dirname(importer), source);
  if (id === constructorModule) return addonThree;
  if (!ownsClassic3DThree(importer)) return undefined;
  if (bundled.has(id)) return id;
  const file = path.relative(threeSource, id).split(path.sep).join('/');
  if (shared.has(file) || file === 'math/MathUtils.js') return sharedPrefix + file;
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
  if (file === 'math/MathUtils.js') {
    return "import { MathUtils } from 'three'; export const clamp = MathUtils.clamp;";
  }
  return `export { ${shared.get(file)} } from 'three';`;
}
