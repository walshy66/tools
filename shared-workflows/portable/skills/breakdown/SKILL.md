---
name: breakdown
description: Translate an approved GitHub parent and settled planning context into independently verifiable sub-issues. Present a consolidated breakdown for approval before publishing native GitHub sub-issues.
---

# Breakdown

## Resolve the contract

- Use the approved parent and retained planning conversation. Do not repeat discovery, reopen decisions or add requirements. Ask one focused question rather than invent missing material information or silently resolve contradictions.
- Require the target repository's root `AGENTS.md`. Follow its routing for the parent and independently for each slice by affected capabilities and paths. Record references at the granularity required by the repository. Do not copy rulebooks. Missing mandatory authority blocks affected work.
- Verify the repository and existing parent, including title, body, labels and existing native children. For example, `gh issue view <parent> --json number,title,body,state,labels,url`. Reconcile existing work before proposing additions. Never create a parent here.
- Load `../../templates/issue-slice-template.md` relative to this skill. Prepare a complete body per draft ID in this session only before requesting approval. Never create local draft or publication files. Remove unused optional lines and replace examples; preserve contract headings.

## Check prerequisites early

At intake check the shared manifest and readable skill resources for `regression` and, for implementation, `tdd` and `code-reviewer`. As soon as browser work is identified, including integrated journeys, check `tester` and its external `playwright-cli` dependency. Verify required templates and repository-specific dependencies. Report missing or unverified prerequisites with affected assignments immediately. Continue unaffected planning; do not waive mandatory skills, substitute another or mark affected work ready. Planning checks do not prove availability in the worker environment; require a fresh check before dispatch.

## Design the slices

Create the smallest coherent, independently implementable and verifiable unit of work. Prefer vertical outcomes. Keep related changes together when splitting would duplicate context or add unnecessary dependencies, integration risk or session overhead. Minimise overlapping writes without splitting solely for parallelism.

- Map stable local `AC-NN` criteria to specific parent AC IDs. Preserve IDs when revising. Check every parent criterion has substantive delivery coverage, not just a regression reference. Every child must contribute to an approved outcome.
- In `Review Context`, carry relevant decisions, rationale, known reuse, non-goals and required references into each fresh session. Map each child AC to required coverage and expected sanitised revision-bound evidence. Never rewrite criteria to fit an implementation.
- Never grant exceptions. Only carry forward explicitly human-approved exceptions allowed by repository rules, with their limits and approval reference. Neither discussion nor silence grants permission.
- Use the repository's risk definitions. Record classification, justification, source and safeguards for each child. Ask if unclear. Workers independently reassess risk, report increases promptly and continue safe authorised work with applicable safeguards. Never downgrade risk or bypass a required decision.
- List genuine prerequisites under `Dependencies`, one draft ID per bullet or `None`. Check for cycles and missing references. Distinguish temporary contention (`Crosby Locks`) from prerequisites. List order alone is not a dependency.
- Plan all children for unattended execution (AFK). Never schedule human decisions, manual verification, sign-off or approval between children. Resolve known decisions with the human before publishing the breakdown; withhold readiness if a decision or mandatory approval remains outstanding. Flag existing HITL children for explicit reconciliation rather than silently converting them or assuming consent.
- During execution, request human assistance only for an unexpected blocker that cannot be resolved safely within approved scope and recovery limits. Assistance is not acceptance. Retain independent automated review, browser checks and regression; reserve human acceptance for the complete integrated parent after all required gates pass.

## Define execution boundaries

For each implementation sub-issue, add this bullet under `Guardrails`. Omit it for verification-only tasks:

> - Use the `tdd` skill when implementing or modifying executable behaviour, in accordance with the repository’s engineering and testing standards.

- For implementation, list only authorised repository-relative files or bounded directories in `File Scope`, one per bullet, no globs. Do not duplicate as Expected Files. Put explicit Do Not Touch exclusions in `Guardrails` so they travel with the worker instructions. Applicable repository rules govern reading outside write scope. Directory permission never authorises unrelated changes.
- Keep `Verification` exclusively for executable commands, one per bullet in execution order. Resolve the narrowest useful safe checks from repository instructions. Agents still perform any additional required testing. Resolve missing commands, unsafe setup or unavailable prerequisites before readiness; never guess or count a blocked check as passing.
- Keep exactly one declaration: `Browser testing: required` or `Browser testing: not applicable`. For the latter give a concrete reason and remove scenarios and setup. Missing tooling or access is a blocker, not an exemption. For required testing include stable `PW-NN` scenarios linked to child ACs, relevant failure paths, approved setup and restrictions, and the template's evidence and report-only instructions.
- Append one final AFK whole-build regression child dependent on all preceding implementation children. Cover the integrated parent criteria, applicable browser journeys and preservation of existing behaviour. Use the target repository's complete approved ordered regression suite and pass conditions. Require revision-bound results for every command and criterion; report failures without repairing, changing issue state or weakening checks.
- Regression grants **no implementation writes**. Use an empty `File Scope`. Include this bullet in the final child's `Guardrails`:

  > - Use the `regression` skill to verify the complete integrated parent requirement against the approved acceptance criteria and repository-defined regression standards. Verification only: do not modify the implementation, committed tests or acceptance criteria.

- Check runtime compatibility. If the consumer requires writable paths or a commit, flag incompatibility and withhold ready publication; never invent a path or dummy change. Do not add a final HITL testing child. Once all children are DONE and regression passes, the parent is ready for TEST and human acceptance, not automatic completion.

## Propose labels and obtain approval

- All children: `type:child`, `mode:afk`, `status:ready-to-build`, exactly one `model:<provider>/<model-id>` and one `thinking:<level>` including regression. Read the [shared model selection policy](../../../references/model-selection.md) before allocating models. Apply its planning rules to each AFK child. Respect manual choices; if unavailable, show a suitable alternative for approval without rewriting the original selection. Do not invent unsupported settings. Do not assign runtime or folder labels or copy parent labels wholesale.
- Present a consolidated table in dependency order: draft ID, outcome, mode, parent ACs, risk, model, thinking and dependencies. Explain each high-risk rating and safeguards briefly. Separately justify every proposed High reasoning level by task complexity. Summarise parallel opportunities, material decisions, browser testing, regression, parent coverage and blockers. Show complete bodies and labels in this session on request.
- Wait for explicit approval of the prepared set before GitHub writes. Resolve blockers first. Re-present substantive changes, including changed scope, dependencies or labels. Approval of the parent alone is insufficient.

## Publish and verify

After any interruption, reconcile before issuing further writes. Reload the parent and all native sub-issues, including closed ones. Also look for unlinked issues created before a failed link step using recorded URLs, titles and parent references. Compare titles, criteria, scope and resolved dependencies against the approved set. Rebuild the session mapping only from unique confirmed matches. Resume missing links for confirmed children of this parent; create only absent issues. If the approved set is lost, matching is ambiguous, another parent owns the issue or content differs, ask before continuing. Never overwrite manual edits.

1. Recheck the approved parent, existing children and required labels. Resolve missing labels before creating issues. Keep the draft-to-issue mapping in this session. Create in dependency order, substituting actual `#number` references for approved draft dependencies before publication. No unresolved placeholders.
2. Use `gh issue create --title "<title>" --body-file - --label "<approved-labels>"`. Pass the approved Markdown with resolved IDs through standard input as data, not shell code. Record the URL and number immediately. Link each new child natively using its numeric database ID, not its issue number:

   ```bash
   child_id=$(gh api repos/OWNER/REPO/issues/CHILD_NUMBER --jq .id)
   gh api -X POST repos/OWNER/REPO/issues/PARENT_NUMBER/sub_issues -F sub_issue_id="$child_id"
   ```

3. Verify native links with `gh api --paginate repos/OWNER/REPO/issues/PARENT_NUMBER/sub_issues --jq '.[].number'`. Read back every title, body, parent reference, dependency, criterion, browser declaration and label against the approved drafts with resolved IDs. Do not duplicate the links in a parent checklist or comment.
4. Report numbers, URLs, labels and verification results. On partial failure stop, identify exactly what succeeded and reconcile before retrying. Never duplicate existing children or overwrite manual changes.
