import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { captureScreens, protectedLink } from './publication.mjs';
import * as publisher from './publication.mjs';
test('triage reserves before writing and reconciles lost acknowledgement across restart without duplicate creation', async () => {
  const item = { type: 'observation', title: 'Unused indexes', impact: 'Extra storage', evidence: 'Duplicate index definitions' };
  const rows = [], ledger = {};
  const input = { item, number: 17, revision, repo, approved: [], list: async () => rows,
    save: async entry => { ledger[entry.key] = entry; }, ledger,
    create: async payload => { rows.push({ ...payload, html_url: `${repo}/issues/42` }); throw Error('timeout'); } };
  const pending = await publisher.triage(input);
  assert.equal(pending.state, 'restricted');
  assert.equal(rows.length, 0);
  input.approved.push(pending.disclosure);
  assert.equal((await publisher.triage(input)).state, 'unconfirmed');
  assert.deepEqual(rows[0].labels, ['type:observation', 'status:triage']);
  assert.equal(rows[0].assignees, undefined);
  assert.equal((await publisher.triage({ ...input, ledger: structuredClone(ledger) })).url, `${repo}/issues/42`);
  assert.equal(rows.length, 1);
});
test('publication binds approved evidence to the exact report, withholding raw prose and blocking missing screen references', async () => {
  const report = { stage: 'test', outcome: 'passed', revision, scenarios: [{ id: 'PW-01', result: 'passed' }], screenshots: [{ id: 'PW-01', digest: publisher.digest(png) }] };
  const worker = { report: { changes: { commit: revision }, tdd: [{ criterion: 'AC-01', red: 'private red', green: 'private green' }] }, gates: { reports: [report] } };
  const input = { number: 17, worker, repo, policy: {}, api: async endpoint => endpoint.includes('contents') ? { encoding: 'base64', content: png.toString('base64') } : { private: true } };
  await assert.rejects(publisher.detailedEvidence(input), /immutable/);
  input.policy.links = { [publisher.digest(png)]: `${repo}/blob/${revision}/case.png` };
  const body = await publisher.detailedEvidence(input);
  assert.match(body, /case.png/);
  assert.match(body, /AC-01/);
  assert.doesNotMatch(body, /private red/);
  report.screenshots = [];
  await assert.rejects(publisher.detailedEvidence(input), /PW-01/);
});
test('protected evidence resolves larger GitHub blobs and rejects redirected file metadata', async () => {
  const url = `${repo}/blob/${revision}/case.png`;
  const api = async endpoint => endpoint.includes('contents') ? { type: 'file', encoding: 'none', sha: revision, size: 2000000 } :
    endpoint.includes('git/blobs') ? { encoding: 'base64', content: png.toString('base64') } : { private: true };
  assert.equal(await protectedLink(repo, url, publisher.digest(png), api), url);
  await assert.rejects(protectedLink(repo, url, publisher.digest(png), async endpoint => endpoint.includes('contents') ? { type: 'symlink', encoding: 'base64', content: png.toString('base64') } : { private: true }), /regular/);
});
test('a failed pre-write triage read is retried safely and a second finding still publishes', async () => {
  const items = ['Faster imports', 'Simplify maintenance'].map(title => ({ title, type: 'recommendation', impact: 'Reduced overhead', evidence: 'Repeated work' }));
  const registry = { workers: { 'task-017': { gates: { reports: [{ revision, triage: items }] } } }, triage: {} };
  let fail = true;
  const created = [];
  const input = { registry, policy: { approved: [] }, notify: () => {}, save: entry => { registry.triage[entry.key] = entry; },
    client: { repository: repo, listTriage: async () => { if (fail) { fail = false; throw Error('offline'); } return []; },
      createTriage: async row => { created.push(row.title); return `${repo}/issues/${created.length}`; } } };
  await publisher.processTriage(input);
  input.policy.approved = Object.values(registry.triage).map(row => row.disclosure);
  await publisher.processTriage(input);
  assert.deepEqual(created, ['Simplify maintenance']);
  await publisher.processTriage(input);
  assert.deepEqual(created, ['Simplify maintenance', 'Faster imports']);
});
test('approved sanitised detail is rendered only for the exact repository, child and evidence digest', async () => {
  const worker = { report: { changes: { commit: revision }, tdd: [{ criterion: 'AC-01', test: 'Invalid input', red: 'Accepted invalid input', green: 'Rejected invalid input' }] } };
  const input = { repo, number: 17, worker, policy: { approved: [] } };
  const brief = await publisher.detailedEvidence(input);
  assert.doesNotMatch(brief, /Invalid input/);
  input.policy.approved.push(brief.match(/Detail disclosure: ([a-f0-9]{64})/)[1]);
  assert.match(await publisher.detailedEvidence(input), /Rejected invalid input/);
  assert.doesNotMatch(await publisher.detailedEvidence({ ...input, number: 18 }), /Rejected invalid input/);
  worker.report.tdd[0].green = 'Changed result';
  assert.doesNotMatch(await publisher.detailedEvidence(input), /Changed result/);
});
test('unavailable duplicate lookup cannot create issues or erase an ambiguous reservation', async () => {
  const item = { type: 'observation', title: 'Unused indexes', impact: 'Storage', evidence: 'Duplicate' };
  const ledger = {};
  const input = { item, number: 17, revision, repo, approved: [], save: async () => {}, ledger,
    list: async () => [], create: async () => { throw Error('unknown write'); } };
  input.approved.push((await publisher.triage(input)).disclosure);
  await publisher.triage(input);
  input.list = async () => { throw Error('offline'); };
  assert.equal((await publisher.triage(input)).state, 'unconfirmed');
  input.list = async () => [];
  let writes = 0;
  input.create = async () => { writes++; };
  await publisher.triage(input);
  assert.equal(writes, 0);
});
const revision = 'a'.repeat(40);
const repo = 'https://github.com/a/b';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF7sAAAAASUVORK5CYII=', 'base64');
test('browser evidence must cover each scenario, remain local to the assigned run and match the private immutable copy', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'screens-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const report = { stage: 'test', outcome: 'passed', scenarios: [{ id: 'PW-01', result: 'passed' }] };
  await assert.rejects(captureScreens(report, dir), /PW-01/);
  report.screenshots = [{ id: 'PW-01', file: '../escape.png' }];
  await assert.rejects(captureScreens(report, dir), /filename/);
  report.screenshots[0].file = 'case.png';
  await writeFile(path.join(dir, 'case.png'), png);
  const [screen] = await captureScreens(report, dir);
  const link = `${repo}/blob/${revision}/screens/case.png`;
  const api = async endpoint => endpoint.includes('contents') ? { encoding: 'base64', content: png.toString('base64') } : { private: true };
  assert.equal(await protectedLink(repo, link, screen.digest, api), link);
  await assert.rejects(protectedLink(repo, link, screen.digest, async () => ({ private: false })), /private/);
  await assert.rejects(protectedLink(repo, link.replace(revision, 'main'), screen.digest, api), /immutable/);
  await assert.rejects(protectedLink(repo, link, revision, api), /match/);
});
