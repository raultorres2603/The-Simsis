#!/usr/bin/env python3
"""Median/limit analysis for interleaved base-vs-after benchmark JSON.

Usage: bench-analyze.py <json-dir> [fps_drop_pct=5] [p95_rise_pct=10]
Files: bench-<phase>-<adapter>-<map>-<tier>-r<n>.json
"""
import json, os, re, statistics, sys
from collections import defaultdict

d = sys.argv[1]
fps_drop = float(sys.argv[2]) if len(sys.argv) > 2 else 5
p95_rise = float(sys.argv[3]) if len(sys.argv) > 3 else 10
pat = re.compile(r"bench-(base|after)-(\w+)-(\w+)-(low|medium|high|ultra)-r(\d+)\.json")
runs = defaultdict(lambda: defaultdict(list))
for f in sorted(os.listdir(d)):
    m = pat.fullmatch(f)
    if not m:
        continue
    phase, adapter, mp, tier, r = m.groups()
    j = json.load(open(os.path.join(d, f)))
    runs[(adapter, mp, tier)][phase].append((int(r), j))

order = {"low": 0, "medium": 1, "high": 2, "ultra": 3}
print("| GPU | Map | Tier | Base FPS | After FPS | dFPS | Base p50 | After p50 | Base p95 | After p95 | Base max | After max | Verdict |")
print("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
for key in sorted(runs, key=lambda k: (k[0], k[1], order[k[2]])):
    adapter, mp, tier = key
    b = sorted(runs[key]["base"], key=lambda x: x[0])
    a = sorted(runs[key]["after"], key=lambda x: x[0])
    med = lambda rs, k: statistics.median(j[k] for _, j in rs) if rs else float("nan")
    bf, af = med(b, "avgFps"), med(a, "avgFps")
    notes = []
    # every repeat against the base median
    for r, j in a:
        if j["avgFps"] < bf * (1 - fps_drop / 100):
            notes.append(f"r{r} fps {j['avgFps']}")
        if j["p95Ms"] > med(b, "p95Ms") * (1 + p95_rise / 100):
            notes.append(f"r{r} p95 {j['p95Ms']}")
        if j.get("consoleErrors"):
            notes.append(f"r{r} console errors")
    if len(a) != len(b):
        notes.append(f"count base={len(b)} after={len(a)}")
    verdict = "pass" if not notes else "check: " + "; ".join(notes)
    dfps = (af - bf) / bf * 100 if bf else 0
    print(f"| {adapter} | {mp} | {tier} | {bf:.1f} | {af:.1f} | {dfps:+.1f}% | {med(b,'p50Ms'):.1f} | {med(a,'p50Ms'):.1f} | "
          f"{med(b,'p95Ms'):.1f} | {med(a,'p95Ms'):.1f} | {med(b,'maxMs'):.1f} | {med(a,'maxMs'):.1f} | {verdict} |")

print("\nRaw per repeat (fps / p50 / p95 / max):")
for key in sorted(runs, key=lambda k: (k[0], k[1], order[k[2]])):
    for phase in ("base", "after"):
        rs = sorted(runs[key][phase], key=lambda x: x[0])
        cells = ", ".join(f"r{r} {j['avgFps']}/{j['p50Ms']}/{j['p95Ms']}/{j['maxMs']}" for r, j in rs)
        print(f"- {'/'.join(key)} {phase}: {cells}")
