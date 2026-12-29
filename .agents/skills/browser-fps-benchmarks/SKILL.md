---
name: browser-fps-benchmarks
description: Runs matched browser FPS benchmarks before and after a rendering
  change, keeps raw per-tier evidence from overwriting, and decides pass or
  blocked against frame-time and p50/p95 limits. Use when validating rendering
  or scene changes with headless Chromium.
---

# Browser FPS benchmarks

## Procedure

1. Confirm the change is code-complete and all correctness gates pass: lint, format, docs, typecheck, tests, build, full project check. Do not benchmark a broken build; the numbers would be meaningless.
2. Build two variants in the same session. Build the baseline from the committed HEAD in a temporary git worktree (`git worktree add --detach <dir> HEAD`). Build the after variant from the working tree or feature branch. Give each variant its own build directory and its own preview server on a distinct port, started with a strict-port flag. Record commit IDs, the worktree path, and the ports in the evidence file.
3. Provide dependencies to the worktree without changing the repository. Link or reuse the existing dependency directories rather than running a fresh install inside the worktree. A fresh install can rewrite the shared dependency tree and the lockfile. Confirm with `git status` that the lockfile is unchanged afterwards.
4. Declare the matrix before running: tiers (for example low, medium, high, ultra), repeats (at least three), fixed viewport, device pixel ratio, scene state, and warm-up. Scene state must include a signed-in player on the map with the login screen's full-screen blur removed (for example `--no-blur` or the equivalent). A run behind the blur measures a lower load and gives wrong numbers. Write the pass limits per tier first: minimum FPS, maximum frame-time delta, p50 delta, p95 delta.
5. Name every output file by phase, tier, and repeat, for example `bench-<phase>-<tier>-r<n>.json`. A filename without tier or phase lets one run overwrite another and destroys the raw evidence needed to prove a regression.
6. Record the adaptive-quality setting and the GPU in each run's JSON. Without them, a run cannot be compared to another, because the game may lower its own quality mid-run.
7. Interleave the phases in one session. Alternate baseline and after runs per tier or per round, not all baseline then all after. Separate sessions drift by several FPS on the same machine, so a gap measured across sessions is not evidence. Only same-session interleaved results count as a comparison.
8. Use one driver script: headless Chromium through Playwright plus Node, loading each preview URL, waiting for a scene-ready signal, warming up, then measuring. Log start, finish, and each result to one log file.
9. Run on an otherwise quiet machine: no builds, browsers, or other agents. Record GPU type, resolution, and dpr. Benchmarks are host processes, not containers; do not expect them in podman or docker. Confirm them with `ps -ef | grep <script>` and follow progress with `tail -f <log>`.
10. Wait for a long run with an until-loop that checks the log, for example `until grep -q "ALL DONE" <log>; do sleep 20; done`. A single long sleep is blocked by the shell time limit, and chained short sleeps are not a valid workaround.
11. Confirm completion from the process exiting and the log's final line, not from a watcher that may match its own command line. Verify the file count equals phases x tiers x repeats before analyzing; a short count means a run or tier was lost.
12. Analyze per tier: median across repeats for baseline and after, comparing FPS, frame time, p50, and p95 against the declared limits. Check every repeat, not just the median; a consistent outlier still matters.
13. Decide per tier. A tier passes only when every repeat is within its limits. If a genuine failing tier is consistent across interleaved repeats, mark the gate blocked and report it; do not wave it through. If a tier that loads none of the changed assets regresses, suspect drift: re-run interleaved before calling it a regression.
14. Write the evidence file in the repository's review or benchmark area: commits, hardware, settings, matrix, raw per-run values, medians, limits, and verdict. Link the raw JSON files.
15. Clean up after the last run and after the evidence is written. Stop both preview servers by their recorded PIDs. Remove the baseline worktree with `git worktree remove --force <dir>` and then `git worktree prune`. Confirm with `git worktree list` and by checking that the ports are no longer listening. Leftover worktrees and servers hold ports and disk space and can confuse later runs.
16. Review the branch and evidence against the declared limits. When useful and authorized, request a fresh-context independent review; otherwise report that verification was not independent. Do not claim an unperformed review passed.

## Result format

Report status, a compact baseline-versus-after table or chart per tier, a clear pass/fail/blocked verdict for each tier, evidence paths, and the next step. State which tiers and GPUs were not measured. Keep it short, direct, and practical.

## Checks

- The baseline and after runs come from the same session and are interleaved.
- File count matches phases x tiers x repeats.
- Every filename includes phase, tier, and repeat.
- Each run's JSON records adaptive-quality setting and GPU.
- Scene state is a signed-in player with the blur removed.
- Medians recomputed from raw JSON, not copied from the log.
- Every repeat checked against frame-time, p50, and p95 limits.
- Machine quiet during the runs.
- Worktree removed, preview servers stopped, lockfile unchanged.
- Evidence file and docs check complete before hand-off.
