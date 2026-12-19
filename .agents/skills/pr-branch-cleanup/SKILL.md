---
name: pr-branch-cleanup
description: Use at the end of every Git task and when a PR merges or closes. Delete local branches whose PR is confirmed merged, never the current, default, or unpushed branch.
---

# PR branch cleanup

## Outcome
No local branch is left behind after its pull request (PR) is merged. Local only by default, proven by the PR record, safe to rerun. A branch that cannot be proven safe is kept and reported.

## When
At the end of every task that created or used a branch, and whenever a PR is merged or closed. Not while the branch is still needed for fixes, QA or deployment.

## Workflow
1. Working tree must be clean (`git status --porcelain`). If dirty, skip the cleanup and report why.
2. `git fetch --prune origin` (use the real remote name).
3. Find the default branch (`git symbolic-ref refs/remotes/origin/HEAD`); never assume `main`.
4. Candidates are local branches whose PR is **merged**, proven by the PR record (`gh pr list --state merged --json number,headRefName,mergedAt,baseRefName`, `gh pr view`, or GitHub MCP), not by name or message. Without PR tooling, `git branch --merged <default>` is a hint only: squash and rebase merges do not appear there. Closed-unmerged branches are kept unless the user names them.
5. Skip and report with the reason when a candidate:
   - is the current, default or protected branch (`main`, `master`, `develop`, `release/*`, `hotfix/*`, repo-documented names);
   - is held by a worktree still in use (`git worktree list --porcelain`). A finished task's worktree is removed first with worktree-cleanup, then re-check. Never delete a worktree folder by hand;
   - has unpushed commits (`git log origin/<branch>..<branch>` must be empty; if the remote branch is gone, require the merged-PR record and no unique local commits);
   - has an unreadable PR record, or a PR head name that differs from the local branch.
6. List the exact branches to keep or remove and verify task ownership before acting. If the remote branch was pruned and there is no reliable merged head to compare, keep the local branch.
7. Delete locally: `git branch -d <branch>`. Use `-D` only when the PR record proves a squash or rebase merge and step 5 passed. Switch to the default branch first if needed. Never delete the remote branch unless the task asks.
8. Verify: `git branch --list` shows them gone, the tree is clean, a rerun is a no-op.

## One deleter per task
One agent per task deletes (the one that created the branch by default). Others verify and report.

## Report
`Branches: checked=<default branch; merged PR branches found>; deleted local=<names or none>; skipped=<name: reason, or none>; remote deleted=<none or names>; verified=<command>: <result>`

No branch used: `Branches: none used, no PR branches found locally`. Never claim done without the verification result. A skipped branch with a checkable reason is a correct outcome.
