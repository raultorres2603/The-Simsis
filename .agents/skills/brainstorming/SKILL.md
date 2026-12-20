---
name: brainstorming
description: Clarify goals and choose a suitable design before creative work, making reasonable decisions autonomously and asking only when essential.
---

# Brainstorming

## Outcome

Understand the requested outcome, inspect existing context, and choose a design that fits the user
and project. The executing agent proceeds autonomously: a design conversation or explicit approval
is not a default prerequisite for implementation.

## Workflow

1. Inspect the request and relevant code, documentation, constraints, and existing patterns before
   making decisions. Do not ask for information already available in the project.
2. Identify goals, acceptance criteria, constraints, risks and meaningful alternatives. Choose the
   smallest sensible approach; state significant assumptions or trade-offs when useful.
3. Ask the user only when an essential decision cannot be inferred safely, when materially different
   outcomes are equally plausible, or when explicit authorization is required for a boundary such
   as security, cost, destructive operations, or architecture. Ask a focused question and explain
   why it matters. Otherwise make a reasonable reversible decision and proceed.
4. If the user specifically asks for a design discussion or approval before implementation, honor
   that request. For complex work, write a design or specification as required by the project; do
   not add an approval gate unless the user or a higher-priority instruction requires it.
5. For a useful second perspective, an authorized fresh-context subagent may check the design using
   `builder-check-prompt.md`. No specific subagent is required. Otherwise check it yourself without
   describing that check as independent.
6. Use the applicable planning and implementation skills, then verify the resulting behavior. Report
   assumptions, evidence and any remaining uncertainty honestly.

## Constraints

- Preserve the user's explicit decisions and existing project security and architecture boundaries.
- Do not use a question or approval request to defer an ordinary implementation choice.
- Do not claim approval, independent review, or verification that did not occur.
- A throwaway spike is not production implementation; report its limits before treating it as such.
