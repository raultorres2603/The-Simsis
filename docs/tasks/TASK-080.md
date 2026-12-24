# TASK-080 — Security audit

## Status

in-review

## Scope

Audit of the whole project and correction of what it found, as specified in [TASK-080](../specs/TASK-080-security-audit.md).

## What changed

- **Added:** limits of connections for each account, of messages and of changes of name; limits of size and characters in what an
  account stores; a pace for looking up signing keys; `ALLOW_GUESTS` for the local smoke job.
- **Changed:** a room refuses a socket without a valid token.
- **Removed:** the entry of guests, and three advisories of a development tool.

## Evidence

See [the report](../reviews/TASK-080/security-report.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- Four findings wait for a decision of the owner: S-08 to S-11.
- No hosted project exists yet, so its settings were not reviewed.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
