---
name: webapp-testing
description: Drive a local web app in headless Chromium with Playwright and assert the outcome. Use for a deterministic UI check or a reproducible UI bug.
example-prompt: "Sign-in button does nothing after the last change. Open the app, reproduce it, and pin down the failing step."
---

# Web App Testing

Drive the real UI with the installed Playwright MCP and assert an observable outcome. Discover the
available MCP tools in the current harness; no Python Playwright installation is required.

## Before starting

- Check that the Playwright MCP tools are available. If unavailable, report the blocker and identify
  any appropriate existing project test or alternative used instead; do not install dependencies silently.
- Treat this skill as a deterministic gate in safe-code-change: assert an exact observable outcome
  and obtain the same verdict on rerun.

## Choosing the approach

1. Check the target and its automation permissions. Never automate the manual-only ShareTextures
   intake or any other prohibited site.
2. For a dynamic app, use an already running server when appropriate; otherwise use the repository's
   documented development command on an unused port. Track the server or its process group, wait for
   readiness, and use the no-orphan-processes skill to tear it down. Never stop a pre-existing server.
3. Navigate with the MCP, wait for an explicit ready signal, inspect the rendered page or accessibility
   snapshot, then interact and verify the expected result. Record the observed evidence and rerun.
4. Close the browser session started for the task. Do not close a pre-existing shared session.

## Rules

- Close the browser session started for the task and verify cleanup (no-orphan-processes evidence).
- Wait for an explicit ready signal before inspection; avoid assuming network idle for persistent connections.
- Prefer accessible roles, text, or ID selectors over brittle CSS paths.
- Assert, do not just navigate: report a missing expected outcome as a failure.
- If a change affects visual appearance or interaction, inspect the actual rendered result as well as running assertions. View screenshots or the live browser at relevant desktop and mobile sizes and affected states; inspect clipping, overlap, missing assets, legibility, interaction feedback and motion as applicable. A screenshot saved but not viewed, DOM checks, or an automated pass alone are not visual verification. Fix in-scope visual defects and recheck. Record viewports, states, findings and evidence; if blocked, report the exact blocker and unchecked scope rather than claiming visual verification or readiness.
- Use MCP console and network inspection to investigate client-side errors where appropriate.

This is for agent-driven verification, not a substitute for the repo's own test suite, smoke checks,
or matched FPS benchmark; a check worth keeping permanently should be promoted into the test suite.

Source: adapted from anthropics/skills (Apache-2.0), synced 2026-12-14.
