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
