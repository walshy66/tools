---
name: regression
description: Verify a complete integrated build against its approved parent outcomes, cross-feature journeys and existing behaviour. Use for the final automated regression assignment after implementation integration. Report revision-bound PASS, FAIL or BLOCKED without repairing the build.
---

# Integrated regression

Answer one question: does the integrated revision deliver the agreed feature without breaking affected existing behaviour? Verify the running or built product where applicable, not just the status of individual assignments.

## 1. Establish authority and limits

- Read the approved parent, regression assignment, implementation outcomes, dependencies and referenced decisions. Start at the mandatory root `AGENTS.md`. Follow all applicable path and capability routes, including test, isolation, risk and evidence requirements. Derive expectations independently before comparing with earlier reports.
- Verify and report only. Do not edit product files, committed tests, configuration, baselines, criteria or issue state. Do not commit, integrate, deploy, dispatch repairs or grant human acceptance. Use only approved disposable test resources and external evidence storage.
- Do not repeat the architectural review, audit unrelated functionality or redesign the product. Stop optional investigation once the relevant question is answered. Never narrow the mandatory suite to fit the apparent scope of the change.

## 2. Prove the integrated revision

Record the repository, pre-feature baseline, exact integrated commit, checkout status and run identity. Confirm every required implementation is included using integration records or equivalent evidence, accounting for squash or rebased commits. Verify prerequisite decisions and required child gates. Exclude this regression assignment itself and subsequent human acceptance from prerequisites. Issue labels alone are not proof.

Use a stable checkout without pending implementation changes. Establish which build, services, data schema and configuration are under test. Tie running components to the integrated revision or documented compatible versions. A branch name, listening port or child pass is insufficient. Missing integration, ambiguous provenance or missing mandatory approvals block a pass. Never discard local work to obtain a clean checkout.

## 3. Map outcomes and interaction risks

- Map every parent AC ID to contributing children, observable outcomes and the checks that establish them on this revision. Preserve IDs. Distinguish the evidence needed for automated delivery from the human's final judgement. Do not tick the parent's checkboxes. Flag missing or contradictory expectations rather than inventing them.
- Use the actual integrated changes, affected consumers, shared state and repository risk rules to identify where independently correct changes can interact. Record the risk and reason for each selected journey. Never downgrade assigned risk. Prioritise consequential failures and changed boundaries over speculative permutations.
- Earlier evidence helps target checks. Reuse it only when matched to the exact integrated revision, environment and requirement, and when the repository permits it. Never substitute child reports for the full suite or fresh checks of affected interactions.

## 4. Run the complete approved suite

Resolve the repository's required commands, order, working directories and pass conditions against the regression assignment. Include mandatory repository checks omitted by the assignment. Resolve conflicts before affected execution. Missing commands, tooling or permissions are blockers, not permission to invent alternatives.

Inspect prerequisites and side effects first. Use authorised isolated services, synthetic data, unique sessions and run-owned fixtures. Protect other workers' resources. Never repurpose a personal session, reset shared data, bypass a harness or trigger real external effects. Defer conflicting checks and name the resource needed.

Run the complete approved suite in order. Record each command, exit status, counts, failures, skips, cancellations and evidence. Apply documented thresholds; an exit code alone is not proof. Check expected tests were discovered. Never weaken checks, suppress failures, update snapshots or retry until green. Preserve all attempts. Continue safe independent checks after failures; mark dependent or unfinished checks BLOCKED with reasons.

## 5. Exercise integrated journeys and preserved behaviour

Test end-to-end outcomes that cross changed boundaries. Select relevant examples, not a universal checklist:

- Create through one path, edit through another, then search, reload or consume the result. Check existing records as well as new ones where affected.
- Confirm changed permissions apply consistently across relevant journeys using approved synthetic roles. Verify invisible invariants with the required non-browser checks.
- Exercise relevant invalid inputs, interrupted transitions, duplicate actions, retries, recovery and partial failures using approved simulations. Check for stale state, lost updates or duplicate effects.
- Recheck affected existing workflows, shared components, public contracts and compatibility promises. Compare unexpected behaviour with the approved baseline where safe. Do not attribute a pre-existing problem to this build without evidence.

Where browser verification applies, follow the `tester` skill on the integrated build. Preserve mandatory scenario IDs. Inspect meaningful rendered states, retain sanitised success and failure evidence, and record actual outcomes. Do not replay every child walkthrough by default or infer UI success from unit tests. Respect approved bounds; optional exploration must not crowd out mandatory verification.

## 6. Report defects and route repairs

Return all confirmed defects together with stable `G-01` style IDs, severity, affected criteria and journeys, reproduction steps, expected versus actual results, impact, evidence and required outcome. Distinguish introduced, exacerbated, pre-existing and uncertain findings. Name a responsible child only when supported by evidence. Do not assign a cross-child defect to the last contributor by default.

Mark only concrete defects within an identified builder's existing authority as repairable. Return those to the original builder through the caller. Otherwise state the precise decision needed. The caller owns the existing three-attempt repair budget across gates and restarts; regression never resets it. Do not wait for routine human confirmation.

Separate material optional improvements and unrelated observations from failures. Supply sanitised standalone triage requests to the authorised publisher, with source, impact, evidence and duplicate references if known. Use `status:triage` and either `type:recommendation` or `type:observation`. Respect restricted disclosure. No automatic assignment, repair, parent linkage or blocking for triage. Omit preferences.

## 7. Reverify after corrections

A changed implementation invalidates prior approval for that revision. Require fresh independent code review and applicable browser verification of the repair before reintegration. On the new integrated revision, repeat provenance checks, the full approved suite and all mandatory journeys. Reproduce prior findings, reconcile builder responses by ID and check for new regressions. Preserve earlier attempts separately. A later pass alone does not explain an intermittent failure.

## 8. Close the run and hand off evidence

Clean up only run-owned fixtures, sessions and processes through approved mechanisms. Record failures and safe recovery steps. Recheck revision, runtime identity and checkout status; unexpected changes invalidate attribution to the intended revision.

Use [examples/regression-report.md](examples/regression-report.md). Store sanitised evidence outside the implementation worktree by parent, revision and attempt. Supply accessible references and concise findings to the controlling session. Preserve evidence through human acceptance subject to repository retention and security rules. Never include credentials, personal data or raw sensitive traces.

- **FAIL:** A confirmed product or mandatory quality violation is attributable to the stable integrated revision. Include all remaining blockers and untested coverage. Severity does not waive a defect.
- **BLOCKED:** No attributable failure is established, but integration, authority, environment, provenance, required coverage, cleanup or evidence is incomplete. If provenance fails, preserve observations without claiming a product verdict against the intended revision.
- **PASS:** All required integrations, controls, commands and journeys are evidenced on the stable revision, applicable parent outcomes are demonstrated, required cleanup is confirmed and no unresolved mandatory failures remain. No partial pass.

Only PASS supports handoff for the parent to enter TEST once all children are DONE. The caller owns that transition. Human acceptance, closure and release remain separate.
