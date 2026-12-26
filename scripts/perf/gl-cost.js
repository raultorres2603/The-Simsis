/**
 * What a frame costs, seen from inside the page (TASK-083). `benchmark-fps.mjs --gpu-cost` injects
 * this file before the game loads; it works on production builds, which expose no counters.
 *
 * It wraps `requestAnimationFrame` and a few methods of WebGL2, and publishes `window.__glCost`:
 * `start()` begins to count, `report()` returns medians of the GPU and CPU time of each frame that
 * drew something, with its draw calls and triangles, and what is alive: programs, textures and an
 * estimate of the memory of these. GPU times are null where the browser has no timer query.
 */
(() => {
  const gl2 = WebGL2RenderingContext.prototype;
  const contexts = new Set();
  const frames = { gpu: [], cpu: [], calls: [], triangles: [] };
  const alive = { programs: 0, textures: 0, textureBytes: 0 };
  let counting = false;
  let frame = null;

  /** Replaces a method by one that calls `before` first and keeps the result. */
  const wrap = (owner, name, before) => {
    const original = owner[name];
    owner[name] = function (...args) {
      before.apply(this, args);
      return original.apply(this, args);
    };
  };

  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const context = getContext.call(this, type, ...rest);
    if (context && type === 'webgl2') contexts.add(context);
    return context;
  };

  const countDraw = (mode, corners, copies = 1) => {
    if (!frame) return;
    frame.calls += 1;
    if (mode === gl2.TRIANGLES) frame.triangles += (corners / 3) * copies;
  };
  wrap(gl2, 'drawArrays', (mode, _first, count) => countDraw(mode, count));
  wrap(gl2, 'drawElements', (mode, count) => countDraw(mode, count));
  wrap(gl2, 'drawArraysInstanced', (mode, _first, count, copies) => countDraw(mode, count, copies));
  wrap(gl2, 'drawElementsInstanced', (mode, count, _type, _offset, copies) =>
    countDraw(mode, count, copies),
  );

  const bytes = new WeakMap();
  const bound = new Map();
  const resize = (texture, size) => {
    if (!texture) return;
    alive.textureBytes += size - (bytes.get(texture) ?? 0);
    bytes.set(texture, size);
  };
  /** Bytes for each texel of the formats that are not four. */
  const TEXEL = new Map([
    [gl2.RGBA16F, 8],
    [gl2.RGBA32F, 16],
    [gl2.R8, 1],
    [gl2.RG8, 2],
    [gl2.R16F, 2],
    [gl2.DEPTH_COMPONENT16, 2],
    [0x8e8c, 1], // BPTC
    [0x8e8d, 1],
    [0x93b0, 1], // ASTC 4x4
    [0x93d0, 1],
    [0x9278, 1], // ETC2 with alpha
    [0x9279, 1],
    [0x83f3, 1], // S3TC DXT5
    [0x8c4f, 1],
  ]);
  const texel = (format) => TEXEL.get(format) ?? 4;
  wrap(gl2, 'createProgram', () => (alive.programs += 1));
  wrap(gl2, 'deleteProgram', (program) => (alive.programs -= program ? 1 : 0));
  wrap(gl2, 'createTexture', () => (alive.textures += 1));
  wrap(gl2, 'deleteTexture', (texture) => {
    alive.textures -= texture ? 1 : 0;
    resize(texture, 0);
  });
  wrap(gl2, 'bindTexture', (target, texture) => bound.set(target, texture));
  wrap(gl2, 'texStorage2D', (target, levels, format, width, height) => {
    let texels = 0;
    for (let level = 0; level < levels; level += 1) {
      texels += Math.max(1, width >> level) * Math.max(1, height >> level);
    }
    const faces = target === gl2.TEXTURE_CUBE_MAP ? 6 : 1;
    resize(bound.get(target), texels * texel(format) * faces);
  });
  wrap(gl2, 'texImage2D', (target, level, format, width, height, ...rest) => {
    if (level === 0 && rest.length >= 4) resize(bound.get(target), width * height * texel(format));
  });

  const waiting = [];
  const collect = () => {
    while (waiting.length > 0) {
      const { gl, timer, query } = waiting[0];
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return;
      waiting.shift();
      const broken = gl.getParameter(timer.GPU_DISJOINT_EXT);
      if (!broken) frames.gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
    }
  };

  const requestFrame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) =>
    requestFrame((time) => {
      const gl = [...contexts].findLast((each) => each.canvas?.isConnected);
      const timer = counting && gl?.getExtension('EXT_disjoint_timer_query_webgl2');
      const query = timer && waiting.length < 12 ? gl.createQuery() : null;
      if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      frame = { calls: 0, triangles: 0 };
      const started = performance.now();
      try {
        callback(time);
      } finally {
        const drawn = frame;
        frame = null;
        if (query) {
          gl.endQuery(timer.TIME_ELAPSED_EXT);
          if (drawn.calls > 0) waiting.push({ gl, timer, query });
          else gl.deleteQuery(query);
        }
        if (counting && drawn.calls > 0) {
          frames.cpu.push(performance.now() - started);
          frames.calls.push(drawn.calls);
          frames.triangles.push(drawn.triangles);
        }
        collect();
      }
    });

  const at = (values, share) => {
    const sorted = [...values].sort((a, b) => a - b);
    const value = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
    return value === undefined ? null : Number(value.toFixed(2));
  };
  window.__glCost = {
    start: () => {
      counting = true;
    },
    report: () => ({
      gpuP50Ms: at(frames.gpu, 0.5),
      gpuP95Ms: at(frames.gpu, 0.95),
      gpuFrames: frames.gpu.length,
      cpuP50Ms: at(frames.cpu, 0.5),
      drawCalls: at(frames.calls, 0.5),
      triangles: at(frames.triangles, 0.5),
      programs: alive.programs,
      textures: alive.textures,
      textureMB: Number((alive.textureBytes / 1048576).toFixed(1)),
      heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
    }),
  };
})();
