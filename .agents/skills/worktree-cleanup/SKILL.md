---
name: worktree-cleanup
description: Use whenever an agent creates, uses, or inherits a Git worktree, at the end of a parallel task, after a PR merges, or when the user cannot switch branches because a branch is already used by a worktree. The creator of a worktree must remove it before reporting done and prove the branch is free, so no leftover copy blocks GitHub Desktop or branch switching.
example-prompt: Agents left a worktree behind and GitHub Desktop says this branch is already used by a worktree. Clean it up safely and make sure it cannot strand the branch again.
---

# Worktree cleanup

## Outcome

No agent-created Git worktree (a second working copy of the same repo, sharing its history) is left behind after its task ends. A branch is never stranded in a leftover copy, so switching branches in GitHub Desktop or the CLI always works. Cleanup is local only, verified, and safe to rerun.

## Root rule: creator removes

- Whoever creates a worktree owns removing it, in the same task, before reporting done. Never report a task finished while your worktree still exists unexplained.
- Lead names the worktree remover in the delegation whenever parallel work uses worktrees; the default remover is the agent that created each worktree.
- Removing a worktree never deletes its branch or commits. Branch deletion stays with pr-branch-cleanup; worktree removal here only frees the branch.

## When

- Immediately after creating a worktree, note its exact path and the remover in your task notes and report.
- At the end of every task that used a worktree: after work is committed and pushed (or the PR is merged), after QA/Reviewer checks are done, and before the final report.
- When the user reports "already used by worktree" errors, or a folder was deleted by hand and Git still lists a stale worktree.
- Not mid-task while the worktree is actively being edited, reviewed, built, or tested, unless Lead ends the task.

## Workflow

1. List what exists: `git worktree list --porcelain` from the main repo. Note each path, branch, HEAD, and any `prunable` flag. The first entry is the main worktree; never remove it.
2. For every non-main worktree you own or are asked to clean, check safety before touching it:
   - Working tree clean: `git -C <path> status --porcelain` is empty. Dirty means stop: keep it and report the dirty files as the reason.
   - Work accounted for: commits are pushed (`git -C <path> log @{u}..HEAD` empty when an upstream exists) or proven merged by the PR record. Unpushed or unaccounted commits mean keep it and report.
   - Nothing running inside it: no build, dev server, test, or editor process from this task still uses that path. Stop your own processes first (no-orphan-processes). Never kill processes you do not own.
   - The task really is over: merged, closed by Lead, or Lead/user explicitly asks for removal.
3. List the exact worktrees to keep or remove and confirm ownership before acting. Keep worktrees without an upstream unless the commits are proven merged.
4. Remove properly, never by deleting the folder by hand:
   - `git worktree remove <path>` from the main repo. This deletes the folder and unregisters it in one step.
   - Never use `--force` unless the user or Lead explicitly authorizes discarding that worktree's uncommitted work, and the report states that authorization.
   - If the folder is already gone (deleted by hand, by GitHub Desktop, or by a crashed tool), the record is stale: `git worktree prune` clears only those already-missing folders and frees their branches. Never delete a folder yourself and stop there; always finish with remove or prune so Git's record matches disk.
5. Verify after removal: `git worktree list` no longer shows the path, `git branch --list <branch>` shows the branch itself still exists (removal never deletes branches), and the main worktree is still clean. Rerunning the cleanup must be a no-op.
6. If a leftover worktree belongs to another agent's active task, do not remove it: report path, branch, and owner task to Lead instead.

## Creating worktrees (so cleanup stays easy)

- One worktree per branch/task, outside the main checkout (a sibling folder such as `../<repo>-<slug>`, or the repo's documented worktrees directory). Never nest a worktree inside the main working tree.
- Record path, branch, purpose, and remover at creation time, in the task report or plan.
- Prefer one worktree reused for its branch over creating near-duplicates under tool-specific temp paths (`/tmp/...`, tool cache folders). If a tool creates one for you, you still own its removal.

## GitHub Desktop note

GitHub Desktop cannot remove linked worktrees and refuses to check out a branch that any worktree holds, even a stale record whose folder is gone. The fix is always at the Git level: `git worktree remove <path>` for live folders, `git worktree prune` for already-deleted ones. Telling the user to delete the folder in a file manager recreates the stale-record problem.

## One remover per worktree

Exactly one agent removes each worktree (its creator by default). Other agents verify and report; they do not race to remove the same copy. Lead sweeps leftovers only when the creator is gone or the user asks for a sweep, with the same safety checks.

## Roles

- Lead: names the remover per worktree in the delegation, requires the Worktrees evidence line before reporting done, and never reports a development finished with unexplained leftover worktrees.
- Planner: names expected worktrees, their branches, and the removal check in acceptance checks.
- Builder: removes every worktree it created for coding tasks, after commits are pushed or Lead confirms the PR merged.
- Reviewer (QA): verifies no leftover worktree holds a merged or finished branch; removes only worktrees Lead named Reviewer to remove.
- DevOps: removes worktrees it created for release/preview work, after deployment confirms nothing needs them.

## Report (required evidence line)

Every delegated-task report for work that used a worktree must include:

`Worktrees: checked=<paths found>; removed=<paths or none>; pruned stale=<paths or none>; kept=<path: reason, or none>; verified=<command>: <result>`

Or, when the task used no worktree: `Worktrees: none used`.

Never claim cleanup is done without the verification result. A kept worktree with a stated, checkable reason is a correct outcome, not a failure. Close the loop with pr-branch-cleanup: once the worktree is removed, the freed branch can be deleted there if its PR merged.
