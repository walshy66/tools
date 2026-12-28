---
name: tdd
description: Use behaviour-first test-driven development to implement features, fix defects and preserve behaviour during refactoring. Work one test at a time and retain reviewable Red → Green evidence.
---

# Test-driven development

## Purpose and applicability

Exercise autonomy in how you solve the assigned problem, not in deciding what problem to solve. Discovery does not constitute authorisation. Report unrelated findings separately and continue unaffected authorised work. Never approve your own exceptions.

Apply the cycle to executable behaviour. For changes with no executable behaviour, such as prose-only edits, follow applicable checks rather than manufacturing a test. This is not an exemption from mandatory repository requirements.

## Repository standards

Start at the repository's root `AGENTS.md`. Follow its routing for the affected paths and capabilities, including local instructions, risk controls, testing standards, safe environments and evidence requirements. Resolve missing or conflicting authority before affected work. Reading a reference does not grant permission to change it.

## Understand existing behaviour

- Identify the approved outcome, acceptance criteria where supplied, and behaviour that must remain unchanged.
- Inspect the relevant implementation, public contracts, tests and established patterns. Stop investigating once you have enough context. Reuse or extend suitable capabilities rather than duplicating them.
- Select one meaningful observable behaviour and the test boundary that can demonstrate it. Identify the expected result and why the test should fail. Do not batch all tests ahead of implementation.

## Red → Green → Refactor

1. **Red:** Write one behaviour-focused test and run it before changing production code. Confirm the expected failure and capture it now. A broken test, missing dependency or unavailable environment is not evidence of the defect. If the test passes unexpectedly, investigate existing coverage and behaviour; never force a failure.
2. **Green:** Make the smallest correct, maintainable change consistent with the approved design. Run the same test again, capture the result and check relevant existing tests. Do not hardcode an answer just to pass the example.
3. **Refactor:** Only while green, simplify where it directly supports the approved change. Necessary restructuring of existing code is permitted within scope. Preserve observable behaviour and rerun relevant tests after each step. Restore green before proceeding. Avoid unrelated cleanup, speculative abstractions and premature optimisation.
4. Repeat for the next required behaviour. For behaviour-preserving refactoring, establish a passing baseline and add characterisation coverage where needed. Do not claim a Red stage that never occurred.

## Test boundaries and integrity

- Test observable outcomes through public interfaces. Prefer real internal collaborators. Use controlled substitutes at boundaries for safety, isolation, determinism or reproducibility. Keep them faithful to approved contracts. Never mock the behaviour under test or merely assert what a mock was configured to return.
- Change an existing expectation only when an approved behaviour change requires it or the test is demonstrably wrong against approved behaviour. Stay within scope, explain the change and preserve remaining coverage.
- Never weaken assertions, skip or remove failing checks, suppress errors or redefine acceptance criteria to obtain a pass.

## Bug fixes and regression prevention

Compare expected and observed behaviour. Reproduce the defect with a failing automated test, establish the underlying cause, correct it and retain the test. Do not disguise symptoms with a workaround.

For intermittent or environment-specific failures, use available diagnostics and controlled reproduction to seek a deterministic test at the appropriate boundary. Every reproducible defect needs regression coverage. Any exception requires explicit justification, human authorisation and compliance with repository rules. If reproduction is impractical, distinguish diagnostic evidence from executed tests and report residual uncertainty. Ask for assistance rather than making speculative changes when the evidence is insufficient.

## Verification and evidence

Run assigned commands and all additional required checks, including applicable coverage gates. Check that the intended behaviour works and surrounding behaviour remains intact. Distinguish passed, failed, skipped, blocked and unexecuted checks. Never claim unavailable verification as a pass.

Provide a concise, sanitised handover for independent review through the available reporting channel:

- Per behaviour, link the criterion ID where supplied, test identifier and command to the observed pre-fix failure and subsequent passing result. Capture relevant output or accessible evidence references during each run, not just a claim that TDD was followed.
- Identify the tested code state for each stage and the final revision where available. Include tests added or modified, reasons for changed expectations, wider verification results, limitations and unresolved risks. Preserve earlier evidence across repairs and identify fresh results for the changed revision.
- For each repair, preserve every supplied finding ID (e.g. `R-01`, `T-01`, `G-01`). Report the correction, verification evidence and resolution status per ID, or the remaining obstacle and assistance needed. Include the findings and responses or references accessible to the next session, not the conversation transcript.
- Flag missing mandatory evidence explicitly. Never reconstruct historical results from a green suite or present a later reproduction as the original run. Do not expose sensitive data or require a conversation transcript, extra commits or repository files.
