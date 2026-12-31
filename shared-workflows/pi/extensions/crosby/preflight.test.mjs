import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createPreflight } from './preflight.mjs';

const task = { id: 'task-001', executionMode: 'AFK', browserAcceptance: { required: false } };
async function fixture(t) {
  const source = await mkdtemp(path.join(tmpdir(), 'crosby-preflight-'));
  t.after(() => rm(source, { recursive: true, force: true }));
  const input = { source, build: { parentBranch: 'feature/14', tasks: [task] }, registry: { workers: {} } };
  const calls = [];
  const exec = async (name, args) => {
    calls.push([name, ...args]);
    return { code: 0, stdout: args[0] === 'status' ? '' : 'ready' };
  };
  return { input, calls, exec, source };
}

test('previews browser and regression blockers before dispatch and rechecks only the affected assignment', async t => {
  const { input, source, exec } = await fixture(t);
  await writeFile(path.join(source, 'AGENTS.md'), 'Repository guidance');
  const browser = { ...task, id: 'task-002', browserAcceptance: { required: true } };
  const regression = { ...task, id: 'task-003', verificationOnly: true };
  input.build.tasks.push(browser, regression);
  let available = false, probes = 0;
  const check = createPreflight({ exec: async (name, ...args) => {
    if (name === 'git') return exec(name, ...args);
    probes++;
    return { code: available ? 0 : 1, stdout: available ? 'playwright-cli' : '' };
  } });
  const result = await check(input);
  assert.match(result.blockers[browser.id], /playwright-cli/);
  assert.match(result.blockers[regression.id], /crosby.json/);
  assert.equal(await result.checkTask(task), null);
  assert.equal(probes, 1);
  available = true;
  assert.equal(await result.checkTask(browser), null);
  await mkdir(path.join(source, '.pi'));
  await writeFile(path.join(source, '.pi/crosby.json'), JSON.stringify({ version: 1, finalIntegrationCommands: ['npm test'] }));
  assert.equal(await result.checkTask(regression), null);
  assert.equal(probes, 2);
});

test('blocks unsafe parent refs, missing committed guidance and unowned retained assignments before any dispatch', async t => {
  const { input, exec, source } = await fixture(t);
  await writeFile(path.join(source, 'AGENTS.md'), 'Rules');
  for (const [operation, message] of [['check-ref-format', /branch/], ['show', /AGENTS.md/]]) {
    const check = createPreflight({ exec: async (name, args) => args[0] === operation ? { code: 1 } : exec(name, args) });
    await assert.rejects(check(input), message);
  }
  input.registry.nativeAction = { assignment: 'task-999', threadId: 'old', taskId: 'run' };
  await assert.rejects(createPreflight({ exec })(input), /retained/);
  input.registry.nativeAction = { assignment: task.id };
  await assert.rejects(createPreflight({ exec })(input), /retained/);
});

test('GitHub preflight verifies repository identity, issue permissions and required labels without writes', async t => {
  const { input, exec, source } = await fixture(t);
  await writeFile(path.join(source, 'AGENTS.md'), 'Rules');
  input.identity = 'git@github.com:example/tools.git';
  input.build.tasks.push({ ...task, id: 'task-002', verificationOnly: true });
  const metadata = { nameWithOwner: 'example/tools', hasIssuesEnabled: true, viewerPermission: 'READ', isArchived: false };
  const labels = ['status:building', 'status:review'];
  const check = createPreflight({ github: true, exec: async (name, args) => {
    if (name !== 'gh') return exec(name, args);
    assert.ok(['repo', 'api'].includes(args[0]));
    return { code: 0, stdout: JSON.stringify(args[0] === 'repo' ? metadata : [labels.map(name => ({ name }))]) };
  } });
  await assert.rejects(check(input), /permission/);
  metadata.viewerPermission = 'WRITE';
  await assert.rejects(check(input), /status:test/);
  labels.push('status:test');
  await check(input);
  metadata.nameWithOwner = 'another/repo';
  await assert.rejects(check(input), /repository identity/);
});

test('dispatch rechecks the GitHub assignment and honours fresh worker settings without accepting changed scope', async t => {
  const { input, source } = await fixture(t);
  await writeFile(path.join(source, 'AGENTS.md'), 'Rules');
  const original = { number: '1', title: 'Child', body: 'Approved', state: { name: 'Ready to Build' },
    labels: { nodes: ['type:child', 'mode:afk', 'model:example/default', 'thinking:medium'].map(name => ({ name })) } };
  const current = structuredClone(original);
  const queue = { parent: { state: { name: 'Ready' } }, children: [original] };
  const check = createPreflight({ queue, loadIssue: async () => current, exec: async (_, args) => ({ code: 0,
    stdout: args[0] === 'branch' ? input.build.parentBranch : args[0] === 'status' ? '' : 'ready' }) });
  const result = await check(input);
  const assignment = { ...task, modelHint: 'example/default' };
  const context = { parent: { path: source } };
  current.labels.nodes[2].name = 'model:another/selected';
  assert.equal(await result.checkTask(assignment, context), null);
  assert.equal(assignment.modelHint, 'another/selected');
  current.body = 'Changed';
  assert.match(await result.checkTask(assignment, context), /changed/);
  current.body = original.body;
  current.state.name = 'Building';
  assert.match(await result.checkTask(assignment, context), /claimed/);
});

test('a parent already in TEST is left for human acceptance', async t => {
  const { input, source, exec } = await fixture(t);
  await writeFile(path.join(source, 'AGENTS.md'), 'Rules');
  const queue = { parent: { state: { name: 'TEST' } }, children: [] };
  await assert.rejects(createPreflight({ queue, exec })(input), /human acceptance/);
});

test('uses committed .codex/AGENTS.md as guidance when root AGENTS.md is absent', async t => {
  const { input, source, exec } = await fixture(t);
  await mkdir(path.join(source, '.codex'));
  await writeFile(path.join(source, '.codex/AGENTS.md'), 'Approved project guidance');
  const calls = [];
  const check = createPreflight({ exec: async (name, args, options) => {
    calls.push([name, ...args]);
    if (name === 'git' && args[0] === 'branch') return { code: 0, stdout: input.build.parentBranch };
    return exec(name, args, options);
  } });
  const result = await check(input);
  assert.equal(input.build.governingInstructions, '.codex/AGENTS.md');
  assert.equal(calls.some(call => call[0] === 'git' && call[1] === 'show' && call[2] === 'HEAD:.codex/AGENTS.md'), true);
  assert.equal(await result.checkTask(task, { parent: { path: source } }), null);
});

test('mandatory root guidance must be readable and non-empty before any claims', async t => {
  const { input, exec, source } = await fixture(t);
  const check = createPreflight({ exec });
  await assert.rejects(check(input), /AGENTS.md/);
  await writeFile(path.join(source, 'AGENTS.md'), '   ');
  await assert.rejects(check(input), /AGENTS.md/);
  await writeFile(path.join(source, 'AGENTS.md'), 'Read repository standards.');
  await check(input);
});
