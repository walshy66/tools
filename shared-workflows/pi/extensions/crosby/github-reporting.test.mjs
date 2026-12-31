import assert from "node:assert/strict";
import test from "node:test";
import * as reporting from './github-reporting.mjs';
import { buildGitHubChildProgress, buildGitHubParentSummary } from "./github-reporting.mjs";

test('acceptance evidence distinguishes repair rounds and excludes all untrusted free text, paths and links', () => {
  const sensitive = 'PRIVATE C:/work/private https://unsafe.invalid/token @everyone';
  const revision = 'a'.repeat(40);
  const report = { summary: sensitive, changes: { commit: revision }, tdd: [{ criterion: 'AC-01', red: sensitive, green: sensitive }],
    responses: [{ id: 'R-01', correction: sensitive }], risks: [sensitive] };
  const gate = { stage: 'review', revision, outcome: 'passed', reportPath: sensitive, submission: { artifactHash: 'b'.repeat(64) } };
  const worker = { report, repairAttempts: 1, gates: { reports: [gate] }, evidence: [
    { reports: [{ ...gate, outcome: 'changes-required', findings: [{ id: 'R-01', action: sensitive }] }] },
    { ...report, kind: 'builder-completion', changes: { commit: 'c'.repeat(40) } },
  ] };
  const text = reporting.childEvidence(17, worker);
  assert.match(text, /R-01/);
  assert.match(text, /changes-required/);
  assert.match(text, /Red → Green/);
  assert.ok(text.includes('c'.repeat(40)) && text.includes(revision) && text.includes('b'.repeat(64)));
  assert.doesNotMatch(text, /PRIVATE|unsafe|@everyone|C:\//);
});

test("builds a child progress comment with verification and risks", () => {
  const text = buildGitHubChildProgress({ child: { identifier: "#17" }, outcome: "complete", summary: "Done", changes: ["Adapter"], verification: ["131 tests"], recoveryNotes: [] });
  assert.match(text, /## Crosby progress — #17/);
  assert.match(text, /131 tests/);
});

test('publishes an integrated acceptance report only after confirmed child evidence', async () => {
  const revision = 'd'.repeat(40);
  const gate = { stage: 'regression', outcome: 'passed', revision, criteria: [{ id: 'AC-01', result: 'passed' }] };
  const registry = { parentVerification: { outcome: 'passed', revision, reports: [gate] }, workers: {
    'task-017': { report: { changes: { commit: revision } }, lifecycle: 'integrated' },
    'task-018': { gates: { reports: [gate] }, lifecycle: 'integrated' } } };
  const calls = [];
  const client = { publishEvidence: async (n, body) => { calls.push([n, body]); return `https://github.com/a/b/issues/${n}#issuecomment-42`; } };
  const input = { client, parent: 14, tasks: [{ id: 'task-017' }, { id: 'task-018', verificationOnly: true }], registry };
  await reporting.publishAcceptance(input);
  assert.deepEqual(calls.map(([n]) => n), [17, 18, 14]);
  assert.match(calls[2][1], /AC-01/);
  assert.match(calls[2][1], /issues\/17#issuecomment-42/);
  client.publishEvidence = async () => { throw new Error('unconfirmed'); };
  await assert.rejects(reporting.publishAcceptance(input), /unconfirmed/);
});

test('missing parent criteria or stale regression never produce acceptance comments', async () => {
  const revision = 'a'.repeat(40);
  const gate = { stage: 'regression', outcome: 'passed', revision, criteria: [] };
  const input = { parent: 1, client: { publishEvidence: () => assert.fail('premature publication') },
    tasks: [{ id: 'task-002', verificationOnly: true }], criteria: ['AC-01: works'],
    registry: { parentVerification: { outcome: 'passed', revision, reports: [gate] }, workers: { 'task-002': { lifecycle: 'integrated', gates: { reports: [gate] } } } } };
  await assert.rejects(reporting.publishAcceptance(input), /AC-01/);
  gate.criteria.push({ id: 'AC-01', result: 'passed', evidence: 'observed' });
  gate.revision = 'b'.repeat(40);
  await assert.rejects(reporting.publishAcceptance(input), /revision/);
});

test('rechecks the acceptance revision after child receipts and before parent publication', async () => {
  const revision = 'a'.repeat(40);
  const calls = [];
  const registry = { parentVerification: { revision, outcome: 'passed' }, workers: { 'task-017': { lifecycle: 'integrated' } } };
  await assert.rejects(reporting.publishAcceptance({ registry, parent: 14, tasks: [{id:'task-017'}],
    client: { publishEvidence: async n => { calls.push(n); return 'receipt'; } },
    recheck: async sha => { assert.equal(sha, revision); throw Error('Revision changed'); } }), /Revision changed/);
  assert.deepEqual(calls, [17]);
});

test("builds a consolidated parent summary", () => {
  const text = buildGitHubParentSummary({ parent: { identifier: "#14", title: "Feature" }, branch: "crosby/feature", children: [{ identifier: "#17", title: "Adapter" }] });
  assert.match(text, /Completed children/);
  assert.match(text, /#17 — Adapter/);
});
