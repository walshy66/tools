---
name: requirement
description: Turn a settled planning conversation into a human-approved GitHub parent issue for later decomposition with breakdown.
---

# Requirement

Use the agreed understanding from this session. Do not repeat discovery, reopen decisions or invent requirements. Ask one focused question only when a missing or contradictory detail materially affects scope or testability.

## Draft the parent

Check the parent template and `breakdown` registration and readability through the shared manifest before drafting. Report known missing prerequisites immediately, distinguishing an unavailable handoff from a missing input to this step. Continue unaffected drafting; never claim worker readiness from a planning session.

1. Require the target repository's root `AGENTS.md`. Follow its routing for the affected capabilities and paths. Stop if mandatory authority is missing or contradictory. Reading a reference grants no write permission.
2. Load `../../templates/prd-template.md` relative to this skill. Draft the GitHub title and complete body in this session only. Never create local draft or publication files. Replace placeholders, order stories by value and omit inapplicable optional material, not required repository references. Keep the document at product level; leave sequencing, worker assignments and individual commands to `breakdown`.
3. Give every observable acceptance outcome a stable, unique `AC-NN` checkbox. Preserve IDs across revisions. Map agreed testing expectations to these outcomes, including material failure cases. Check for contradictions and ensure a human can determine whether each outcome passed.
4. Preserve relevant decisions, constraints, non-goals, risks and rationale from the discussion. Include known reuse and rejected alternatives only where material. Never infer permission from discussion, silence or convenience. Record an exception only when explicitly authorised by the human and permitted by governing rules; give its exact limits and approval reference.

## Approve and publish

- Present the complete title, body and labels (`type:parent`, `status:ready`). Wait for explicit approval before contacting GitHub. Do not infer approval from agreement during grilling. Re-present changes for approval.
- Confirm the target with `gh repo view --json nameWithOwner`. If an existing parent was supplied, verify and hand it off without duplicating or editing it. Surface any mismatch with the approved brief.
- Check required labels; resolve missing labels with the user before publishing. Create one issue with `gh issue create --title "<title>" --body-file - --label "type:parent,status:ready"`. Pass the approved Markdown unchanged through standard input, as data rather than shell code. Do not add worker settings or a child checklist.
- Read back and verify title, body and labels. Report the number, URL and labels for `breakdown`. On interruption or uncertain creation, report the last confirmed state. Before retrying, search open and closed issues for the approved title, compare the full body and scope, and reuse a confirmed match. Ask if approval or identity is unclear; never blindly retry creation. Never claim unverified success.

Native sub-issues represent the breakdown. The parent stays open for human acceptance: after all children are DONE and integrated regression passes, the intended parent state is TEST. The human tests the parent checkboxes with the controlling session on the integrated branch and decides completion. Do not automatically close the parent, open repair issues or create a PR.
