import test from "node:test";
import assert from "node:assert/strict";
import { buildModelCandidates, selectTaskModel } from "./model-selector.mjs";

import * as selector from './model-selector.mjs';
import { createRegistryStore, readRegistry } from './registry.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
test('availability probes reserve at most two transient retries across restart without using builder repairs', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'probe-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const makeStore = () => createRegistryStore({ root, repositoryIdentity: 'repo', parentKey: 'parent' });
  let calls = 0;
  const input = { task, role: 'builder', model: 'a/one', authenticate: async () => { calls++; throw Object.assign(new Error('temporary'), { code: 'ECONNRESET' }); } };
  await assert.rejects(selector.probeModel({ ...input, store: makeStore() }), /exhausted/);
  assert.equal(calls, 3);
  await assert.rejects(selector.probeModel({ ...input, store: makeStore() }), /exhausted/);
  assert.equal(calls, 4);
  assert.deepEqual((await readRegistry(makeStore())).workers, {});
  assert.equal(await selector.probeModel({ ...input, store: makeStore(), authenticate: async () => ({ ok: false, error: 'insufficient_quota' }) }), 'quota');
});

test('unclassified provider failures are not mistaken for confirmed unavailability', async () => {
  await assert.rejects(selector.probeModel({ task, role: 'builder', model: 'a/one', authenticate: async () => { throw Error('unexpected response'); } }), /unresolved/);
});

const task = {
  id: "task-003",
  title: "Enforce workspace isolation",
  outcome: "Cross-workspace reads are denied server-side.",
  acceptanceCriteria: ["Repository access is workspace scoped.", "Regression tests cover denial."],
  fileScope: ["backend/src/modules/current-state"],
  verification: ["npm test"],
  guardrails: "Do not weaken backend authority.",
};

const candidates = [
  { model: "openai-codex/gpt-5.6-luna", reasoning: true, contextWindow: 272000 },
  { model: "openai-codex/gpt-5.6-sol", reasoning: true, contextWindow: 272000 },
  { model: "openai-codex/gpt-5.6-terra", reasoning: true, contextWindow: 272000 },
];

test("the default candidate pool honours available reasoning models regardless of controlling provider or family", () => {
  const pool = buildModelCandidates({
    currentModel: { provider: "openai-codex", id: "gpt-5.6-sol" },
    availableModels: [
      { provider: "openai-codex", id: "gpt-5.6-luna", reasoning: true, contextWindow: 272000 },
      { provider: "openai-codex", id: "gpt-5.6-sol", reasoning: true, contextWindow: 272000 },
      { provider: "openai-codex", id: "gpt-5.3-codex-spark", reasoning: true, contextWindow: 128000 },
      { provider: "openai-codex", id: "gpt-5.4-mini", reasoning: true, contextWindow: 272000 },
      { provider: "openai-codex", id: "gpt-5.6-sol-20260101", reasoning: true, contextWindow: 272000 },
      { provider: "anthropic", id: "claude-sonnet-5", reasoning: true, contextWindow: 1000000 },
    ],
  });

  assert.deepEqual(pool.map(candidate => candidate.model).sort(), [
    'anthropic/claude-sonnet-5', 'openai-codex/gpt-5.3-codex-spark', 'openai-codex/gpt-5.4-mini',
    'openai-codex/gpt-5.6-luna', 'openai-codex/gpt-5.6-sol', 'openai-codex/gpt-5.6-sol-20260101',
  ].sort());
});

test('filters unsupported effort and visual capability before diversity and falls back on confirmed provider quota', async () => {
  const pool = ['a/one', 'a/two', 'b/text', 'c/low', 'd/visual'].map(model => ({ model,
    levels: [model === 'c/low' ? 'low' : 'high'], input: model === 'b/text' ? ['text'] : ['text', 'image'] }));
  const seen = [];
  const input = { candidates: pool, builderModel: 'd/builder', task: { ...task, role: 'test', thinkingHint: 'high', modelHint: 'a/one' },
    assess: async prompt => prompt.match(/^- (\S+) /m)[1], probe: async model => { seen.push(model); return model === 'a/one' ? 'quota' : 'available'; } };
  const result = await selectTaskModel(input);
  assert.equal(result.model, 'd/visual');
  assert.equal(result.thinking, 'high');
  assert.equal(result.sameProviderFallback, true);
  assert.match(result.reason, /quota/);
  assert.deepEqual(seen, ['a/one', 'd/visual']);
  await assert.rejects(selectTaskModel({ ...input, task: { ...input.task, thinkingHint: 'max' } }), /effort/);
});

test('routes verification against the actual builder, preferring another provider then another model before reuse', async () => {
  const builderModel = candidates[0].model;
  const other = { model: 'anthropic/example', reasoning: true };
  const select = pool => selectTaskModel({ task: { ...task, role: 'review' }, builderModel, candidates: pool,
    assess: async prompt => prompt.match(/^- (\S+) /m)[1] });
  assert.equal((await select([...candidates, other])).model, other.model);
  const fallback = await select(candidates);
  assert.equal(fallback.model, candidates[1].model);
  assert.equal(fallback.sameProviderFallback, true);
  assert.equal((await select([candidates[0]])).model, builderModel);
});

test("selects an allowed task model and applies valid issue thinking settings", async () => {
  let assessmentPrompt = "";
  const selection = await selectTaskModel({
    task,
    candidates,
    assess: async (prompt) => {
      assessmentPrompt = prompt;
      return "openai-codex/gpt-5.6-terra";
    },
  });

  assert.deepEqual(selection, {
    model: "openai-codex/gpt-5.6-terra",
    thinking: "medium",
    source: "orchestrator",
  });
  assert.match(assessmentPrompt, /Enforce workspace isolation/);
  assert.match(assessmentPrompt, /openai-codex\/gpt-5\.6-luna/);
  assert.match(assessmentPrompt, /Return exactly one model identifier/);
});

test("uses valid model and thinking labels as launch settings", async () => {
  const selection = await selectTaskModel({
    task: { ...task, modelHint: "openai-codex/gpt-5.6-luna", thinkingHint: "high" },
    candidates,
    assess: async () => "openai-codex/gpt-5.6-terra",
  });
  assert.deepEqual(selection, { model: "openai-codex/gpt-5.6-luna", thinking: "high", source: "issue-label" });
});

test("fails closed when the orchestrator returns a model outside the allowed pool", async () => {
  await assert.rejects(
    selectTaskModel({ task, candidates, assess: async () => "openrouter/auto" }),
    /selected unavailable model 'openrouter\/auto'/,
  );
});
