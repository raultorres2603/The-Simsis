// TASK-048 geometry tracker for the travel harness (Principal Engineer).
// Needs a build with `window.__simsisScene` (feature/task-048-travel-hook, after ef48c88)
// served with ?debugFps=1. Usage from a Playwright script:
//   import { INSTALL, SET_PHASE, REPORT } from './geometry-tracker.mjs';
//   await page.evaluate(INSTALL);                 // once, after the first map is ready, before trip 1
//   await page.evaluate(SET_PHASE('trip3-mall')); // before each travel
//   console.log(JSON.stringify(await page.evaluate(REPORT), null, 2)); // after the last trip
// It tracks exactly the geometries counted by renderer.info.memory.geometries: three.js
// adds a 'dispose' listener when it first uploads a geometry and removes the count on dispose.

export const INSTALL = `(() => {
  if (window.__geoTracker) return 'already';
  const scene = window.__simsisScene;
  if (!scene) return 'no __simsisScene (need ?debugFps=1 and the new commit)';
  let sample = null;
  scene.traverse((o) => { if (!sample && o.geometry && o.geometry.isBufferGeometry) sample = o.geometry; });
  if (!sample) return 'no geometry in scene';
  let geoProto = Object.getPrototypeOf(sample);
  while (geoProto && !Object.prototype.hasOwnProperty.call(geoProto, 'computeBoundingBox')) geoProto = Object.getPrototypeOf(geoProto);
  const dispatcherProto = Object.getPrototypeOf(geoProto);
  const add0 = dispatcherProto.addEventListener;
  const dispose0 = geoProto.dispose;
  const live = new Map();
  window.__geoPhase = 'boot';
  dispatcherProto.addEventListener = function (type, fn) {
    if (type === 'dispose' && this.isBufferGeometry && !live.has(this)) {
      const pos = this.attributes && this.attributes.position;
      live.set(this, {
        phase: window.__geoPhase, type: this.type, name: this.name || '',
        verts: pos ? pos.count : -1, index: this.index ? this.index.count : 0,
        attrs: Object.keys(this.attributes || {}).sort().join(','),
        instanced: !!this.isInstancedBufferGeometry,
        userData: JSON.stringify(this.userData || {}).slice(0, 80),
      });
    }
    return add0.call(this, type, fn);
  };
  geoProto.dispose = function () { live.delete(this); return dispose0.call(this); };
  window.__geoTracker = live;
  return 'installed';
})()`;

export const SET_PHASE = (phase) => `window.__geoPhase = ${JSON.stringify(phase)}`;

// Lists tracked, undisposed geometries first uploaded after boot that are no longer in the scene
// (DETACHED: the leak candidates; their trip phase is kept so growth per trip is visible), and
// counts in-scene geometries per phase. A healthy run has no DETACHED entries and in-scene
// geometries only from the latest visit of the current map, plus shared caches.
export const REPORT = `(() => {
  const live = window.__geoTracker;
  if (!live) return 'tracker not installed';
  const owners = new Map();
  window.__simsisScene.traverse((o) => {
    if (!o.geometry) return;
    const path = []; let p = o;
    while (p && path.length < 5) { path.push((p.name || p.type)); p = p.parent; }
    owners.set(o.geometry, path.join(' < '));
  });
  const detached = {};
  const inScenePerPhase = {};
  for (const [geo, v] of live) {
    if (v.phase === 'boot') continue;
    if (owners.has(geo)) { inScenePerPhase[v.phase] = (inScenePerPhase[v.phase] || 0) + 1; continue; }
    const key = [v.phase, v.type, v.name, 'v' + v.verts, 'i' + v.index, v.attrs, v.instanced ? 'instanced' : '', v.userData].join(' | ');
    detached[key] = (detached[key] || 0) + 1;
  }
  return {
    tracked: live.size,
    inScenePerPhase,
    detached: Object.entries(detached).sort((a, b) => a[0].localeCompare(b[0])).slice(0, 80),
  };
})()`;
