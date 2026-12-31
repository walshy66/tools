import assert from "node:assert/strict";
import test from "node:test";
import { createGitHubClient } from "./github-client.mjs";

function issue(number, body = "") {
  return { number, title: `Issue ${number}`, body, state: "OPEN", labels: [], url: `https://github.com/walshy66/tools/issues/${number}`, comments: [] };
}

test('loads native sub-issues across pages without a body checklist and rejects cross-repository references', async () => {
  const parent = { ...issue(14, '## Acceptance Criteria\n- AC-01: Works'), labels: ['type:parent', 'status:ready'] };
  const linked = number => ({ number, html_url: issue(number).url });
  const pages = [[linked(17)], [linked(18)]];
  const client = createGitHubClient({ repository: 'https://github.com/walshy66/tools', exec: async (_, args) => {
    if (args[0] === 'api') {
      assert.deepEqual(args, ['api', 'repos/walshy66/tools/issues/14/sub_issues', '--paginate', '--slurp']);
      return { code: 0, stdout: JSON.stringify(pages) };
    }
    return { code: 0, stdout: JSON.stringify(args[2] === '14' ? parent : issue(Number(args[2]))) };
  } });
  assert.deepEqual((await client.loadParentQueue('#14')).children.map(child => child.identifier), ['#17', '#18']);
  pages[1][0].html_url = 'https://github.com/other/repo/issues/18';
  await assert.rejects(client.loadParentQueue('#14'), /repository/);
});

test("loads an ordered GitHub parent queue and normalizes children", async () => {
  const calls = [];
  const client = createGitHubClient({ repository: "git@github.com:walshy66/tools.git", exec: async (_command, args) => {
    calls.push(args);
    const number = args[2];
    return { code: 0, stdout: JSON.stringify(number === "14" ? issue(14, "## Child Issues\n- [ ] #17\n- [ ] #18") : issue(Number(number))), stderr: "" };
  } });
  const queue = await client.loadParentQueue("#14");
  assert.deepEqual(queue.children.map((child) => child.identifier), ["#17", "#18"]);
  assert.deepEqual(calls.map((args) => args.slice(0, 3)), [["issue", "view", "14"], ["issue", "view", "17"], ["issue", "view", "18"]]);
});

test("fails closed when an issue belongs to another repository", async () => {
  const client = createGitHubClient({ repository: "https://github.com/walshy66/tools", exec: async () => ({ code: 0, stdout: JSON.stringify({ ...issue(1), url: "https://github.com/other/repo/issues/1" }), stderr: "" }) });
  await assert.rejects(() => client.loadIssue("1"), /belongs to https:\/\/github\.com\/other\/repo/);
});

test('a lost publication acknowledgement is reconciled by matching authenticated comment before any retry', async () => {
  let writes = 0;
  const url = 'https://github.com/walshy66/tools/issues/17#issuecomment-42';
  const comments = [{ user: { login: 'other' }, body: 'safe report', html_url: url }];
  const client = createGitHubClient({ repository: 'https://github.com/walshy66/tools', exec: async (_, args) => {
    if (args[0] === 'api') return { code: 0, stdout: JSON.stringify(args[1] === 'user' ? { login: 'publisher' } : [comments]) };
    writes++;
    comments.push({ user: { login: 'publisher' }, body: 'safe report', html_url: url });
    return { code: 1, stderr: 'timeout' };
  } });
  await assert.rejects(client.publishEvidence(17, 'safe report'), /unconfirmed/);
  assert.equal(await client.publishEvidence(17, 'safe report'), url);
  assert.equal(writes, 1);
});

test('rejects extra content disguised as an evidence receipt', async () => {
  const client = createGitHubClient({ repository: 'https://github.com/a/b', exec: async (_, args) => ({ code: 0,
    stdout: args[0] === 'api' ? (args[1] === 'user' ? '{"login":"publisher"}' : '[[]]') : 'https://github.com/a/b/issues/17#private\n@everyone#issuecomment-42' }) });
  await assert.rejects(client.publishEvidence(17, 'report'), /unconfirmed/);
});

test("uses GitHub label transitions and issue comments", async () => {
  const calls = [];
  const client = createGitHubClient({ exec: async (_command, args) => { calls.push(args); return { code: 0, stdout: "", stderr: "" }; } });
  await client.moveIssue("17", "Building");
  await client.addComment("14", "progress");
  assert.deepEqual(calls[0].slice(0, 5), ["issue", "edit", "17", "--add-label", "status:building"]);
  assert.deepEqual(calls[1], ["issue", "comment", "14", "--body", "progress"]);
});
