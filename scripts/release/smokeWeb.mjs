import { sha256 } from './bundleFiles.mjs';

const TIMEOUT_MS = 30_000;
/** One of each kind, plus everything that the page asks for at the start. */
const SAMPLE_TYPES = ['js', 'css', 'wasm', 'woff2', 'glb', 'webp', 'jpg', 'ktx2', 'hdr'];

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  return { response, body: Buffer.from(await response.arrayBuffer()) };
}

function filesToTry(html, listed) {
  const inPage = [...html.matchAll(/(?:src|href)="\/([^"]+)"/g)].map(([, path]) => path);
  const samples = SAMPLE_TYPES.map((type) => listed.find((path) => path.endsWith(`.${type}`)));
  return [...new Set([...inPage, ...samples.filter(Boolean)])];
}

/** `files` is the list of the manifest. Without it, only the files of the page are tried. */
export async function checkWebFiles(origin, files) {
  const page = await get(`${origin}/`);
  if (page.response.status !== 200) throw new Error(`the page answers ${page.response.status}`);
  const html = page.body.toString('utf8');
  if (!html.includes('id="root"')) throw new Error('the page is not the game');
  const hashOf = (path) => files?.[`web/${path}`];
  const listed = Object.keys(files ?? {}).map((path) => path.replace(/^web\//, ''));
  const paths = filesToTry(html, listed);
  for (const path of paths) {
    const { response, body } = await get(`${origin}/${path}`);
    if (response.status !== 200) throw new Error(`/${path} answers ${response.status}`);
    if (hashOf(path) && sha256(body) !== hashOf(path)) throw new Error(`/${path} is another file`);
  }
  return `${paths.length} files`;
}

export async function checkCacheRules(origin) {
  const html = (await get(`${origin}/`)).body.toString('utf8');
  const [, script] = /src="(\/assets\/[^"]+\.js)"/.exec(html) ?? [];
  const cache = async (path) =>
    (await get(`${origin}${path}`)).response.headers.get('cache-control');
  if (!(await cache(script))?.includes('immutable')) throw new Error('the code is not cached');
  if ((await cache('/'))?.includes('immutable')) throw new Error('the page is cached for ever');
  const missing = await get(`${origin}/assets/does-not-exist-00000000.js`);
  if (missing.response.status !== 404) throw new Error('a missing file does not answer 404');
}
