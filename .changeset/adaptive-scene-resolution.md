---
'@mk7s/holochart-render': minor
'@mk7s/holochart-traces-3d': minor
---

Scenes cap pixel ratio at 1 while the camera moves and restore the requested resolution
after 150 ms idle. Set `scene.motionPixelRatio` to another cap, or 0 to disable adaptation.
Camera controls, animation, auto-rotation and layout camera changes share this behavior.

The experimental `RenderRoot.limitPixelRatio()` returns a release function for a temporary
cap. Overlapping leases restore only after the last cap ends and preserve pixel-ratio changes
requested during motion. Shared-renderer figures retain independent caps; removing a scene or
destroying its view releases timers and leases.
