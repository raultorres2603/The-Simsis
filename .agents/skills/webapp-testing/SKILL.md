---
name: webapp-testing
description: Drive a local web app in headless Chromium with Playwright and assert the outcome. Use for a deterministic UI check or a reproducible UI bug.
example-prompt: "Sign-in button does nothing after the last change. Open the app, reproduce it, and pin down the failing step."
---

# Web App Testing

Anthropic's local web-app testing pattern: short Python Playwright scripts that drive the real UI and assert an observable outcome.

## Before starting

- Check Playwright is available: `python3 -c "import playwright"`. If missing, say so and use another gate (existing test suite, or a script) instead of installing dependencies silently.
- Treat this skill as the tool for the deterministic gate in safe-code-change: the script must assert an exact observable outcome and give the same verdict on rerun.

## Choosing the approach

1. Static HTML? Read the file for selectors, write the script directly.
2. Dynamic app, server already running? Reconnaissance then action:
   - Navigate and `wait_for_load_state('networkidle')` before inspecting anything
   - Screenshot or dump the DOM to identify selectors from the rendered state
   - Act with the discovered selectors
3. Dynamic app, server down? Use the repository's documented development command on an unused
   port. Track the server or its process group, wait for readiness, and use the no-orphan-processes
   skill to tear it down. Never stop a server that was already running before this task.

## Script skeleton

```python
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page()
    page.goto('http://localhost:5173')
    page.wait_for_load_state('networkidle')  # before any inspection
    # ... act and assert: page.locator('button', has_text='Sign in').click()
    browser.close()
```

## Rules

- Always headless Chromium; always close the browser (no-orphan-processes evidence).
- Wait for `networkidle` or an explicit selector before reading the DOM. Inspecting too early is the #1 cause of false failures.
- Prefer `text=`, `role=`, or ID selectors over brittle CSS paths.
- Assert, do not just navigate: the script exits non-zero when the expected outcome is missing.
- If a change affects visual appearance or interaction, inspect the actual rendered result as well as running assertions. View screenshots or the live browser at relevant desktop and mobile sizes and affected states; inspect clipping, overlap, missing assets, legibility, interaction feedback and motion as applicable. A screenshot saved but not viewed, DOM checks, or an automated pass alone are not visual verification. Fix in-scope visual defects and recheck. Record viewports, states, findings and evidence; if blocked, report the exact blocker and unchecked scope rather than claiming visual verification or readiness.
- Console and network capture (see `examples/console_logging.py`) is the fastest route to client-side errors that never reach server logs.
- `examples/element_discovery.py` shows how to list interactive elements on a page.

This is for interactive local verification, not a substitute for the repo's own test suite; a check worth keeping permanently should be promoted into the test suite.

Source: anthropics/skills (Apache-2.0), synced 2026-12-14.
