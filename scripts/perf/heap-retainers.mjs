// Usage: node heap-retainers.mjs <file.heapsnapshot> <nodeName> [maxSamples=3] [depth=12]
import { readFileSync } from 'node:fs';
const [file, want, maxS = '3', depthArg = '12'] = process.argv.slice(2);
const s = JSON.parse(readFileSync(file, 'utf8'));
const m = s.snapshot.meta,
  nf = m.node_fields,
  ef = m.edge_fields,
  nt = m.node_types[0],
  et = m.edge_types[0];
const N = nf.length,
  E = ef.length,
  iT = nf.indexOf('type'),
  iN = nf.indexOf('name'),
  iE = nf.indexOf('edge_count'),
  iId = nf.indexOf('id');
const eT = ef.indexOf('type'),
  eN = ef.indexOf('name_or_index'),
  eTo = ef.indexOf('to_node');
const nodes = s.nodes,
  edges = s.edges,
  str = s.strings,
  count = nodes.length / N;
const firstEdge = new Uint32Array(count + 1);
for (let i = 0, e = 0; i < count; i++) {
  firstEdge[i] = e;
  e += nodes[i * N + iE] * E;
}
firstEdge[count] = edges.length;
const ret = Array.from({ length: count }, () => []);
for (let i = 0; i < count; i++)
  for (let e = firstEdge[i]; e < firstEdge[i + 1]; e += E) {
    const t = et[edges[e + eT]];
    if (t === 'weak' || t === 'shortcut') continue;
    const to = edges[e + eTo] / N;
    ret[to].push([
      i,
      t === 'element' || t === 'hidden' ? '[' + edges[e + eN] + ']' : str[edges[e + eN]],
    ]);
  }
const name = (i) => nt[nodes[i * N + iT]] + ':' + String(str[nodes[i * N + iN]]).slice(0, 60);
const hits = [];
for (let i = 0; i < count; i++) if (String(str[nodes[i * N + iN]]) === want) hits.push(i);
console.log(want, 'count', hits.length);
// BFS to a GC root-ish (synthetic) for a few samples, from the end (newest ids)
hits.sort((a, b) => nodes[b * N + iId] - nodes[a * N + iId]);
for (const h of hits.slice(0, Number(maxS))) {
  const prev = new Map([[h, null]]);
  const q = [h];
  let found = null;
  while (q.length && !found) {
    const x = q.shift();
    for (const [r, en] of ret[x]) {
      if (prev.has(r)) continue;
      prev.set(r, [x, en]);
      if (
        nt[nodes[r * N + iT]] === 'synthetic' ||
        String(str[nodes[r * N + iN]]).startsWith('Window ')
      ) {
        found = r;
        break;
      }
      q.push(r);
    }
  }
  const path = [];
  let c = found;
  while (c !== null && c !== undefined && c !== h) {
    const [x, en] = prev.get(c);
    path.push(name(c) + ' --' + en + '-->');
    c = x;
  }
  console.log('\nsample id', nodes[h * N + iId]);
  console.log(path.slice(0, Number(depthArg) * 3).join('\n  '), '\n  ', name(h));
}
