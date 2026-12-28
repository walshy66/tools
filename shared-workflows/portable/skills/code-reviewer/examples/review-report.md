# Code Review: <issue or feature>

Outcome: <APPROVED | CHANGES REQUIRED | BLOCKED>
Repository: <repository and checkout>
Issue/parent: <references>
Base SHA: <exact SHA>
Head SHA: <exact tested SHA>
Reviewed at: <UTC timestamp>
Revision stable after verification: <yes/no, status evidence>

## Authority and Scope

- Governing documents: <paths, applicable rules, approval status>
- Assigned and independently assessed risk: <classification, source, rationale and safeguards>
- Scope/non-goals: <summary>
- Dependencies: <IDs and evidence, or None>
- Pending proposals/conflicts: <details or None; proposals are not automatically binding>

## Automated Checks

| Check | Source | Working directory | Exact command | Prerequisites/authorised resources | Required? | Exit code/result | Sanitised evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| <check> | <repo script/doc> | <cwd> | <command> | <safe setup> | <yes/no> | <code; PASS/FAIL/BLOCKED/N/A> | <artifact/reference> |

Explain inapplicable checks and blocked/skipped required checks. Never count a required skip as a pass. Preserve failed attempts rather than reporting only a successful retry.

## Acceptance Traceability

| Criterion | Parent requirement/story | Implementation | Test/evidence | Result |
| --- | --- | --- | --- | --- |
| <AC-01> | <reference> | <file:line> | <test and execution evidence> | <result> |

### TDD evidence

| Criterion / behaviour | Test and command | Builder Red: state and intended failure | Builder Green: state and result | Independent checks at head | Evidence references and gaps |
| --- | --- | --- | --- | --- | --- |
| <ID> | <test> | <failure> | <result> | <result> | <source or missing evidence> |

State applicability and justify changed expectations. Final green alone does not prove the original sequence.

## Architectural and Correctness Review

| Category | Result | Rule/criterion and evidence |
| --- | --- | --- |
| Acceptance and scope | <PASS/WARN/FAIL/BLOCKED/N/A> | <reference/reason> |
| Deep modules and contracts | <result> | <reference/reason> |
| Boundaries and composition | <result> | <reference/reason> |
| Authority and data safety | <result> | <reference/reason> |
| Failure semantics and recovery | <result> | <reference/reason> |
| Types and code quality | <result> | <reference/reason> |
| Test integrity | <result> | <reference/reason> |
| Frontend | <result> | <reference/reason> |
| Migrations and observability | <result> | <reference/reason> |
| Correctness and compatibility | <result> | <reference/reason> |
| Reuse and dependencies | <result> | <reference/reason> |
| Efficiency and maintainability | <result> | <impact and evidence> |
| Risk | <result> | <safeguards and evidence> |
| Documentation | <result> | <updates or justified no-change evidence> |

## Findings

Repeat for every required correction, or state None.

### R-01 — <Title>

- Severity: <Critical | Major | Minor>
- Acceptance criteria: <IDs where applicable>
- Location: <file:line or component>
- Repairable within scope: <Yes | No; explain>
- Problem: <actual versus expected>
- Evidence: <attribution to change and concrete impact>
- Authority: <rule, approved requirement or demonstrated engineering concern>
- Required outcome: <what must change>
- Verification: <how to demonstrate correction>

### Blockers

<Missing authority, evidence or prerequisite and exact unblock action, or None.>

### Re-review

| Previous ID | Builder response and verification or obstacle | Resolved / unresolved / superseded | Evidence at new head |
| --- | --- | --- | --- |
| <R-01> | <response> | <status> | <result and reason> |

### Non-blocking triage requests

Repeat per distinct finding, or state None. Do not include restricted information.

- Title and labels: <title>; `type:recommendation` or `type:observation`, plus `status:triage`
- Discovery context: <originating issue and revision>
- Finding, evidence and potential impact: <specific details>
- Suggested improvement and trade-offs: <where relevant>
- Status: Awaiting human assessment. Implementation is not authorised.
- Publication: <pending and reason, existing duplicate reference or confirmed URL>

## Other Gates

- Browser testing: <required/not applicable/unknown; declaration source>
- Browser evidence: <pending, or report reference and exact tested revision; no inferred pass>
- Human approval: <pending/not required under documented policy/unknown>

## Summary and Next Actions

<Why this outcome follows from the evidence; repairs/unblock actions if needed.>

This is a code-review result only. It does not authorise merge, deployment, issue closure, architectural phase approval, or bypass of required browser/human gates. Implementation changes invalidate this revision's approval.
