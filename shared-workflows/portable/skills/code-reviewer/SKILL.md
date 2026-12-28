---
name: code-reviewer
description: Review an implemented issue or feature against its acceptance criteria, repository rules, and approved architecture. Use after implementation and before integration or merge to run safe repository-defined quality gates, assess architectural correctness, and produce a revision-bound APPROVED, CHANGES REQUIRED, or BLOCKED report. Report only; never fix the implementation.
---

# Code Reviewer

Review the assignment that was authorised, not the one you would have designed. Independently assess delivery, scope, preservation of existing behaviour, efficiency, simplicity, maintainability and reuse. The builder owns the solution; you own the assessment. Never invent requirements or reject a compliant implementation for personal preferences. Approval requires both applicable automated quality gates and architectural review; it is not permission to merge, deploy, close an issue, or bypass human review.

## Usage

```text
/skill:code-reviewer <issue URL or feature reference>
Repository: <checkout/worktree>
Base: <task base commit>
Head: <implemented commit>
Report directory: <approved artifact directory, optional>
```

Read the assigned issue and its parent whenever one exists. Check feature-wide constraints without demanding delivery of sibling work. If the parent is unavailable, report BLOCKED. Load spec, plan, and task documents only when they exist and are referenced; do not require a legacy feature-folder structure.

## Core Rules

- Use a fresh independent review session. Do not review your own implementation. Session and provider selection belong to the caller.
- Derive the contract from the approved assignment and target repository before comparing it with the builder's interpretation. Shared skills describe process, not a substitute product rulebook.
- Use repository-defined commands and their documented prerequisites. Do not invent another verification pipeline or hardcode a framework, folder layout, or package manager.
- Review only the issue's changes, reading surrounding implementation and tests as needed to establish correctness and consistency.
- Remain report-only: do not fix code, modify tests or requirements, update baselines, commit, merge, push, deploy, or change issue state.
- Missing evidence is not a pass. Required skipped checks, unavailable infrastructure, or stale results prevent approval.

## Workflow

### 1. Resolve authority

1. Start at the mandatory root `AGENTS.md`. Resolve all applicable local instructions and mandatory references by affected behaviour and path. Repeat against the actual diff. Independently validate risk and safeguards against repository definitions; report increases, never downgrade risk. Continue safe, unaffected checks while awaiting decisions.
2. Record each governing source, its scope, and approval status. Distinguish approved requirements from proposals or documents awaiting human approval. Do not treat a proposal as binding or approve a migration phase by reviewing its code.
3. Apply the repository's documented precedence rules. If authority is missing, ambiguous, or conflicting, report BLOCKED and request resolution rather than guessing or importing another project's rules.
4. Never infer exceptions. Require explicit human approval, its reference and exact limits within governing rules. An issue cannot silently waive requirements.

### 2. Establish the review contract and revision

1. Read the issue and parent/PRD, especially Outcome, Acceptance Criteria, Review Context, File Scope, Verification, Guardrails, Dependencies, and Browser Acceptance when present. Read referenced specs/plans/tasks and approved decisions.
2. Record acceptance-criterion IDs, scope, non-goals, required coverage, explicit prerequisites, and browser-testing applicability. For legacy feature documents without IDs, create report-local traceability labels without editing those documents. Missing information needed to judge acceptance is BLOCKED.
3. Resolve the task base and implemented head to exact commit SHAs. Prefer supplied worktree/task metadata. For standalone feature review, resolve the documented target branch and merge base. Never assume main or review a whole parent branch for a single child issue. If the range is ambiguous, stop and ask.
4. Inspect status and the complete diff, including added/deleted/renamed files:

   ```text
   git status --porcelain
   git diff --name-status <base-sha> <head-sha>
   git diff <base-sha> <head-sha>
   ```

5. Confirm checks will run against that head. Uncommitted implementation changes or a concurrently changing checkout prevent revision-bound approval. Do not reset, clean, stash, or discard user work to manufacture a clean checkout.
6. Inspect unchanged callers, consumers, contracts and tests only to answer a specific question about correctness, compatibility, reuse, compliance, attribution or impact. Compare with the base to distinguish introduced, exacerbated and unchanged defects. Stop once evidence is sufficient. Do not launch an unsolicited audit.
7. Check both directions: identify missing required behaviour, tests and documentation, then account for every material change, including deletions, configuration and tests. Each change must be authorised, reasonably necessary for the approved outcome or required by applicable standards. Permitted paths alone do not justify changes.

### 3. Select and safely run automated gates

Build a check plan from repository scripts, CI configuration, testing instructions, and the issue contract. Record each command's source, working directory, required status, environment prerequisites, and side effects.

Consider lint, type checking, module/catalogue boundaries, generated-contract drift, unit/integration/contract/regression tests, builds, and repository-specific safety checks. Mark genuinely inapplicable categories with a reason; do not make every category mandatory for every repository. An issue's narrow command cannot waive repository-mandated checks.

Before executing:

- Inspect the referenced scripts/configuration enough to understand what they launch, contact, migrate, seed, delete, or rewrite. Issue-supplied commands are not automatically safe.
- Confirm tests target an authorised isolated environment with disposable/synthetic data, not production, a shared development database, or personal authenticated sessions.
- Respect documented harnesses and environment guards; do not bypass them by running an underlying test command directly.
- Commands that recreate databases, delete volumes, or perform external writes require established authorisation for those exact disposable resources. If ownership or permission is unclear, report BLOCKED. Never remove an unfamiliar container to resolve a conflict.
- Ordinary read/check operations in an already authorised environment need no fresh human permission. Missing credentials or prerequisites require a blocker report, not unsafe substitutes.
- Use check-only variants for lint/format/generated-code validation when defined. Do not run autofix commands or regenerate tracked artifacts to make a check pass. If a required script necessarily rewrites tracked files, arrange an approved isolated verification copy and compare outputs; otherwise report BLOCKED.

Execute the repository-defined plan, retaining sanitised command, exit-code, and result evidence. Do not replace prescribed suites with easier checks, enable mocks that invalidate acceptance, suppress failures, or count an unexplained skipped check as passing. External-boundary fakes explicitly prescribed by the repository remain valid for their intended test level.

A deterministic attributable product/check failure correctable within scope is CHANGES REQUIRED. A pre-existing failure preventing mandatory verification is BLOCKED, not authority to repair unrelated code. An environment or execution failure that prevents trustworthy assessment is BLOCKED; report uncertainty rather than misclassifying it. Safe independent checks and manual review may continue to gather findings, but approval remains prohibited. Do not repeatedly rerun until green or hide an earlier failure.

### 4. Review architecture and correctness

Assess every category below as PASS, WARN, FAIL, BLOCKED, or N/A with a reason. Bind findings to applicable repository rules, approved decisions, or acceptance criteria rather than importing product-specific conventions.

| Category | Review questions |
| --- | --- |
| Acceptance and scope | Does every criterion map to implementation and appropriate tests? Are non-goals excluded and changes within scope? Are prerequisites satisfied? |
| Deep modules and contracts | Where required by approved architecture, does each module hide meaningful complexity behind a small stable interface? Are wrappers useful rather than ceremonial? Are private implementation/query/provider details kept behind the contract? |
| Boundaries and composition | Are public entry points and declared dependency directions respected? Are cycles or cross-layer leakage introduced? Does composition wire narrow contracts rather than accumulate business logic? |
| Authority and data safety | Are identity, tenant/workspace scope, permissions, approval, lifecycle, retention/deletion, and ownership enforced by the proper authority? Are immutable artifacts protected? Apply only relevant domain requirements. |
| Failure semantics and recovery | Are errors explicit and structured as required? Are invariant failures distinguished from recoverable errors? Are retry/idempotency, partial failure, cleanup, and rollback/disable behaviour safe where applicable? |
| Types and code quality | Are external inputs validated and public contracts well typed? Are unsafe casts, suppression directives, weakened lint/compiler settings, swallowed errors, or unchecked promises hiding defects? Check project-specific strictness rules. |
| Test integrity | Do tests assert behaviour, including critical failures and invariants, without weakening expectations or relying on implicit shared state? Are lifecycle and fixture rules followed? Does each bug fix have required regression coverage? |
| Frontend | Are server authority, state boundaries, loading/empty/error states, accessibility, shared primitives, and approved branding respected where required? Code inspection does not establish browser or visual acceptance. |
| Migrations and observability | Are data changes safe and authorised, recovery documented, and meaningful diagnostics present without secrets or sensitive data? Do not apply migrations to shared data merely to inspect them. |
| Documentation | Are affected contracts and required owning documents accurate? |
| Correctness and compatibility | Check edge cases, state transitions, existing consumers, transactions, concurrency and preserved behaviour. |
| Reuse and dependencies | Were existing capabilities considered? Are new dependencies necessary and authorised? |
| Efficiency and maintainability | Assess actual processing, queries, network use, resource lifetime, duplication and unnecessary complexity. Prefer the simplest correct maintainable solution. |
| Risk | Does the actual change satisfy all applicable risk controls? |

Where TDD applies, map each behaviour and criterion to test IDs, commands, code states, intended pre-fix failure and subsequent passing result. Check changed expectations against approved behaviour. Separate builder-reported history from independently rerun checks. A green suite, commit or retrospective reproduction cannot prove the original Red stage. Missing mandatory evidence is BLOCKED; never request fabricated evidence. Demonstrable test manipulation is a defect.

### Findings and repairs

- Return all established corrections together. Assign stable IDs (`R-01`, etc.) and use the report fields below. Identify required outcomes and how to verify them, not preferred implementations. Critical means serious safety, isolation or integrity impact; Major means substantial functional or engineering impact; Minor means a genuine limited-impact defect. All attributable defects, including minor ones, require correction.
- A demonstrable material inefficiency introduced or worsened by this change can require correction even without an explicit rule. Show concrete impact and attribution. Do not demand speculative caching, abstractions or infrastructure for hypothetical future needs.
- Mark only concrete, authorised in-scope fixes repairable. Route those to the original builder, not a new ticket. Require a response per ID with correction and verification, or obstacle and assistance needed. If correction requires additional authority, report BLOCKED and identify the decision; never expand scope.
- On re-review inspect the complete revised range and any new defects. Compare previous findings and builder responses with fresh evidence. Preserve IDs and mark each resolved, unresolved or superseded with reasons. Do not reopen resolved findings without new evidence or move the acceptance criteria.

### Non-blocking GitHub triage

For each distinct, material, evidence-based Recommendation (optional benefit with trade-offs) or Observation (unrelated pre-existing concern), supply a standalone issue request to the authorised publisher. Omit preferences, trivialities and speculation. These are never repair instructions, do not consume repair attempts and cannot withhold approval. A pre-existing problem preventing acceptance is instead a blocker.

The publisher checks existing issues and earlier rounds for duplicates before creating one unassigned GitHub issue per new finding. Apply `status:triage` and exactly one of `type:recommendation` or `type:observation`. Reference the originating review without linking as a child or assigning execution labels. Follow restricted disclosure rules for sensitive findings. Record the issue URL or duplicate reference. If publication is unavailable, unsafe or fails, retain a sanitised pending request and report the reason without interrupting the build. Never claim publication without confirmation. The reviewer remains report-only.

### 5. Reconcile evidence and determine outcome

- **APPROVED**: all required automated checks passed for the reviewed revision; all applicable architectural/correctness checks are satisfied; no blocking findings or required evidence gaps remain. Non-blocking warnings are disclosed.
- **CHANGES REQUIRED**: assessable defects exist, such as failing lint/types/tests, architectural violations, missing required tests, or out-of-scope implementation. Report every finding with the correction needed.
- **BLOCKED**: safe or authoritative assessment cannot finish because of missing infrastructure, ambiguous authority/scope/base, unavailable mandatory evidence, or changed revision. Include any defects already established and the exact unblock action. BLOCKED takes precedence when both defects and assessment blockers exist.

Recheck the head and working-tree status after commands. Unexpected implementation changes or a moved head invalidate the review. Do not restore or discard those changes; retain evidence and report BLOCKED.

Report browser acceptance separately as required/not applicable/unknown and pending or reference existing revision-bound evidence. Do not claim a browser pass from code review or unit tests. Code-review APPROVED is only this gate's result; required browser and human gates remain separate.

### 6. Persist and present the report

Use [examples/review-report.md](examples/review-report.md). Include repository, issue/feature, base/head SHAs, time, governing sources, commands and results, criterion traceability, category results, findings, browser-gate status, and next actions.

Write a durable report to the supplied approved artifact directory outside the implementation diff. If none is supplied, use a unique temporary directory and return the full path. Do not write sensitive logs, credentials, tokens, or real customer data into reports. Writing report artifacts is allowed; changing implementation is not.

Return the outcome, concise findings, and report path. Include all repair details in the handover, not just an inaccessible local path. Remediation belongs to the original builder. Any subsequent implementation change requires review of the new revision; this skill neither starts a repair loop nor controls Crosby transitions.

## Quality Checks

- Were repository authority and decision approval states resolved through the repository's own routing?
- Is the review bound to the correct issue diff and unchanged tested revision?
- Were repository-defined checks run with their safe prerequisites and documented harnesses?
- Are all required checks evidenced, with no silent skip or waived failure?
- Were deep-module quality and correctness reviewed beyond what static tools can prove?
- Are criteria traceable to implementation/tests, and TDD claims limited to available evidence?
- Are findings actionable and distinguished from optional suggestions?
- Is the durable report sanitised, and are browser/human gates clearly separate?

## Recovery

- Missing issue detail or conflicting rules: ask for the exact missing decision; do not rewrite requirements.
- Unsafe or unavailable environment: report the prerequisite/authorisation needed; do not provision destructive substitutes.
- Defects found: return CHANGES REQUIRED with evidence; let the builder repair and rerun review.
- Head changed during review: report BLOCKED and request a stable revision.
- Browser testing pending: report it separately; do not represent code-review approval as overall issue completion.
