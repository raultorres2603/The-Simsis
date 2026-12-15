#!/usr/bin/env node

/**
 * Low-preset benchmark smoke for CI (TASK-051). Regression detection only: no FPS claims and no
 * FPS thresholds. It runs scripts/benchmark-fps.mjs once per map (plaza, mall) at the Low tier on
 * the software renderer (SwiftShader) and fails only when:
 *   1. the page does not reach scene-ready (the harness finds no canvas, or the scene produces no
 *      frames in the sampling window, or the stored preferences do not match the request),
 *   2. the harness exits non-zero for any other reason, or
 *   3. the WebGL context is lost (checked by a probe after sampling).
 *
 * Usage (the app must already be served, for example with `vite preview`):
 *   node scripts/bench-smoke.mjs [--url http://127.0.0.1:4173/] [--out bench-smoke-results]
 *
 * Environment:
 *   CHROMIUM_BIN   Chromium/Chrome binary (otherwise the harness searches PATH and Playwright cache).
 *   CHROME_FLAGS   Extra Chromium flags. Defaults to the SwiftShader flags below when unset.
 *   CI             When "true" (GitHub Actions sets it), Chromium runs with --no-sandbox on the
 *                  throwaway runner, as the harness documents.
 *
 * Exit codes: 0 all maps passed, 1 at least one map failed, 2 bad arguments.
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const HARNESS = join(SCRIPT_DIR, 'benchmark-fps.mjs');
const MAPS = ['plaza', 'mall'];
const SAMPLE_SECONDS = 10;
const DEFAULT_CHROME_FLAGS = '--use-angle=swiftshader --enable-unsafe-swiftshader';

// Returns false when the WebGL context is alive, true when lost, 'no-gl' when no context exists.
const CONTEXT_LOST_PROBE = `(() => {
  const c = document.querySelector('canvas');
  const gl = c && (c.getContext('webgl2') || c.getContext('webgl'));
  return gl ? gl.isContextLost() : 'no-gl';
})()`;

function parseArgs(argv) {
  const args = { url: 'http://127.0.0.1:4173/', out: 'bench-smoke-results' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url') args.url = argv[++i];
    else if (arg === '--out') args.out = argv[++i];
    else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  if (!args.url) {
    console.error('--url needs a value');
    process.exit(2);
  }
  return args;
}

function runMap(map, url, outDir) {
  const outFile = join(outDir, `${map}-low.json`);
  const env = { ...process.env, CHROME_FLAGS: process.env.CHROME_FLAGS || DEFAULT_CHROME_FLAGS };
  const started = Date.now();
  const child = spawnSync(
    process.execPath,
    [
      HARNESS,
      '--url',
      url,
      '--tier',
      'low',
      '--map',
      map,
      '--dpr',
      '1',
      '--sample-seconds',
      String(SAMPLE_SECONDS),
      '--no-blur',
      '--probe',
      CONTEXT_LOST_PROBE,
      '--out',
      outFile,
      ...(process.env.CI === 'true' ? ['--chrome-arg=--no-sandbox'] : []),
    ],
    { env, encoding: 'utf8', timeout: 240_000, maxBuffer: 16 * 1024 * 1024 },
  );
  const seconds = Math.round((Date.now() - started) / 1000);
  const failures = [];

  if (child.error) failures.push(`harness did not run: ${child.error.message}`);
  if (child.status !== 0) {
    const tail = `${child.stdout ?? ''}${child.stderr ?? ''}`
      .trim()
      .split('\n')
      .slice(-3)
      .join(' | ');
    failures.push(`harness exit ${child.status ?? child.signal}: ${tail}`);
  }

  let result = null;
  try {
    result = JSON.parse(readFileSync(outFile, 'utf8'));
  } catch {
    failures.push('no result JSON was written');
  }

  if (result) {
    if (!result.frames || result.frames <= 0)
      failures.push('scene produced no frames (not scene-ready)');
    const lost = result.probes?.[CONTEXT_LOST_PROBE];
    if (lost !== false)
      failures.push(`WebGL context check returned ${JSON.stringify(lost ?? null)}`);
  }

  return {
    map,
    seconds,
    renderer: result?.renderer ?? null,
    frames: result?.frames ?? null,
    avgFps: result?.avgFps ?? null,
    contextLost: result?.probes?.[CONTEXT_LOST_PROBE] ?? null,
    passed: failures.length === 0,
    failures,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = resolve(args.out);
  mkdirSync(outDir, { recursive: true });

  const rows = MAPS.map((map) => {
    const row = runMap(map, args.url, outDir);
    console.log(
      `${row.passed ? 'PASS' : 'FAIL'} ${map} low: frames=${row.frames} context_lost=${row.contextLost} ` +
        `renderer=${row.renderer ?? 'n/a'} (${row.seconds}s)`,
    );
    for (const failure of row.failures) console.log(`  - ${failure}`);
    return row;
  });

  const summary = {
    url: args.url,
    tier: 'low',
    sampleSeconds: SAMPLE_SECONDS,
    passed: rows.every((r) => r.passed),
    maps: rows,
    note: 'Regression smoke only. FPS values are not claims and are not thresholded.',
  };
  writeFileSync(join(outDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(summary.passed ? 'Bench smoke passed.' : 'Bench smoke FAILED.');
  process.exit(summary.passed ? 0 : 1);
}

main();
