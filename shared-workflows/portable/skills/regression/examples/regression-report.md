# Integrated regression — <parent and assignment>

**Result:** <PASS | FAIL | BLOCKED> — <evidence-based reason>

- Repository, baseline and integrated SHA: <references>
- Run, attempt, UTC time and evidence location: <references>
- Coverage: <parent criteria, commands and journeys passed/failed/blocked/unexecuted>
- Governing rules, suite source, risk and safeguards: <references>
- Integration proof: <child → integrated change, required decisions and gate reports; exclude this assignment>
- Runtime and isolation: <build/service identities, approved environment and fixture ownership>

## Parent outcomes

| Parent AC | Contributing children | Expected outcome | Integrated checks and observed result | Evidence and gaps |
| --- | --- | --- | --- | --- |
| AC-01 | <IDs> | <behaviour> | <command or journey ID; result> | <revision-bound reference> |

## Ordered suite

| ID | Source, directory and command | Pass condition | Exit, counts and result | Evidence or blocker |
| --- | --- | --- | --- | --- |
| C-01 | <sanitised command> | <threshold> | <passed/failed/skipped/cancelled; retries> | <reference> |

Include missing or unexecuted checks and why. Preserve all attempts.

## Integrated journeys and existing behaviour

| Journey / scenario | AC IDs and risk | Preconditions and actions | Expected vs observed | Result and evidence |
| --- | --- | --- | --- | --- |
| <ID> | <interaction or preservation risk> | <synthetic setup and steps> | <outcomes> | <result, browser report and screenshots where applicable> |

## Findings and repair history

Repeat for each finding, or state None.

- G-01 — <title, severity, affected criteria and checks>
- Reproduction, expected vs actual, impact and sanitised evidence: <details>
- Attribution and repairable within existing scope: <child and evidence, or uncertainty and decision required>
- Required outcome and reverification: <checks>
- Prior attempt, builder response and current status: <resolved/unresolved with fresh evidence>

## Handoff

- Blockers and incomplete coverage: <specific prerequisite or action needed>
- Separate non-blocking triage requests: <classification, source, impact, evidence, duplicate or pending status>
- Cleanup and remaining resources: <confirmation or recovery steps>
- Final revision, checkout and runtime stability: <proof>
- Next action: <repair, resolve blocker or hand off for TEST; no human acceptance implied>
