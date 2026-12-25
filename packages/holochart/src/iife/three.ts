/**
 * The Three.js classes and constants the classic add-ons share (ADR-015).
 * Their `import … from 'three'` resolves to the main script's `Holochart.__iife.three`.
 * The 3D add-on's native light and material constructors extend these same classes, so
 * `instanceof`, shared caches and renderer state work across the scripts.
 *
 * Only these names are shared, not the whole namespace, so the 2D script keeps tree-shaking three:
 * the add-on build checks imports against this list and the constructors it bundles itself.
 * Shared bases such as `Material` and `Object3D` keep their identity across the scripts.
 */
export {
  AddEquation,
  AdditiveBlending,
  AlwaysStencilFunc,
  BackSide,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  Data3DTexture,
  DataTexture,
  DataUtils,
  DepthTexture,
  DoubleSide,
  DynamicDrawUsage,
  EqualStencilFunc,
  Euler,
  EquirectangularReflectionMapping,
  Float16BufferAttribute,
  Float32BufferAttribute,
  FloatType,
  FrontSide,
  GLSL3,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  LinearFilter,
  Light,
  LineBasicMaterial,
  LineSegments,
  Material,
  MathUtils,
  Matrix4,
  MaxEquation,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshDistanceMaterial,
  MultiplyOperation,
  NearestFilter,
  NoBlending,
  NormalBlending,
  Object3D,
  OneFactor,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  Quaternion,
  Raycaster,
  RedFormat,
  RGBADepthPacking,
  RGBAFormat,
  ReplaceStencilOp,
  REVISION,
  Scene,
  ShaderMaterial,
  Sphere,
  SrcColorFactor,
  SRGBColorSpace,
  StreamDrawUsage,
  TangentSpaceNormalMap,
  Texture,
  TextureLoader,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  ZeroFactor,
} from 'three';

import * as three from 'three';

/**
 * `LightShadow` is a class export of the three this script bundles, but the three 0.180
 * declarations (the bottom of the peer range) export only its type, so a plain re-export fails the
 * `three (min)` typecheck. Reading it off the namespace keeps the runtime export that the classic
 * 3D add-on's shadows extend.
 */
export const LightShadow: unknown = (three as unknown as { readonly LightShadow: unknown })
  .LightShadow;
