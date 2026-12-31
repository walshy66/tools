# Crosby 2.0

Crosby is a Pi extension that coordinates implementation, independent verification and repairs using native T3 Code sessions or Herdr panes. For GitHub builds, the parent and its sub-issues define the work. Crosby retains progress locally and stops for human acceptance after integrated regression passes.

## Install Crosby

For the installing agent: use the user’s chosen local checkout. Configure this machine, not the shared source. Preserve existing settings and ask before changing the target project.

1. Keep the tools checkout intact: Crosby resolves `shared-workflows/manifest.json` and its skill files relative to the extension. Copying only the extension folder breaks preflight. Add the absolute path to `shared-workflows/pi/extensions/crosby/index.ts` in that checkout to the `extensions` list in `~/.pi/agent/settings.json`. Preserve existing entries. For project-only use, link the `crosby` directory into the project’s `.pi/extensions/` instead. Choose one method.
2. Reload Pi and check that `/crosby` is listed. In T3 Code, try `/crosby demo` to see the dashboard without launching workers.
3. Before a real run, check [repository setup](#repository-setup-required-before-a-real-run) and the [GitHub contract](#github-contract). Use a top-level Pi session with native delegation in T3 Code, or a Pi session in Herdr. Ensure workers can access the managed worktrees, required [skills](../../../../README.md#category-1--primary-development-workflow) and project tooling. GitHub builds need Git and authenticated GitHub CLI access. Browser checks need Playwright CLI.

Installing Crosby does not register the skill catalogue, configure a project or authorise a build. Implementation requires `tdd` and `code-reviewer`, integrated verification requires `regression`, and browser checks require `tester`. Check that the required skills are available to workers; do not enable unrelated categories. If the checkout moves, update the local registration.

## Commands

```text
/crosby #129
/crosby resume #129
/crosby --watch
/crosby push #129
/crosby review #129
```

Run from the repository checkout that owns the issue. Crosby compares the checkout's `origin` URL with the GitHub issue repository and fails closed on a mismatch. No folder-routing label is required.

## T3 dashboard

`/crosby dashboard` locates this session’s live page. Crosby leaves visible matches alone, reuses a previous dashboard tab in place where permitted, and never requests a new preview tab. For first use, paste the local address into T3’s docked browser. If necessary, select the Crosby tab in T3’s browser panel or paste the supplied local address there. T3 controls docking. The active title links to the current native session once confirmed; role links retain earlier sessions during hand-offs.

`/crosby demo` opens a separate read-only synthetic team calendar build. The 84-second loop advances every six seconds; no workers, live session links, GitHub writes or operator decisions are involved. Repeating the demo command reuses its endpoint. `/crosby demo stop` or session shutdown stops playback without stopping the real build.

## GitHub contract

Review the [label bootstrap script](../../../../scripts/bootstrap-github-labels.sh) before use. With permission to change repository labels, run `./scripts/bootstrap-github-labels.sh OWNER/REPO` from the tools checkout. It does not migrate existing issues. Labels include:

- `type:parent`, `type:child`
- `status:ready`, `status:execute`, `status:ready-to-build`, `status:building`, `status:review`, `status:test`
- `mode:afk`, `mode:hitl`

Completed **children** are closed after verified integration. The parent stays open for human acceptance and manual closure. Builds with a final regression assignment use `status:test` after it passes; builds without one use `status:review`. A partial or blocked build is explicitly **not ready for review**, with the reason, affected issue, evidence, required assistance, and resume action.

Child bodies retain `Outcome`, `Acceptance Criteria`, `File Scope`, `Verification`, and `Guardrails`, and also require:

- `Review Context`: repository rules/approved decisions, parent reference, scope/non-goals and required coverage.
- `Dependencies`: explicit prerequisite `#issue` IDs within the parent build, or `None`. Forward references are ordered; unknown/self/cyclic dependencies block affected tasks. List order does not invent dependencies.
- `Browser Acceptance`: exactly `Browser testing: required` or `Browser testing: not applicable`. The latter requires a concrete reason; missing tooling/accounts is a blocker, not an exemption. Required `### PW-01: ...` scenarios link known AC IDs and include Preconditions/test data, User actions, and Expected outcomes.

Use [breakdown](../../../portable/skills/breakdown/SKILL.md) and the [child template](../../../portable/templates/issue-slice-template.md). Plan unattended children (`mode:afk`), including final regression. Existing `mode:hitl` work requires explicit reconciliation. Browser steps must never be placed in command-only `Verification`. Malformed/legacy contracts block explicitly; Crosby does not invent acceptance criteria or silently skip a missing declaration. Update existing issues through an approved contract-migration step before resuming. Legacy closed automated issues without durable completion evidence also require explicit reconciliation rather than being trusted or rebuilt automatically.

Parent issues need `Review Context`, identified `Acceptance Criteria`, and `Browser Acceptance` for the combined deliverable (explicitly not applicable with reason when no cross-issue browser journey applies). Use [requirement](../../../portable/skills/requirement/SKILL.md) and the [parent template](../../../portable/templates/prd-template.md). Existing parents without those sections need an approved addition.

`model:` and `thinking:` labels set builder launch settings when valid; unavailable labels fall back to the authenticated parent's allowlisted candidates. Optional `CROSBY_REVIEWER_MODEL`/`CROSBY_REVIEWER_THINKING` and `CROSBY_TESTER_MODEL`/`CROSBY_TESTER_THINKING` configure verifier routing through the same available-model assessment. Fresh context is mandatory, a different provider is not.

See the [model selection policy](../../../references/model-selection.md). Pi checks supported effort, image input for visual checks and authentication. Two durable retries apply to recognised transient pre-dispatch authentication failures per task, role, model and error. An uncertain launch is not a safe retry.

## Herdr layout

The control tab remains interactive: `/crosby` schedules session-owned background supervision and returns immediately, so normal prompts are processed while builders/reviewers/testers work. A second Crosby invocation in the same session is rejected while supervision is running rather than creating a duplicate run. After settlement, an explicit invocation drains/stops the previous idle queue monitor before replacing it. Errors remain visible; returning from the command is not build completion. Session shutdown/reload aborts supervision and suppresses late completion notices; it does not kill retained worker panes or waive verification. Reload/restart the trigger session to load a runtime fix, then explicitly resume the retained parent when workers are safely settled; do not start a duplicate pilot. Inside Herdr, the first run opens a live dashboard to the right of the trigger pane. Reruns from that trigger pane reuse the dashboard and switch it to the latest run without restarting its renderer or stealing focus. The pane binding persists across Pi reloads/restarts; a confirmed closed pane is replaced. Dashboards opened before pane reuse was introduced are not automatically adopted and can be closed manually. Each child worker opens in a separate tab labeled `Crosby #<issue-number>` without stealing focus. Independent reviewer and tester agents start in fresh sibling panes within that tab; repairs trigger fresh verifier contexts, not the builder reviewing its own conversation. The completed-parent gates use a parent-labelled tab. Panes and worktrees are retained for inspection.

The control terminal shows deduplicated, bounded one-line transitions. The adjacent dashboard and durable records retain the full queue, gate stages, findings, recovery actions, and evidence. Windows startup acknowledges prompt submission, including one Enter recovery for a prompt left in the editor; it never retransmits the prompt.

## Safety and recovery

Crosby retains managed parent/task worktrees, durable registry state, explicit `crosby_worker_report` completion, scope validation, declared verification, and serial integration. Worker launch configures environment before prompting. On Windows, Pi uses the shell-native launch path with validated arguments; failed launches retain the tab and evidence for inspection.

Crosby does not automatically push, create a PR, deploy, or close a parent. Explicit `push` requires current parent/child contract fingerprints and revision-bound parent approval, and publishes the verified SHA from the retained parent worktree. `review #parent` resumes the enforced review flow.

For native T3 builders, only a matching terminal Pi task result with no pending runs and a recognised network error permits one automatic retry of a build or repair turn. The retry goes to the original thread with the same assignment, checkout and model settings. It does not consume an implementation repair. An interrupted builder waits for explicit resume. Missing or contradictory results, cancellation, unknown failures and exhausted retries require inspection; never launch a replacement on uncertainty.

If interrupted after switching to a parent repair branch, explicitly resume the build. Crosby checks the reserved attempt, build contract, expected branch, clean child and parent revisions, and original branch ancestry before continuing. Recovery never creates a branch or resets a checkout. If verification fails, inspect the retained state instead of clearing the reservation. Successful recovery still requires fresh child gates and integrated verification.

## Enforced gates and repair policy

```text
Validate contract/dependencies → builder completion
  → independent code-reviewer (safe repository checks + architecture)
  → independent tester when required
  → validate exact revision/contracts/evidence → integrate verified SHA → close child
Implementation complete → integrated regression → ready for human acceptance
```

The reviewer inspects repository commands and prerequisites before executing; Crosby does not blindly rerun potentially destructive shell commands during integration. Missing/failed/stale reports, skipped required commands, missing browser scenarios, unsettled verifiers, or implementation mutation prevent integration. No manual-completion or resume shortcut bypasses these gates.

- **Three automatic repair attempts per child**, persisted and shared across code-review, browser, and attributable parent-integration defects. Initial implementation is not a repair attempt. Resume does not reset the budget.
- Only concrete, in-scope defects go back to the builder. Scope/requirement decisions, permissions, unsafe/missing infrastructure and exhausted attempts require explicit assistance.
- Parent defects with explicit child-scope attribution return to that child, advance its retained worktree to the parent with a clean fast-forward-only operation, and rerun child and parent gates. Ambiguous/cross-cutting failures are blocked for diagnosis, not assigned speculatively.
- Sequential execution skips waiting tasks to run independent tasks; dependents cannot start until prerequisites are completed.

## Repository setup (required before a real run)

Follow the target repository’s applicable instructions, approved decisions and testing documentation.

The committed `.pi/crosby.json` must contain version `1` and a non-empty ordered `finalIntegrationCommands` array of **existing repository commands**. Do not put credentials in configuration or use `none` to waive parent integration. Its commands are inspected by the independent parent reviewer under the repository's documented safety contract, not executed blindly by the scheduler.

Testing documentation must define:

- startup, readiness and how frontend/backend provenance identifies the tested revision;
- authorised isolated databases, fixture ownership, setup/cleanup and command side effects;
- synthetic roles/accounts, approved origins and protection against real external writes;
- Playwright CLI/browser provisioning and any required existing Playwright Test commands;
- how the operator accesses or starts the completed parent for review, and ownership/shutdown of any retained environment.

Do not provision a database, delete a volume, attach a personal browser, install tooling, or invoke real connectors merely because a command needs them. Missing safe prerequisites produce an actionable blocker.

## Resume and manual work

Use `/crosby resume #parent` after resolving assistance requests, cancellation/interruption, or a Pi restart. Durable registry discovery preserves the run across Herdr workspaces; conflicting matching registries fail closed rather than choosing one. A parent-scoped run lease prevents concurrent orchestrators. A stale live-process lease requires operator inspection; retained work is not discarded.

While the initiating session remains active, GitHub contract/status changes can resume waiting work. `crosby_review_complete` acknowledges the operator's manual action; supply the child issue when several await assistance. Pure HITL prerequisites may complete, but code-bearing work still goes through its required gates. Final parent closure is always manual. A dependency blocker must be resolved at its prerequisite, not approved away on the dependent.

Reports and evidence live under `~/.pi/crosby/gate-runs/<run-id>/`; task/parent gate history and repair counts live in the durable registry. Report artifacts are validated for assigned-pane receipts and content hashes. Reports are not promises about unobserved backend behaviour.

**Isolation limit:** verifier tool hooks block direct implementation edits and unrelated management tools; builder tools freeze after reporting. Browser/test execution still needs a shell. These hooks and clean-revision checks are not an OS sandbox against arbitrary shell access. Use genuinely isolated accounts/environments; no unrestricted production access is implied.

## GitHub evidence and publication

The publisher reads `~/.pi/crosby/disclosure/<sha256>.json`, keyed by the SHA-256 of the normalised lower-case `https://github.com/owner/repo` URL. This is publisher-owned input, not a worker permission or a file in the implementation checkout. Fields: `repository` (that URL), `approved` (exact SHA-256 disclosure IDs), `links` (content SHA-256 → approved private GitHub blob URL). Missing or invalid policy withholds narrative and triage. Never approve a digest without inspecting its underlying material and applying the repository disclosure rules.

- Child comments include structured results, receipt hashes and the narrative disclosure ID. The ID binds the projected detail to the repository and child. A change requires fresh clearance. Retain the original reports in the registry and gate-run directories.
- Verifiers retain flat PNG files for executed scenarios. A permitted external evidence workflow must supply protected copies; Crosby does not commit evidence or upload files. Links must be in the same private repository at an immutable commit. The publisher checks access and matching bytes before including them. Missing required screenshot links prevent completion. Publisher access does not establish access for another account.
- Triage is non-blocking. The registry records disclosure IDs and source revisions. Only cleared requests are eligible. Match normalised titles or Crosby markers across open and closed issues; inspect ambiguous writes before retrying. Reconciliation runs during build reporting, not via a background poller.

## Verification

```bash
node --test shared-workflows/pi/extensions/crosby/*.test.mjs
```

Tests cover contract propagation, explicit dependencies, review/test gates, three-attempt repair/recovery, parent verification, report identity/evidence, immutable-SHA integration, and Herdr/UI adapters. Live smoke testing should use a disposable synthetic repository and never real client data.
