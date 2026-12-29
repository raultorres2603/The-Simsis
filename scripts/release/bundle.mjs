#!/usr/bin/env node
/**
 * Builds everything a release deploys, from the current commit, in one folder: the web client and
 * both Workers ready to upload, with `manifest.json` that lists the SHA-256 of every file.
 *
 *   node scripts/release/bundle.mjs --out <folder> --version v1.2.3   production (PRODUCTION_*)
 *   node scripts/release/bundle.mjs --out <folder> --validation       CI, never deployed
 *
 * It uses no secret and changes nothing outside the folder and `apps/web/dist`.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { PROTOCOL_VERSION } from '../../packages/game-types/src/index.ts';
import { hashBundle, sha256, webBuildProblems } from './bundleFiles.mjs';
import { readMigrations } from './migrations.mjs';
import { BUNDLE, REPO_ROOT, WORKERS, WRANGLER } from './paths.mjs';
import {
  VALIDATION_CONFIG,
  durableObjectTag,
  readProductionConfig,
  webBuildVariables,
  workerProductionConfig,
} from './productionConfig.mjs';
import { parseVersion } from './releasePolicy.mjs';

const WEB_DIST = join(REPO_ROOT, 'apps', 'web', 'dist');
const asJson = (value) => `${JSON.stringify(value, null, 2)}\n`;

function run(program, args, env = {}) {
  execFileSync(program, args, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
}

const wrangler = (args) => run(WRANGLER, args, { WRANGLER_SEND_METRICS: 'false' });

function buildWeb(out, config, release) {
  const variables = webBuildVariables(config);
  run('pnpm', ['--filter', '@the-simsis/web', 'build'], variables);
  const web = join(out, BUNDLE.web);
  cpSync(WEB_DIST, web, { recursive: true });
  writeFileSync(join(web, 'version.json'), asJson(release));
  // Without this file Pages answers 200 with the page to every address, also to a missing asset.
  // With it an unknown address still opens the game, and the status tells the truth.
  copyFileSync(join(web, 'index.html'), join(web, '404.html'));
  const problems = webBuildProblems(web, variables);
  if (problems.length > 0) throw new Error(`Web build rejected:\n- ${problems.join('\n- ')}`);
}

function buildWorker(out, worker, config, release) {
  const target = join(out, BUNDLE.workers, worker);
  const scratch = join(out, `.${worker}`);
  const source = join(REPO_ROOT, 'apps', worker, 'wrangler.jsonc');
  wrangler(['deploy', '--dry-run', '--config', source, '--outdir', scratch]);
  mkdirSync(target, { recursive: true });
  copyFileSync(join(scratch, 'index.js'), join(target, 'index.js'));
  rmSync(scratch, { recursive: true });
  const configPath = join(target, 'wrangler.json');
  writeFileSync(configPath, asJson(workerProductionConfig(worker, config, release)));
  // The configuration of production is new, so Wrangler checks it here and not while deploying.
  wrangler(['deploy', '--dry-run', '--config', configPath]);
}

function createManifest(out, purpose, config, release) {
  return {
    schema: 1,
    purpose,
    ...release,
    protocolVersion: PROTOCOL_VERSION,
    durableObjectTag: durableObjectTag(),
    config,
    migrations: readMigrations(),
    files: hashBundle(out),
  };
}

function readOptions() {
  const { values } = parseArgs({
    options: {
      out: { type: 'string' },
      version: { type: 'string' },
      validation: { type: 'boolean', default: false },
    },
  });
  if (!values.out || Boolean(values.version) === values.validation) {
    throw new Error('Usage: bundle.mjs --out <folder> (--version vX.Y.Z | --validation)');
  }
  return values;
}

function main() {
  const { out: folder, version: tag, validation } = readOptions();
  const out = resolve(folder);
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' });
  const version = validation ? 'v0.0.0' : parseVersion(tag).tag;
  const release = { version, commit: commit.trim() };
  const config = validation ? VALIDATION_CONFIG : readProductionConfig(process.env);

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  buildWeb(out, config, release);
  WORKERS.forEach((worker) => buildWorker(out, worker, config, release));
  // Wrangler leaves its own state next to a configuration.
  WORKERS.forEach((worker) =>
    rmSync(join(out, BUNDLE.workers, worker, '.wrangler'), { recursive: true, force: true }),
  );
  const purpose = validation ? 'validation' : 'release';
  const manifestPath = join(out, BUNDLE.manifest);
  writeFileSync(manifestPath, asJson(createManifest(out, purpose, config, release)));
  console.log(`manifest sha256 ${sha256(readFileSync(manifestPath))}`);
}

main();
