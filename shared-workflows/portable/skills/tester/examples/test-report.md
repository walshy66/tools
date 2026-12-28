# Browser Verification: <issue or feature>

Outcome: <PASS | FAIL | BLOCKED | NOT APPLICABLE>
Issue/parent: <references>
Repository/checkout: <identity>
Revision: <exact commit SHA>
Run ID/time: <unique ID and UTC timestamp>
Evidence location: <parent/issue/revision/attempt or standalone reference; access and retention limits>
Browser declaration: <required/not applicable; source and rationale>
Coverage: <passed / failed / blocked / unexecuted scenario counts>

## Contract and Preflight

- Governing rules/approved decisions: <repository paths and approval status>
- Testing instructions: <path>
- Risk and testing priorities: <classification, source, safeguards and any escalation>
- Concurrent isolation: <application identity, data boundaries, shared resources and conflicts>
- Required dependencies: <IDs and completion evidence, or None>
- Target origin: <approved URL; omit secret-bearing query parameters>
- Runtime provenance: <frontend/backend build or process evidence tied to revision>
- Browser/version/session: <dedicated run identity, no sensitive profile contents>
- Test identity: <synthetic role/workspace description; no credentials>
- Fixture ownership: <run-owned resource references>
- External side-effect protections: <configured controls and authorisation boundaries>
- Time/retry budget: <limit, elapsed time, retries used>
- Revision stable after testing: <yes/no; evidence>

## Repository-Prescribed Commands

| Source | Command and cwd | Authorised prerequisites/resources | Exit code/result | Sanitised evidence |
| --- | --- | --- | --- | --- |
| <testing doc/script> | <exact command, no secrets> | <isolated setup> | <result> | <reference> |

Record required commands not run and why. Do not treat them as passed.

## Scenario Results

| Scenario | AC IDs | Result | Expected | Actual | Evidence |
| --- | --- | --- | --- | --- | --- |
| <PW-01> | <AC-01> | <PASS/FAIL/BLOCKED> | <observable outcome> | <observation> | <sanitised artifact/reference> |

### <PW-01>: <name>

- Preconditions and fixture setup: <what was established>
- UI actions: <ordered reproducible steps>
- Expected versus actual: <observed result>
- Console/network evidence: <relevant sanitised details, or no relevant errors observed>
- Browser and viewport: <version and dimensions>
- Rendered screenshot inspection: <meaningful success/failure references, observed layout and interaction states, approved design comparisons or capture limitations>
- Accessibility and responsive checks: <observations or reason not applicable>
- Attempts/retries: <all outcomes and approved state resets; no discarded failures>
- Limitations: <what was not established, including invisible backend properties>

Repeat for every prescribed scenario. Explicitly identify unexecuted scenarios and blockers.

## Findings

Repeat for each confirmed defect, or state None.

### T-01 — <Title>

- Severity: <Critical | Major | Minor>
- Scenario/criterion/rule: <IDs and applicable authority>
- Repairable within scope: <Yes/No and reason>
- Preconditions: <safe synthetic setup>
- Reproduction: <ordered UI actions>
- Expected outcome: <approved behaviour>
- Actual outcome: <observed behaviour, impact and attribution>
- Evidence: <revision, browser, viewport, sanitised screenshots, console and network details>
- Required outcome: <behaviour to restore>
- Reverification: <how to demonstrate correction>

### Blockers

<Affected scenarios, including failed prerequisites, unresolved decisions and safe unblock actions.>

### Reverification after repair

- Fresh independent review: <revised SHA and approval evidence or pending>
- Prior finding IDs: <builder responses, resolved/unresolved status and new evidence per ID>
- Full mandatory rerun and related regression checks: <results and references>

### Non-blocking triage requests

- Title and labels: <title>; `status:triage` plus `type:recommendation` or `type:observation`
- Discovery context: <source issue, scenario and revision>
- Finding and impact: <sanitised evidence, benefit and trade-offs where applicable>
- Publication: <pending and reason, duplicate reference or confirmed URL>
- Awaiting human assessment; no implementation authorised.

## Bounded Exploration

<Checks attempted within issue scope and remaining budget. Distinguish binding violations from optional preferences and unrelated/pre-existing defects. State None if not performed.>

## Cleanup and Artifact Safety

- Run-owned data/session/process cleanup: <confirmed results>
- Remaining resources and recovery: <exact safe action or None>
- Sanitisation: <how sensitive capture was avoided; withheld artifacts if any>
- Unexpected implementation changes: <None, or evidence; never discard user work>

## Summary and Handoff

<Why this result follows; outstanding blockers/coverage/cleanup; concise next actions.>

This report does not authorise implementation changes, merge, deployment, issue closure, or human-gate bypass. Code review and builder repair remain separate. A changed revision requires new verification.
