# Maintaining Shared Workflows

For installation requests, follow [README.md](README.md). These instructions govern changes to this repository, not projects using its skills.

- Resolve [manifest](shared-workflows/manifest.json) paths from the repository root. Read the relevant skill and affected files first. Follow [issue tracking](docs/agents/issue-tracker.md) and [domain documentation](docs/agents/domain.md) when applicable.
- Keep one canonical copy of each portable skill in `shared-workflows/portable/skills/`. Keep templates in `shared-workflows/portable/templates/`, shared references in `shared-workflows/references/` and Pi runtime behaviour in `shared-workflows/pi/extensions/`.
- Keep portable instructions model- and project-agnostic. Do not embed workstation paths, credentials or product rules. Update the manifest when portable content changes. Maintain skill instructions in each `SKILL.md` and Crosby documentation in its own `README.md`. Change the root catalogue only when entries, categories, links or installation guidance change.
- Keep changes small. Use the `tdd` skill for executable changes. Run `node --test *.test.mjs` from `shared-workflows/pi/extensions/crosby/` for Crosby changes. Run `git diff --check` before handover.
- Keep Crosby’s controlling conversation interactive during worker waits. Schedule supervision in the background, prevent duplicate launches, preserve visible errors and verification gates, and stop session-owned supervision on reload or shutdown without killing retained workers. Cover these behaviours with regression tests.
- Preserve unrelated work. Make new commits, never amend. Do not push, hard-reset, clean untracked files or force-delete branches without explicit approval. Keep human acceptance, `/pr` and `/cleanup` separate.
