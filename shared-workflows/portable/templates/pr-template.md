<!-- Use the first section for the PR and the second for a separate post-merge parent comment. Replace placeholders, omit inapplicable sections and remove instructions. Never include secrets, local-only paths or unsupported claims. -->

# Pull request

<!-- Title field: <concise delivered outcome following repository conventions> -->

## Summary

<Problem, delivered outcome and why it matters.>

## Customer-facing changes

<!-- Use plain language, no internal references or implementation jargon. Include applicable categories only, or state “No customer-facing impact.” Describe what changed without claiming deployment. -->

- **What's new:** <What customers can now do.>
- **What's improved:** <Practical benefit to existing users.>
- **What's fixed:** <Previously observed problem and corrected experience.>
- **Action required:** <Who needs to do what, or no action required.>

## Related issues

Parent: #<number>

- #<child> — <delivered outcome or verification responsibility>

## Implementation and decisions

<Material changes, affected contracts, approved decisions and trade-offs.>

## Acceptance and verification

Source revision: `<SHA>` · Target: `<branch>` at `<SHA>`

| Parent criterion | Delivered behaviour | Result | Evidence and tested revision |
| --- | --- | --- | --- |
| AC-01 | <outcome> | <actual result> | <accessible reference and SHA> |

- Automated checks: <results, coverage, limitations and CI links>
- Independent review: <outcome, revision and report>
- Browser verification: <applicable journeys, revision and report or reason not applicable>
- Integrated regression: <outcome, revision and parent report>
- Human acceptance: <confirmed decision and scope; distinguish from automated evidence>

## Final acceptance adjustments

<Changes after integrated testing, subsequent verification and any limitations of earlier evidence.>

## Documentation

<Updated references or reason documentation was unaffected.>

## Compatibility, migration and operations

<Breaking changes, configuration, prerequisites, migration order, deployment considerations and rollback constraints.>

## Risks and follow-up

<Remaining risks, non-blocking observations and links to triage issues. Distinguish pending checks from verified results.>

---

# Parent comment after verified merge

## Delivery complete

- PR: <URL>
- Target and merge strategy: <branch and actual method>
- Verified source: `<SHA>`
- Merge commit: `<result SHA>` · Merged: <UTC timestamp>
- Delivered: <concise outcome>
- Human acceptance adjustments: <material changes and verification>
- Required checks: <actual results and evidence links>
- Documentation: <updated references>
- Sub-issues completed: <confirmed count / total>
- Outstanding blockers: <none or precise reconciliation needed>
- Recommendations and observations: <counts and triage links>
- Evidence: <integrated report and supporting records>
