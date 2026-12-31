import test from 'node:test';
import assert from 'node:assert/strict';
import { validateGateReport } from './quality-gates.mjs';

test('browser pass requires every prescribed scenario, provenance and cleanup', () => {
  const req = { ...request, stage: 'test', commands: [], scenarios: [{ id: 'PW-01', criteria: ['AC-01'] }] };
  const result = { ...report, ...req, scenarios: [{ id: 'PW-01', result: 'passed' }], provenance: 'local build aaaaa', cleanup: 'passed' };
  assert.equal(validateGateReport(result, req).outcome, 'passed');
  assert.throws(() => validateGateReport({ ...result, scenarios: [] }, req), /PW-01/);
  assert.throws(() => validateGateReport({ ...result, provenance: '' }, req), /provenance/);
  assert.throws(() => validateGateReport({ ...result, cleanup: 'blocked' }, req), /cleanup/);
});

const request = { runId: 'run-1', stage: 'review', revision: 'a'.repeat(40), contractHash: 'contract', commands: ['npm test'], scenarios: [] };
const report = { ...request, outcome: 'passed', summary: 'Approved', reportPath: '/artifacts/review.md', checks: [{ command: 'npm test', result: 'passed' }], scenarios: [], architecture: 'passed', safety: 'confirmed', requiredHumanAction: '' };
test('regression pass requires ordered checks, each parent AC, preservation and applicable browser evidence', () => {
  const req = { ...request, stage: 'regression', commands: ['npm test', 'npm run verify'], scenarios: [{ id: 'PW-01' }], criteria: ['AC-01'] };
  const pass = { ...report, stage: req.stage, checks: req.commands.map(command => ({ command, result: 'passed' })),
    criteria: [{ id: 'AC-01', result: 'passed', evidence: 'Observed expected state.' }], preservation: 'passed',
    scenarios: [{ id: 'PW-01', result: 'passed' }], provenance: 'verified', cleanup: 'passed' };
  assert.equal(validateGateReport(pass, req).outcome, 'passed');
  for (const change of [{ checks: [...pass.checks].reverse() }, { criteria: [] }, { preservation: 'failed' }, { scenarios: [] }, { provenance: '' }]) {
    assert.throws(() => validateGateReport({ ...pass, ...change }, req));
  }
});

test('repairable findings require unique stage-specific IDs and actionable evidence', () => {
  for (const [stage, id] of [['review', 'R-01'], ['test', 'T-01'], ['regression', 'G-01']]) {
    const req = { ...request, stage };
    const failure = { ...report, stage, outcome: 'changes-required', repairable: true };
    const finding = { id, finding: 'Missing validation', evidence: 'Invalid input accepted', action: 'Reject invalid input' };
    for (const findings of [[], [finding, finding], [{ ...finding, id: 'X-01' }], [{ ...finding, evidence: '' }]]) {
      assert.throws(() => validateGateReport({ ...failure, findings }, req), /finding/i);
    }
    assert.deepEqual(validateGateReport({ ...failure, findings: [finding] }, req).findings, [finding]);
  }
});

test('a review cannot pass with missing declared command evidence or a stale revision', () => {
  assert.equal(validateGateReport(report, request).outcome, 'passed');
  assert.throws(() => validateGateReport({ ...report, checks: [] }, request), /npm test/);
  assert.throws(() => validateGateReport({ ...report, revision: 'b'.repeat(40) }, request), /revision/);
});
