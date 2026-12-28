---
name: tester
description: Verify an implemented issue through the running website using Playwright CLI, issue-defined browser acceptance scenarios, and safe repository-defined setup. Use after implementation when browser testing is required, or for an explicitly scoped browser acceptance review. Produce revision-bound PASS, FAIL, or BLOCKED evidence without changing product code, committed tests, or acceptance criteria.
---

# Tester

Independently verify the running application from the user's perspective. Prescribed scenarios are the minimum, not the limit. Check affected existing behaviour and look for unintended outcomes without inventing requirements. Test and report only. No routine human sign-off is needed for a sub-issue.

## Usage

```text
/skill:tester <issue URL or feature reference>
Repository: <checkout/worktree>
Revision: <implemented commit>
Testing instructions: <repository document>
Report directory: <approved artifact directory, optional>
```

## Authority and Boundaries

- Start at the mandatory root `AGENTS.md`. Independently resolve all applicable local instructions, standards, approved decisions and testing rules by affected behaviour and path, including the application journey even for test-only changes. Missing or conflicting mandatory authority blocks affected checks. Do not substitute another repository's rules.
- The issue defines required behaviour. Do not invent acceptance criteria, treat pending proposals as approved rules, or silently resolve contradictory expectations.
- Use Playwright CLI through the available `playwright-cli` skill. Verify the installed version/help against the repository's supported tooling before using commands. Do not silently install or upgrade tooling; unavailable tooling is a prerequisite to resolve.
- Use existing repository-defined startup, readiness, fixture, cleanup, and test commands. Inspect their side effects and prerequisites; do not invent a parallel test infrastructure or bypass documented harnesses.
- Do not change implementation, committed tests, acceptance criteria, visual baselines, or repository configuration. Do not fix failures, commit, merge, deploy, close issues, or create follow-up tickets.
- Temporary scripts, approved synthetic data, and sanitised reports are permitted. Keep them outside the implementation diff in an approved artifact location or unique temporary directory.
- A browser pass does not prove backend isolation, deletion, encryption, or other invisible invariants. Report only what was observed; use repository-required automated evidence for assertions outside browser visibility.

## Workflow

### 1. Read the issue and resolve the contract

1. Read the issue and its parent requirement where one exists, especially Browser Acceptance, Acceptance Criteria, Review Context, Dependencies, Verification and Guardrails. Derive expectations before consulting builder or reviewer conclusions. Apply parent constraints without testing undelivered sibling work. Validate risk against repository definitions; report increases, never downgrade risk. Use risk to prioritise depth, not extend the time budget.
2. Record the browser declaration and reason where applicable:
   - `Browser testing: required`: execute every prescribed scenario.
   - `Browser testing: not applicable`: verify that a concrete rationale exists, report NOT APPLICABLE without launching a browser, and do not count this as a tested pass. If the rationale conflicts with required behaviour, report BLOCKED for clarification.
   - Missing/contradictory declaration, missing scenarios, or undefined expected outcomes: report BLOCKED. For explicitly requested standalone verification, an agreed scenario contract supplied by the user is sufficient.
3. Map each scenario ID (for example PW-01) to acceptance-criterion IDs, preconditions, synthetic test data, user actions, and observable outcomes. Preserve those IDs in reports.
4. Identify prerequisite issues and setup dependencies. Do not test an incomplete dependent journey as though its prerequisites had been delivered.
5. Separate required acceptance from optional nearby exploration. Do not add obligations based only on personal UI preferences.

### 2. Preflight the environment and revision

Record exact repository/revision, target URL, browser version/session, fixture ownership, and the evidence that connects the running app to the intended revision.

- Resolve the supplied commit and inspect checkout status. A local HEAD alone is not evidence that an existing server is serving that commit.
- Use documented build/deployment provenance or start the documented app from the stable reviewed checkout and record the process/build identity. Account for both frontend and backend where applicable. If an existing server cannot be tied to the revision, report BLOCKED rather than testing stale code.
- Do not reset, stash, discard, or clean user work. Uncommitted implementation changes or concurrent rebuilds that make provenance ambiguous prevent a revision-bound pass.
- Inspect setup and test commands before execution. Confirm ownership and authorisation for any database reset, container/volume deletion, migration, seeding, or external write. Do not remove an unfamiliar resource to fix a conflict.
- Verify the approved origin, readiness, dedicated test account, role/workspace, synthetic data, and cleanup rules. Normal actions within an already authorised isolated environment do not require repeated permission.
- Do not use production, personal authenticated browser profiles, real client data, or real external destinations without explicit authorisation. Do not print credentials or read unrelated browser sessions.
- Confirm controls that prevent unintended emails, payments, approval-triggered connector writes, and other external side effects before exercising those actions. A test account alone does not make external writes safe.
- Use the repository-prescribed browser configuration and a run-specific session. Never attach to an existing personal session merely because it is logged in.
- Follow approved repository or issue limits. Default to a 30-minute ceiling and at most one safe diagnostic retry per failed scenario. Reserve time for mandatory verification, evidence and cleanup. Stop when evidence is sufficient; never rerun until green. Mark unfinished mandatory scenarios BLOCKED when time expires.

Missing credentials, uncertain authorisation, unavailable infrastructure, or unsafe setup means BLOCKED, not permission to skip browser testing or substitute a different environment.

### 3. Isolate concurrent execution and test data

Identify the run's application processes, endpoints, browser session, accounts, workspace and data boundaries. Use independently identifiable instances where necessary. Share infrastructure only where explicitly supported and isolation is verified. Use unique synthetic records per run. Never assume an occupied port serves this worktree, terminate another worker's process or reset shared state. If isolation cannot be established, identify the conflicting resource and defer affected scenarios as BLOCKED. Continue independent checks where safe.

- Create only the synthetic records required by the scenarios using approved fixtures/setup mechanisms. Track run-owned IDs and resources for scoped cleanup.
- API/database setup is acceptable for preconditions when the repository authorises it; it must not replace UI behaviour under test.
- Use role/workspace combinations required by acceptance. Do not elevate privileges or bypass auth to make a journey work.
- External fakes are acceptable only where the agreed test level explicitly prescribes them. Do not mock the behaviour under acceptance or describe a mocked flow as real connector acceptance.
- Store temporary helper scripts and sensitive session state outside Git; keep credentials out of script contents and reports. Respect repository secret-handling instructions.

### 4. Execute prescribed browser scenarios

Load the `playwright-cli` skill and use its supported commands for navigation, snapshots, interaction, console/network inspection, and screenshots. Follow repository instructions for running existing Playwright tests when required; those tests do not replace the browser walkthrough.

For each scenario:

1. Establish its preconditions independently; do not rely on undocumented leftovers or order-dependent state.
2. Operate the UI using current snapshots and meaningful element targets. Refresh stale references instead of clicking arbitrary coordinates until something works.
3. Check the expected outcome after each meaningful transition. A successful click or HTTP response is not proof of the final user outcome.
4. Where specified, verify persisted values after reload or a fresh session. Do not impose persistence on flows intentionally designed to be browser-memory-only.
5. Inspect relevant console/network activity to explain failures. Distinguish expected negative-path errors from unexpected defects; do not fail a scenario solely because an unrelated console warning exists.
6. Record PASS, FAIL, or BLOCKED with actual versus expected behaviour and evidence. Treat missing observable evidence as uncertainty, not a pass.

Do not use JavaScript, storage mutation, direct API calls, or DOM edits to bypass the UI action being tested. Read-only inspection is allowed. Approved fixture setup is separate from the journey itself.

A reproducible acceptance violation is FAIL. Inability to execute or observe safely is BLOCKED. Preserve every failed attempt, diagnostic retry, and state reset. A later pass does not erase a failure; unresolved intermittent acceptance failures cannot yield an overall PASS.

After a failure, complete other independent scenarios where safe and return findings together. Mark dependent scenarios BLOCKED with the failed prerequisite, not as additional product failures.

### 5. Verify visual integrity and explore nearby behaviour

For applicable UI changes, inspect rendered screenshots at meaningful transitions and supported viewports. Check clipping, overlap, alignment, responsive layout, readability, keyboard navigation, focus, labels, validation feedback and relevant loading, disabled, empty, error and success states. Compare with approved designs and accessibility standards, not personal taste. DOM snapshots and successful interactions alone do not establish visual correctness. Prioritise required checks before optional exploration.

Only after prescribed scenarios have been attempted, and within the remaining budget, explore nearby validation, keyboard interaction, empty/loading/error states, or responsive behaviour relevant to this issue.

- Select relevant failure paths: invalid and boundary input, duplicate submissions, interruptions, unexpected sequences, recovery, permitted role and session transitions, cross-screen consistency, authorised concurrent interactions and approved service-failure simulations. Check related existing journeys. Stay within authorised actions; do not roam the application or conduct an unsolicited security assessment.
- Separate optional observations from required scenario outcomes.
- If exploration establishes a violation of an existing acceptance criterion or binding safety rule, record the linkage and count it as a failure. Optional preferences do not silently become new acceptance criteria.
- Report unrelated/pre-existing defects separately. Do not expand the task or create tickets automatically.

### 6. Preserve evidence, clean up, and determine outcome

- Retain sanitised screenshots of meaningful successful outcomes where applicable and failures where safe, not every click. Record browser, viewport, scenario, criterion and revision. Include relevant persistence and responsive states. Explain capture limitations; unavailable mandatory evidence prevents PASS.
- Capture useful failure evidence: exact reproduction steps, expected/actual results, sanitised screenshots, and relevant console/network details. Collect traces/video only where approved and safe; they can contain tokens, headers, payloads, and sensitive screenshots.
- Prevent sensitive capture where possible. Do not publish raw traces or session state as ordinary artifacts. If evidence contains secrets, withhold it, report a sanitised description, and follow repository secure-artifact handling instructions.
- Cleanup only tracked run-owned data, sessions, and processes through approved mechanisms. Never close all browsers, delete shared containers, or stop a server you did not start without explicit authorisation.
- Preserve useful non-sensitive evidence before cleanup. Record incomplete cleanup and recovery actions; do not destroy evidence or claim cleanup succeeded without confirmation.
- Recheck revision/provenance and checkout status. A changed revision or unexpected implementation mutation prevents a valid pass; do not discard changes to hide it.

Determine the overall result:

- **PASS**: all required scenarios and prescribed browser test commands passed on the proven revision, no unresolved attributable defects or acceptance/safety violations remain, and required cleanup completed.
- **FAIL**: one or more confirmed attributable defects, acceptance violations or binding safety violations occurred. List any additional blocked/unexecuted scenarios; FAIL does not imply complete coverage.
- **BLOCKED**: no confirmed acceptance failure was established, but required checks could not finish safely or reliably, provenance is uncertain, or required evidence/cleanup is incomplete.
- **NOT APPLICABLE**: the issue explicitly declares browser testing not applicable with a valid rationale; no browser verification was performed.

If any requirement for PASS is unmet, do not return PASS. Report coverage, blockers, and cleanup independently so a failed run cannot hide unfinished checks.

### 7. Classify findings and support automated repair

- Give confirmed defects stable `T-01` style IDs. Critical denotes serious safety, isolation or integrity impact; Major denotes substantial functional or usability impact; Minor denotes a genuine limited defect. All demonstrable introduced or exacerbated defects count as FAIL, even minor ones. Distinguish pre-existing problems from changes using available evidence; never guess attribution.
- Return all findings together using the report fields. Mark only concrete, authorised in-scope corrections repairable. Tell the original builder the required outcome and how to reproduce and reverify it, not how to implement it. State the decision or prerequisite needed for anything outside authority. Continue safe independent checks.

#### Reverification after repair

After implementation changes, prior approvals are stale. The automated sequence requires fresh independent code review before fresh browser verification. Reconfirm the running revision, rerun all mandatory scenarios and commands, check for regressions and reconcile each prior ID against the builder's response with new evidence. Preserve previous attempts. The caller coordinates the shared three-repair limit across gates and restarts; a diagnostic retry is not a repair.

### 8. Hand off non-blocking triage

For material evidence-based Recommendations (optional improvements with trade-offs) and Observations (unrelated pre-existing concerns), return standalone GitHub issue requests to the authorised publisher. Omit preferences and speculative improvements. Check existing issues and earlier rounds for duplicates before publication. Use `status:triage` plus `type:recommendation` or `type:observation`. Reference the source issue without parent linkage, assignment, execution labels or implementation authority. Follow disclosure restrictions. Retain pending requests and reasons if publication is unsafe or unavailable. Never claim unconfirmed publication. Triage does not block delivery or initiate repairs.

### 9. Write the durable report

Use [examples/test-report.md](examples/test-report.md). Use an approved evidence location outside the implementation worktree, organised by parent, sub-issue, revision and unique attempt (standalone run ID where applicable). Never overwrite earlier runs. If no location is supplied, use a unique temporary directory and flag any retention limits. Hand off accessible references to the controlling session for retention through final human acceptance, subject to repository security and retention rules. Return the full path, overall outcome, coverage counts, and concise findings.

The report must identify the issue, exact revision, runtime provenance, environment, scenario/criterion IDs, observed outcomes, evidence, retries, exploration, and cleanup. Do not include secrets or real customer data.

No result authorises merge, deployment, issue closure, or architectural phase approval. Builder repair and Crosby routing are separate workflows. Any implementation change requires verification of the new revision; do not reuse stale results.

## Quality Checks

- Were issue criteria and repository authority resolved without importing another project's rules?
- Was the running frontend/backend tied to the intended stable revision?
- Were environment, accounts, side effects, fixture ownership, and cleanup authorised?
- Were required scenarios performed through the UI, with no bypass or acceptance-invalidating mock?
- Were actual outcomes verified rather than inferred from successful actions?
- Are failures, blocked coverage, diagnostic retries, and optional observations distinct?
- Is evidence useful and sanitised, with no secret-bearing traces or session state exposed?
- Did only run-owned resources get cleaned up, with remaining recovery needs reported?
- Was the implementation left unchanged and the durable report path returned?

## Examples

- **Happy path:** PW-01 creates and saves configuration through the UI, reloads, and observes the expected values. Record PASS with the revision and evidence; do not infer unrelated permissions or retention guarantees.
- **Product failure:** PW-02 expects a validation message but the form silently discards the input. Record FAIL, capture sanitised evidence, and return to the caller without editing code.
- **Blocked setup:** the required account is unavailable or the server's build cannot be identified. Record BLOCKED; do not attach to a personal browser or use privileged credentials as a substitute.
- **Not applicable:** a documentation-only issue explicitly excludes runtime changes and supplies a coherent reason. Record NOT APPLICABLE, not PASS.

## Related Workflows

- `breakdown` supplies identified acceptance criteria and the browser contract.
- `code-reviewer` assesses source changes and architecture; its approval does not establish browser acceptance.
- `playwright-cli` provides browser command guidance; repository instructions remain authoritative for environment and safety.
- Crosby invocation, dependency gates, and bounded repair orchestration are separate runtime work, not implemented by this skill.
