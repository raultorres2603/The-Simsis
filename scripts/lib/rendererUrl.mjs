/**
 * The game draws with WebGPU when it can (TASK-105). These tools read the WebGL context of its
 * canvas, and older evidence was measured with WebGL, so they ask for it unless the URL says more.
 */
export function withDefaultRenderer(url) {
  const parsed = new URL(url);
  if (!parsed.searchParams.has('renderer')) parsed.searchParams.set('renderer', 'webgl');
  return parsed.toString();
}
