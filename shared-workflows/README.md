# Shared Workflows

Canonical shared content for tools and agents. GitHub Issues are the execution source of truth for Crosby.

## GitHub Crosby setup

For existing installations, the legacy label bootstrap is shown below. Check compatibility before adopting the 2.0 contracts; this is not a label migration.

```bash
./scripts/bootstrap-github-labels.sh OWNER/REPO
```

## Version 2 delivery contract

`grill-me` establishes shared understanding. `requirement` publishes the approved parent; `breakdown` publishes separately approved native sub-issues. Automated children use `type:child`, `status:ready-to-build`, `mode:afk`, `model:` and `thinking:`. No work-type selector or milestone is required.

After human acceptance, only a direct human `/pr` invocation authorises documented delivery through a GitHub PR. See the [PR and delivery comment template](portable/templates/pr-template.md). Local branch and worktree cleanup requires a separate `/cleanup` invocation.

`breakdown` uses the [shared model selection policy](references/model-selection.md) to recommend models and reasoning effort.

### Runtime requirements before activation (not yet verified)

- Apply the same policy at dispatch for both adapters. Verify availability, record actual selections and test same-provider fallback with independent sessions.

- Report missing dependencies as soon as known during planning. At Crosby invocation, before launching any worker, verify required skills and resources in the selected execution environments. Name affected assignments and missing prerequisites. Never silently substitute or waive requirements; continue independent eligible work.
- Crosby coordinates sessions and progress. Execution sessions perform the checks. Preserve all mandatory integrated checks in the single final `regression` assignment without duplicate orchestration-level testing, implementation write permissions or a commit. Verify parent contracts, label mapping and recovery before migration.
- Pass revision-bound evidence, stable finding IDs and per-ID responses between sessions, not transcripts. Test the full repair round trip across restart. Retain sanitised evidence by revision and attempt on the relevant GitHub sub-issue, using permitted attachments or accessible protected links. Publish a consolidated parent report covering criteria, results, gaps and evidence links before human testing. Never expose sensitive data or assume a local path is accessible.
- Keep verifiers report-only. An authorised publisher must deduplicate, check disclosure rules, create standalone GitHub triage issues and confirm their URLs. Retain failed requests for retry without blocking delivery.


### Crosby publication controls (isolated implementation)

The publisher reads `~/.pi/crosby/disclosure/<sha256>.json`, keyed by the SHA-256 of the normalised lower-case `https://github.com/owner/repo` URL. This is publisher-owned input, not a worker permission or a file in the implementation checkout. Fields: `repository` (that URL), `approved` (exact SHA-256 disclosure IDs), `links` (content SHA-256 → approved private GitHub blob URL). Missing or invalid policy withholds narrative and triage. Never approve a digest without inspecting its underlying material and applying the repository disclosure rules.

- Child comments include structured results, receipt hashes and the narrative disclosure ID. The ID binds the projected detail to the repository and child. A change requires fresh clearance. Retain the original reports in the registry and gate-run directories.
- Verifiers retain flat PNG files for executed scenarios. A permitted external evidence workflow must supply protected copies; Crosby does not commit evidence or upload files. Links must be in the same private repository at an immutable commit. The publisher checks access and matching bytes before including them. Missing required screenshot links prevent completion. Publisher access does not establish access for another account.
- Triage is non-blocking. The registry records disclosure IDs and source revisions. Only cleared requests are eligible. Match normalised titles or Crosby markers across open and closed issues; inspect ambiguous writes before retrying. Reconciliation runs during build reporting, not via a background poller.
- Pi model routing checks supported effort, image input for visual checks and authentication. Two durable retries apply to recognised transient pre-dispatch authentication failures per task/role/model/error. An uncertain launch is not a safe retry. No live provider quota probe or independent T3 transport is implied.

## Manifest

- `manifest.json` — canonical inventory of shared skills, agents, and templates

## Canonical Portable Skills

- `tdd`
- `requirement`
- `breakdown`
- `pr`
- `cleanup`
- `tester`
- `regression`
- `wayfinder`
- `prototype`
- `research`
- `domain-modeling`
- `setup-matt-pocock-skills`
- `grilling`
- `grill-me`
- `grill-with-docs`
- `git-guardrails-claude-code`
- `analyze`
- `clarify`
- `code-reviewer`
- `design-reviewer`
- `design`
- `handover`
- `handover-idea`
- `implement`
- `ralph-loop`
- `plan`
- `specify`
- `tasks`

## Layout

- `portable/` — reusable, model-agnostic skills, agents, and templates
- `pi/` — Pi-specific runtime extensions and adapters
- `references/` — shared reference documents such as the constitution

## Pi Extensions

- Canonical Pi extension source for Crosby lives at `shared-workflows/pi/extensions/crosby/`
- To make `/crosby` available in all projects, install a global re-export at:
  - `C:/Users/camer/.pi/agent/extensions/crosby/index.ts`
- Global re-export contents:

```ts
export { default } from "C:/Users/camer/Documents/projects/tools/shared-workflows/pi/extensions/crosby/index.ts";
```

- After adding or updating the global re-export, run `/reload` in pi
- `/crosby` is an extension command, not a skill
