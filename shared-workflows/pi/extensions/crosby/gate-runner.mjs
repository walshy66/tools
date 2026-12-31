import { contractHash } from './quality-gates.mjs';

export async function runTaskGates({ task, stage, ...context }) {
  if (task.contractError || !task.reviewContext || !task.browserAcceptance) return { outcome: 'blocked', summary: task.contractError || 'Missing review/browser contract.', requiredHumanAction: 'Update the issue using breakdown; preserve approved criteria and supply the missing sections.' };
  if (typeof stage !== 'function') throw new Error('Independent gate stage adapter is required.');
  const builder = context.report ?? context.worker?.completionReport;
  if (/Use the `tdd` skill/i.test(task.guardrails ?? '') && !builder?.tdd?.length && !builder?.nonExecutableReason?.trim()) {
    return { outcome: 'blocked', summary: 'Missing revision-bound Red → Green evidence.', requiredHumanAction: 'Supply the original evidence or explain why no executable behaviour changed. Do not reconstruct results.' };
  }
  const missing = context.worker?.pendingFindings?.findings?.filter(finding => !builder?.responses?.some(response => response.id === finding.id));
  if (missing?.length) return { outcome: 'blocked', summary: `Missing repair responses: ${missing.map(f => f.id).join(', ')}`, requiredHumanAction: 'Supply the correction and verification for each finding.' };
  const reports = [];
  for (const role of ['review', ...(task.browserAcceptance.required ? ['test'] : [])]) {
    const report = await stage({ ...context, task, stage: role, expectedRevision: reports[0]?.revision, reviewRunId: reports[0]?.runId });
    reports.push(report);
    if (report.outcome === 'passed' && (!report.revision || report.revision !== reports[0].revision)) return { outcome: 'blocked', summary: 'Verification reports do not refer to one stable revision.', requiredHumanAction: 'Stop concurrent changes and rerun verification on a stable revision.', reports };
    if (report.outcome === 'changes-required' && report.repairable !== true) return { ...report, outcome: 'blocked', requiredHumanAction: report.requiredHumanAction || `Resolve the scope/requirement decision: ${report.summary}`, reports };
    if (report.outcome !== 'passed') return { ...report, reports };
  }
  return { outcome: 'passed', summary: 'Required code review and browser gates passed.', reports, revision: reports[0].revision, contractHash: contractHash(task) };
}
