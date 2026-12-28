# Shared Workflows

Canonical shared content for tools and agents. GitHub Issues are the execution source of truth for Crosby.

## GitHub Crosby setup

From a GitHub repository with `gh` authenticated, bootstrap the workflow labels:

```bash
./scripts/bootstrap-github-labels.sh OWNER/REPO
```

`to-issues` creates a parent issue and ordered child issues. Automated children use `type:child`, `status:ready-to-build`, `mode:afk`, and a work-type label. Each child body must include `Outcome`, `Acceptance Criteria`, `File Scope`, `Verification`, and `Guardrails` sections. `model:` and `thinking:` labels set worker launch preferences when valid; Crosby falls back safely when unavailable.


## Portable resources

See the [PR and delivery comment template](portable/templates/pr-template.md) and [model selection policy](references/model-selection.md).

## Manifest

- `manifest.json` — canonical inventory of shared skills, agents, and templates

## Canonical Portable Skills

- `tdd`
- `to-prd`
- `to-issues`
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
