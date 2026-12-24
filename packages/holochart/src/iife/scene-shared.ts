/**
 * The 3D package's `@internal` picking functions that `graph3d` shares with the 3D add-on's scene,
 * besides the public names of `exports-3d.ts` (`Holochart.__iife.trace3d`).
 */
export {
  invalidateScenePicks,
  registerScenePickable,
  sceneHoverPoint,
  scenePicks,
  unregisterScenePickable,
} from '@mk7s/holochart-traces-3d';
