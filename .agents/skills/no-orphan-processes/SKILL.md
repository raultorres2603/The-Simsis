---
name: no-orphan-processes
description: Use whenever a build, test, run, preview, or QA process starts, and before reporting done. Stop every process the task started and prove none is left running.
---

# No orphan processes

## Outcome
Nothing you started (dev servers, watchers, test runners, emulators, headless browsers, tunnels, background jobs) is still running when the task ends, unless leaving it was required and is reported with owner and stop command.

## Workflow
1. Before long-running work, note the baseline: listening ports and matching processes (`ss -ltnp`, `ps`, `docker ps`, `jobs`). Never assume your port is free.
2. Track every process you start: command, PID and process group, port or URL, purpose. Prefer foreground commands with a timeout. For background ones capture the PID at spawn and keep children in one process group. Use `nohup`, `setsid` or `disown` only with a recorded stop method.
3. Clean up on success, failure, timeout and interruption (trap or finally). A dev server started to test a fix stops in the same task.
4. Before reporting done, list processes and ports again and compare with your tracked list. Stop what you started: SIGTERM the process group, wait briefly, verify the PID is gone and the port is free. SIGKILL only for your own confirmed leftover that will not stop.
5. Kill only processes provably yours (PID, command, working directory, parent, port). Never kill by name pattern, and never touch user processes, shared services (databases, caches), live deployments or another agent's work. If the owner is unclear, report it with the evidence.
6. Leave a process running only when the task or user requires it, and report command, PID, port or URL, why, owner and the exact stop command. An unreported leftover is an orphan.

## Report
`Processes: started=<commands/PIDs/ports>; stopped=<what and how verified>; left running=<none, or command + PID + port + why + stop command>; orphan check=<command>: <result>`

Nothing started: `Processes: none started`. Never claim done without the re-check result.
