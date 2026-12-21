---
name: threejs-rendering
description: Three.js and React Three Fiber guides, 13 topics from setup to speed. Use when building or tuning 3D scenes, water, textures, lighting, or frame rate.
example-prompt: "The water shader kills the frame rate on the low tier. Find what is expensive and fix it."
---

# Three.js Rendering

The CloudAI-X Three.js skill bundle folded into one routing skill. Its guides target three.js r186; the project declares three.js ^0.187.0 in `apps/web/package.json`, so compatibility with r187 is not established for all examples. Check the installed version and version-appropriate official documentation before relying on an API or migration detail. Examples use WebGLRenderer, with WebGPU/TSL noted where relevant. Read only the guide that matches the problem.

## Routing

| You are working on | Read |
|---|---|
| Scene setup, cameras, renderer, Object3D hierarchy, transforms | `references/threejs-fundamentals.md` |
| React components, hooks, R3F patterns (React Three Fiber layer) | `references/threejs-react-three-fiber.md` |
| Slow scene, jank, memory: draw calls, instancing, LOD, shadows | `references/threejs-performance.md` |
| Water or PBR: material types, properties, shader materials | `references/threejs-materials.md` |
| Building textures, UV mapping, environment maps, texture settings | `references/threejs-textures.md` |
| Lights, shadows, environment/IBL setup | `references/threejs-lighting.md` |
| Loading GLTF models, textures, HDR; async and progress | `references/threejs-loaders.md` |
| Preparing/compressing assets for the app | `references/threejs-asset-pipeline.md` |
| Keyframes, skeletal animation, morph targets, blending | `references/threejs-animation.md` |
| Raycasting, controls, click/touch selection | `references/threejs-interaction.md` |
| Custom GLSL, uniforms, vertex/fragment work | `references/threejs-shaders.md` |
| Bloom, DOF, color grading, screen effects | `references/threejs-postprocessing.md` |
| Built-in shapes, BufferGeometry, custom meshes, instancing | `references/threejs-geometry.md` |

## Fit notes

- If the project renders through React Three Fiber, start with the R3F guide for how the scene is composed, then drop to the raw three.js guides for the layer you are touching.
- Rendering or scene changes need a before/after measurement when the repo has a benchmark for them (same tiers, frame-time limits), not just "it renders".
- Prefer the performance guide before adding: expensive is easy, cheap needs proof.

Source: CloudAI-X/threejs-skills (MIT), synced 2026-12-14.
