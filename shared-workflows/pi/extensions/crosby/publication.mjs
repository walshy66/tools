import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';

import { childEvidence } from './github-reporting.mjs';

export async function disclosurePolicy(root, repo) {
  try {
    const policy = JSON.parse(await readFile(path.join(root, 'disclosure', `${digest(repo)}.json`), 'utf8'));
    if (policy.repository === repo && Array.isArray(policy.approved)) return policy;
  } catch { /* Missing or invalid policy cannot authorise disclosures. */ }
  return { approved: [] };
}

export async function processTriage({ registry, client, policy, save, notify, signal }) {
  const ledger = { ...registry.triage };
  for (const [id, worker] of Object.entries(registry.workers)) {
    const number = Number(id.match(/^task-(\d+)$/)?.[1]);
    if (!number) continue;
    for (const report of gateReports(worker)) {
      for (const item of Array.isArray(report.triage) ? report.triage : []) {
        signal?.throwIfAborted();
        try {
          const entry = await triage({ item, number, revision: report.revision, repo: client.repository,
            approved: policy.approved, list: client.listTriage, create: client.createTriage, save, ledger });
          if (!entry.url) notify(`Triage #${number}: ${entry.state}. Inspect retained evidence.`);
        } catch (error) {
          if (error.name === 'AbortError') throw error;
          notify(`Triage #${number}: unable to persist receipt. Reconcile before retrying.`);
        }
      }
    }
  }
}

export function gateReports(worker) {
  return [...(worker.evidence ?? []), worker.gates].flatMap(item => item?.reports ?? []);
}

export async function detailedEvidence({ number, worker, repo, policy, api }) {
  const lines = [childEvidence(number, worker), '### Evidence by revision'];
  const link = hash => protectedLink(repo, policy.links?.[hash], hash, api);
  const details = [];
  const detail = (label, value) => {
    if (typeof value === 'string' && value.trim()) details.push(`${label}: ${value.trim()}`);
  };
  for (const report of [...(worker.evidence ?? []).filter(item => item.kind === 'builder-completion'), worker.report]) {
    if (!report?.changes) continue;
    const commit = report.changes.commit;
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('Builder evidence requires a full commit.');
    lines.push(`- ${commit}`);
    detail('Revision', commit);
    detail('Delivered', report.summary);
    detail('Non-executable scope', report.nonExecutableReason);
    for (const risk of report.risks ?? []) detail('Residual risk', risk);
    for (const row of report.responses ?? []) {
      detail(row.id, row.correction);
      detail('Verification', row.verification);
    }
    for (const row of report.tdd ?? []) {
      const label = typeof row.criterion === 'string' && /^AC-\d+$/.test(row.criterion) ? row.criterion : 'Behaviour';
      detail(label, row.test);
      detail('Red', row.red);
      detail('Green', row.green);
      lines.push(`  - ${label}: Red → Green; case SHA-256 ${digest(JSON.stringify(row))}`);
    }
    for (const [i, check] of (report.verification ?? []).entries()) lines.push(`  - Check ${i + 1}: ${check.result === 'passed' ? 'passed' : 'skipped'}`);
    const hash = digest(JSON.stringify(report));
    lines.push(`  - Builder record: ${policy.links?.[hash] ? await link(hash) : hash}`);
  }
  for (const gate of gateReports(worker)) {
    if (!['review', 'test', 'regression'].includes(gate.stage)) continue;
    detail(`${gate.stage} at ${gate.revision}`, gate.summary);
    for (const row of gate.criteria ?? []) detail(row.id, row.evidence);
    for (const row of gate.findings ?? []) {
      detail(row.id, row.finding);
      detail('Evidence', row.evidence);
      detail('Requested correction', row.action);
    }
    const hash = gate.submission?.reportHash;
    if (hash && policy.links?.[hash]) lines.push(`- ${gate.stage} report: ${await link(hash)}`);
    if (gate.stage === 'review') continue;
    for (const scenario of gate.scenarios ?? []) {
      if (!['passed', 'failed'].includes(scenario.result)) continue;
      if (!/^PW-\d+$/.test(scenario.id)) throw new Error('Invalid scenario identifier.');
      const screens = gate.screenshots?.filter(screen => screen.id === scenario.id);
      if (!screens?.length) throw new Error(`Missing screenshot for ${scenario.id}`);
      for (const screen of screens) lines.push(`- ${scenario.id} (${scenario.result}): ${await link(screen.digest)}`);
    }
  }
  if (details.length) {
    const text = details.join('\n');
    const disclosure = digest(JSON.stringify([repo, number, text]));
    lines.push(`Detail disclosure: ${disclosure}`);
    if (policy.approved?.includes(disclosure) && !/```|@|https?:|[a-z]:[\\/]|(?:^|\s)\/|bearer\s|(?:password|secret|token)\s*[:=]/im.test(text)) {
      lines.push('### Approved detail', '```text', text, '```');
    } else lines.push('Narrative retained locally; not cleared for disclosure.');
  }
  return lines.join('\n');
}

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export async function captureScreens(report, dir) {
  if (!['test', 'regression'].includes(report.stage)) return [];
  const screens = [];
  for (const { id, file } of report.screenshots ?? []) {
    if (typeof file !== 'string' || !/^[a-zA-Z0-9_-]+\.png$/.test(file)) throw new Error('Invalid screenshot filename.');
    if (!report.scenarios?.some(row => row.id === id)) throw new Error('Screenshot scenario unknown.');
    const target = path.join(dir, file);
    const stat = await lstat(target);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 10_000_000) throw new Error('Unsafe screenshot.');
    const bytes = await readFile(target);
    if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Expected PNG evidence.');
    screens.push({ id, file, digest: digest(bytes) });
  }
  for (const scenario of report.scenarios ?? []) {
    if (['passed', 'failed'].includes(scenario.result) && !screens.some(s => s.id === scenario.id)) throw new Error(`Missing screenshot for ${scenario.id}`);
  }
  return screens;
}

const normal = text => text.trim().toLowerCase().replace(/\s+/g, ' ');
export async function triage({ item, number, revision, repo, approved, list, create, save, ledger }) {
  const { type, title, impact, evidence } = item ?? {};
  if (!['recommendation', 'observation'].includes(type) || ![title, impact, evidence].every(value => typeof value === 'string' && value.trim() && value.length <= 1000) || !Number.isSafeInteger(number) || !/^[0-9a-f]{40,64}$/.test(revision)) return { state: 'invalid' };
  const key = digest(normal(title));
  const disclosure = digest(JSON.stringify([repo, number, revision, type, title, impact, evidence]));
  const record = async (state, url) => {
    const entry = { key, disclosure, state, number, revision, url };
    await save(entry);
    ledger[key] = entry;
    return entry;
  };
  const prior = ledger[key];
  if (prior?.url) return prior;
  const marker = `<!-- crosby-triage:${key} -->`;
  const valid = url => typeof url === 'string' && url.startsWith(`${repo}/issues/`) && /^[1-9]\d*$/.test(url.slice(repo.length + 8));
  try {
    if (!['reserved', 'unconfirmed'].includes(prior?.state) && (!approved.includes(disclosure) || /[\r\n@<>]|https?:|(?:closes?|fix(?:es)?|resolves?)\s+#/i.test([title, impact, evidence].join(' ')))) return await record('restricted');
    const existing = (await list()).find(row => !row.pull_request && (normal(row.title) === normal(title) || row.body?.includes(marker)));
    if (existing && valid(existing.html_url)) return await record('matched', existing.html_url);
    if (existing || ['reserved', 'unconfirmed'].includes(prior?.state)) return await record('unconfirmed');
    await record('reserved');
    const url = await create({ title, body: `${marker}\nSource: #${number} at ${revision}\n\nImpact: ${impact}\n\nEvidence: ${evidence}`, labels: [`type:${type}`, 'status:triage'] });
    return await record(valid(url) ? 'published' : 'unconfirmed', valid(url) ? url : undefined);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return record(['reserved', 'unconfirmed'].includes(ledger[key]?.state) ? 'unconfirmed' : 'pending');
  }
}

export async function protectedLink(repo, url, hash, api) {
  const prefix = `${repo}/blob/`;
  const match = typeof url === 'string' && url.startsWith(prefix) && url.slice(prefix.length).match(/^([a-f0-9]{40})\/([\w./-]+)$/);
  if (!match || match[2].split('/').some(part => !part || part === '.' || part === '..')) throw new Error(`Missing approved immutable evidence reference for ${hash}.`);
  const root = `repos/${repo.slice('https://github.com/'.length)}`;
  if ((await api(root)).private !== true) throw new Error('Evidence repository must be private.');
  let data = await api(`${root}/contents/${match[2]}?ref=${match[1]}`);
  if (data.type && data.type !== 'file') throw new Error('Evidence must be a regular file.');
  if (data.encoding === 'none' && data.size <= 10_000_000 && /^[a-f0-9]{40}$/.test(data.sha)) {
    data = await api(`${root}/git/blobs/${data.sha}`);
  }
  if (data.encoding !== 'base64' || digest(Buffer.from(data.content, 'base64')) !== hash) throw new Error('Remote evidence does not match retained bytes.');
  return url;
}
