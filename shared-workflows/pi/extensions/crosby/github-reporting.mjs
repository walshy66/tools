// GitHub is a separate disclosure boundary. Render identifiers and counts, never raw agent prose.
const revisionOf = value => typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value) ? value : 'unverified';
const ids = rows => Array.isArray(rows) ? rows.map(row => row?.id).filter(id => typeof id === 'string' && /^(?:AC|PW|R|T|G)-\d+$/.test(id)).join(', ') : '';

function gateLines(gates) {
  return (gates?.reports ?? []).flatMap(report => {
    if (!['review', 'test', 'regression'].includes(report.stage) || !['passed', 'changes-required', 'blocked'].includes(report.outcome)) return [];
    const digest = revisionOf(report.submission?.artifactHash);
    return [`- ${report.stage}: ${report.outcome} at ${revisionOf(report.revision)}`,
      ...[ ['Findings', report.findings], ['Criteria', report.criteria], ['Scenarios', report.scenarios] ]
        .filter(([, rows]) => ids(rows)).map(([label, rows]) => `  - ${label}: ${ids(rows)}`),
      `  - Checks passed: ${report.checks?.filter(check => check.result === 'passed').length ?? 0}`,
      ...(digest === 'unverified' ? [] : [`  - Evidence SHA-256: ${digest}`])];
  });
}

export function childEvidence(number, worker) {
  if (!/^[1-9]\d*$/.test(String(number))) throw new Error('Invalid issue number.');
  const lines = [`## Crosby verification — #${number}`];
  let attempt = 0;
  function builder(report) {
    if (!report?.changes?.commit) return;
    lines.push(`### Builder report ${++attempt} — ${revisionOf(report.changes.commit)}`);
    if (report.tdd?.length) lines.push(`- Red → Green: ${report.tdd.length} recorded case(s)`);
    if (report.nonExecutableReason) lines.push('- Non-executable scope declared.');
    if (ids(report.responses)) lines.push(`- Repair responses: ${ids(report.responses)}`);
    if (report.risks?.length) lines.push(`- Risks recorded for review: ${report.risks.length}`);
  }
  for (const item of worker.evidence ?? []) {
    if (item.kind === 'builder-completion') builder(item);
    else lines.push(...gateLines(item));
  }
  builder(worker.report);
  lines.push(...gateLines(worker.gates));
  return lines.join('\n');
}

export async function publishAcceptance({ client, parent, tasks, registry, criteria, recheck, renderChild = childEvidence }) {
  const gates = registry.parentVerification;
  const revision = revisionOf(gates?.revision);
  if (gates?.outcome !== 'passed' || revision === 'unverified') throw new Error('Missing verified integrated revision.');
  const regression = tasks.find(task => task.verificationOnly);
  if (regression) {
    const verified = gates.reports?.find(report => report.stage === 'regression');
    const retained = registry.workers[regression.id]?.gates?.reports?.find(report => report.stage === 'regression');
    if (verified?.outcome !== 'passed' || verified.revision !== revision || retained?.revision !== revision || retained.runId !== verified.runId) throw new Error('Regression revision or run mismatch.');
    for (const criterion of criteria ?? []) {
      const id = criterion.match(/^(?:\[[ xX]\]\s*)?(AC-\d+)\b/)?.[1];
      const rows = verified.criteria?.filter(row => row.id === id);
      if (!id || rows?.length !== 1 || rows[0].result !== 'passed' || !rows[0].evidence?.trim()) throw new Error(`Incomplete acceptance evidence: ${id ?? 'unnumbered criterion'}`);
    }
  }
  const lines = ['## Crosby — integrated acceptance', `Verified revision: ${revision}`, ...gateLines(gates)];
  const pending = Object.values(registry.triage ?? {}).filter(entry => !entry.url).length;
  lines.push(`Pending non-blocking triage: ${pending}`, '### Child evidence');
  for (const task of tasks) {
    const number = Number(task.id.match(/^task-(\d+)$/)?.[1]);
    if (!number) throw new Error('Invalid child evidence target.');
    const worker = registry.workers[task.id];
    if (task.executionMode === 'HITL') {
      lines.push(`- #${number}: human decision; no automated builder.`);
      continue;
    }
    if (worker?.lifecycle !== 'integrated') throw new Error(`Missing integrated evidence for #${number}.`);
    const url = await client.publishEvidence(number, await renderChild(number, worker));
    if (!url) throw new Error(`Missing evidence receipt for #${number}.`);
    const risks = Array.isArray(worker.report?.risks) ? worker.report.risks.length : 0;
    const repairs = Number.isSafeInteger(worker.repairAttempts) ? worker.repairAttempts : 0;
    lines.push(`- #${number}: ${url} — ${repairs} repair(s), ${risks} recorded risk(s).`);
  }
  lines.push('Required gates passed. Review the retained detailed evidence and any recorded risks during human acceptance. The parent remains open.');
  await recheck?.(revision);
  const receipt = await client.publishEvidence(parent, lines.join('\n'));
  if (!receipt) throw new Error('Missing parent acceptance receipt.');
  await recheck?.(revision);
  return receipt;
}

function bullets(values, fallback = "- None.") {
  return Array.isArray(values) && values.length ? values.map((value) => `- ${value}`).join("\n") : fallback;
}

export function buildGitHubChildProgress({ child, outcome, summary, changes, verification, recoveryNotes } = {}) {
  return [
    `## Crosby progress — ${child?.identifier ?? "unknown"}`,
    "",
    `Status: ${outcome ?? "unknown"}`,
    "",
    `Summary: ${summary ?? "No summary provided."}`,
    "",
    "Changes:",
    bullets(changes),
    "",
    "Verification:",
    bullets(verification),
    "",
    "Follow-up / risks:",
    bullets(recoveryNotes),
  ].join("\n");
}

export function buildGitHubParentSummary({ parent, children = [], branch, pullRequest } = {}) {
  return [
    `## Crosby final summary — ${parent?.identifier ?? "unknown"}`,
    "",
    `Parent: ${parent?.title ?? "Unknown parent"}`,
    `Branch: ${branch ?? parent?.branchName ?? "unknown"}`,
    ...(pullRequest ? [`Pull request: ${pullRequest}`] : []),
    "",
    "Completed children:",
    children.length ? children.map((child) => `- ${child.identifier} — ${child.title}`).join("\n") : "- None.",
  ].join("\n");
}
