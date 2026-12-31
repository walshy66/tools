import { randomUUID, createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contractHash, validateGateReport } from './quality-gates.mjs';
import { readRegistry, updateRegistry } from './registry.mjs';

export async function assertStableRevision(exec, cwd, expected) {
  const head = await exec('git', ['rev-parse', 'HEAD'], { cwd });
  const status = await exec('git', ['status', '--porcelain'], { cwd });
  if (head.code !== 0 || status.code !== 0 || status.stdout.trim()) throw new Error('Verification requires a clean, committed worktree; preserve changes and inspect it.');
  const revision = head.stdout.trim();
  if (expected && revision !== expected) throw new Error('Revision changed during verification; prior reports are invalid.');
  return revision;
}

export async function persistGateReport({ requestPath, report, pane, exec }) {
  const request = JSON.parse(await readFile(requestPath, 'utf8'));
  if (request.pane !== pane) throw new Error('Only the assigned independent verifier pane may report this gate.');
  const validated = validateGateReport({ ...report, runId: request.runId, stage: request.stage, revision: request.revision, contractHash: request.contractHash }, request);
  const receipt = await readGateEvidence(validated, request);
  await assertStableRevision(exec, request.cwd, request.revision);
  const submitted = { ...validated, submission: { pane, reportHash: validated.reportHash, artifactHash: receipt, submittedAt: new Date().toISOString() } };
  await writeFile(request.resultPath, JSON.stringify(submitted, null, 2), { flag: 'wx' });
  return submitted;
}

import { captureScreens } from './publication.mjs';

async function readGateEvidence(validated, request) {
  const reportReal = await realpath(validated.reportPath);
  const artifactsReal = await realpath(request.artifactDir);
  const relative = path.relative(artifactsReal, reportReal);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Gate report must be inside its assigned artifact directory.');
  const evidence = await readFile(reportReal, 'utf8');
  if (!evidence.trim()) throw new Error('Gate report artifact is empty.');
  const screenshots = await captureScreens(validated, artifactsReal);
  const hash = createHash('sha256').update(evidence);
  validated.reportHash = hash.copy().digest('hex');
  if (screenshots.length) {
    validated.screenshots = screenshots;
    hash.update(JSON.stringify(screenshots));
  }
  return hash.digest('hex');
}

export async function validateSubmittedGateReport(report, request) {
  const validated = validateGateReport(report, request);
  if (validated.submission?.pane !== request.pane || !validated.submission?.submittedAt) throw new Error('Gate result lacks assigned-pane submission receipt.');
  if (await readGateEvidence(validated, request) !== validated.submission.artifactHash) throw new Error('Gate evidence changed after submission.');
  return validated;
}

export async function ensureGateAgentsSettled({ herdr, store, taskId }) {
  if (!store) return;
  const registry = await readRegistry(store);
  for (const gate of Object.values(registry.gateRuns ?? {})) {
    if (gate.taskId !== taskId || gate.lifecycle === 'reported') continue;
    if (!(gate.agent || gate.pane)) {
      if (!gate.artifactDir) throw new Error('Incomplete verifier launch record has no recovery evidence; inspect the registry before resuming.');
      try {
        const request = JSON.parse(await readFile(path.join(gate.artifactDir, 'request.json'), 'utf8'));
        if (request.task?.id !== taskId || !request.pane) throw new Error('Incomplete verifier launch identity.');
        gate.pane = request.pane;
      } catch (error) {
        // No request was published, so no verifier could have been started or prompted.
        if (error.code === 'ENOENT') continue;
        throw new Error(`Cannot recover verifier launch identity: ${error.message}`);
      }
    }
    let inspection;
    try { inspection = await herdr.inspectAgent({ agent: gate.agent ?? gate.pane }); }
    catch {
      const snapshot = await herdr.snapshot();
      if (gate.pane && !JSON.stringify(snapshot).includes(JSON.stringify(gate.pane))) continue;
      throw new Error(`Cannot establish whether retained verifier ${gate.agent ?? gate.pane} is stopped. Inspect its pane before retrying.`);
    }
    if (!['idle', 'done'].includes(inspection.state)) throw new Error(`Retained verifier ${gate.agent ?? gate.pane} is ${inspection.state}; settle or stop it before resuming.`);
  }
}

export function createGateStage({ herdr, nativeRequest, exec, root, selectModel, onProgress, timeoutMs = 45 * 60_000, pollMs = 1000, signal }) {
  return async function runStage({ task, taskWorktree, worker, stage, store, build, expectedRevision, reviewRunId }) {
    const registry = store && (nativeRequest || task.childContracts) ? await readRegistry(store) : null;
    const active = nativeRequest && registry?.nativeAction;
    const retained = active?.assignment === task.id ? active : null;
    const replayReview = retained?.role === 'test' && stage === 'review';
    const retainedId = replayReview ? retained.reviewRunId : retained?.gateRunId;
    if (active && (!retainedId || (!replayReview && retained.role !== stage) || !/^[a-f0-9-]{36}$/.test(retainedId))) {
      throw new Error('Reconcile the outstanding native gate before starting another verifier.');
    }
    const runId = retainedId ?? randomUUID();
    const artifactDir = path.join(root, 'gate-runs', runId);
    await mkdir(artifactDir, { recursive: true });
    const requestPath = path.join(artifactDir, 'request.json');
    let request;
    let verifier;
    const save = async (patch) => {
      if (store) await updateRegistry(store, (registry) => ({ ...registry, gateRuns: { ...registry.gateRuns, [runId]: { ...registry.gateRuns?.[runId], ...patch } } }));
    };
    try {
      if (signal?.aborted) throw new Error('Verification interrupted before launch; resume explicitly.');
      if (!nativeRequest) await ensureGateAgentsSettled({ herdr, store, taskId: task.id });
      if (!nativeRequest && !worker?.pane) throw new Error('No builder pane exists for an independent verifier sibling.');
      if (!nativeRequest && worker.agent) {
        const state = await herdr.waitForAgent({ agent: worker.agent, until: ['idle', 'done', 'blocked'], timeout: 30_000 });
        if (!['idle', 'done'].includes(state.state)) throw new Error('Builder has not settled; resolve its pending interaction before verification.');
      }
      const revision = await assertStableRevision(exec, taskWorktree.path, expectedRevision ?? worker?.completionReport?.changes?.commit);
      const selection = retained ? retained.modelSelection : stage === 'regression' ? await selectModel({ task, build, store, role: stage }) : await selectModel({
        task: { ...task, title: `${stage === 'review' ? 'Code review' : 'Browser test'}: ${task.title}`, outcome: `Independently ${stage} the completed issue. ${task.outcome}`, role: stage },
        build, store, role: stage, builderModel: worker?.modelSelection?.model,
      });
      const sharedRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
      const manifest = JSON.parse(await readFile(path.join(sharedRoot, 'manifest.json'), 'utf8'));
      const summary = { review: 'Reviewing code', test: 'Browser testing', regression: 'Integrated regression' }[stage];
      if (!replayReview) await onProgress?.({taskId:task.id,stage,summary,artifactDir,modelSelection:selection,repairs:worker?.repairAttempts});
      const skillName = { review: 'code-reviewer', test: 'tester', regression: 'regression' }[stage];
      const governingInstructions = build?.governingInstructions ?? 'AGENTS.md';
      const governanceOverride = build?.governingInstructions
        ? `The operator explicitly approved ${governingInstructions} as governing instructions because root AGENTS.md is absent.`
        : '';
      const evidenceInstructions = `For repairable defects supply findings [{id,finding,evidence,action}], starting at ${{review:'R',test:'T',regression:'G'}[stage]}-01. Check original Red/Green evidence or justified non-executable scope and each repair response. For integrated verification use childEvidence in request.json at each reviewed child commit, not a new Red run on the merged parent. For material optional items only, supply sanitised triage [{type,title,impact,evidence}] with type recommendation or observation. Never publish directly. For every passed or failed browser scenario retain sanitised PNG screenshots inside the assigned artifact directory, and return screenshots [{id,file}] with scenario ID and simple filename, e.g. PW-01.png. Never upload files yourself.`;
      const regressionInstructions = stage === 'regression' ? 'Report criteria as [{id,result,evidence}] for every parent AC, preservation as passed or failed, and checks in execution order. Include all applicable journeys, runtime provenance and cleanup. Attribute repairable defects to a specific implementation repairTaskId.' : '';
      const skillPath = path.resolve(sharedRoot, '..', manifest.portable.skills[skillName]);
      await readFile(skillPath, 'utf8');
      request = {
        runId, stage, revision, contractHash: contractHash(task), cwd: taskWorktree.path, baseSha: taskWorktree.baseSha,
        task, governingInstructions, commands: stage === 'test' ? [] : (task.verification ?? []).filter((item) => item.toLowerCase() !== 'none'),
        criteria: stage === 'regression' ? task.acceptanceCriteria.map(item => item.match(/^(?:\[[ xX]\]\s*)?(AC-\d+)\b/)?.[1]) : [],
        scenarios: stage === 'review' ? [] : task.browserAcceptance.scenarios,
        artifactDir, resultPath: path.join(artifactDir, 'result.json'), skillPath,
        childEvidence: task.childContracts?.flatMap(child => {
          const integrated = registry?.workers?.[child.id];
          if (integrated?.lifecycle !== 'integrated') return [];
          const report = integrated.completionReport;
          const commit = report?.changes?.commit;
          if (!commit || integrated.gates?.outcome !== 'passed' || integrated.gates.revision !== commit ||
              report.tdd?.some(row => row.revision !== commit)) throw new Error(`Missing or stale integrated evidence for ${child.id}.`);
          return [{ taskId:child.id, revision:commit, tdd:report.tdd, nonExecutableReason:report.nonExecutableReason, responses:report.responses }];
        }),
        builderReport: worker?.completionReport, repairHistory: worker?.evidence, reviewRunId,
      };
      if (stage === 'regression' && (!request.criteria.length || request.criteria.some(id => !id) || new Set(request.criteria).size !== request.criteria.length)) throw new Error('Regression requires unique numbered parent AC IDs.');
      if (retained) {
        const original = JSON.parse(await readFile(requestPath, 'utf8'));
        for (const key of ['runId', 'stage', 'revision', 'contractHash', 'cwd', 'baseSha', 'reviewRunId']) {
          if (original[key] !== request[key]) throw new Error(`Retained gate ${key} changed; reconcile before continuing.`);
        }
        if (replayReview) {
          const prior = validateGateReport(registry.gateRuns?.[runId]?.report, request);
          if (prior.outcome !== 'passed' || await readGateEvidence(prior, request) !== prior.submission?.artifactHash) {
            throw new Error('Retained review evidence is missing or changed.');
          }
          return prior;
        }
      } else {
        await save({ taskId: task.id, stage, revision, artifactDir, modelSelection: selection, lifecycle: 'launching', createdAt: new Date().toISOString() });
      }
      if (nativeRequest) {
        if (!retained) await writeFile(requestPath, JSON.stringify(request, null, 2), { flag: 'wx' });
        const report = await nativeRequest({ store, task, timeoutMs, role: stage, taskWorktree, modelSelection: selection, request,
          instructions: `Independent report-only ${skillName}. Read these exact absolute paths, including all directories. On a missing file check the path against this message before blocking.
Request: ${requestPath.replaceAll('\\','/')}
Skill: ${skillPath.replaceAll('\\','/')}
Read ${governingInstructions} at the assigned checkout root and any applicable nested guidance inside that checkout only. ${governanceOverride} Never walk above the checkout or use unbounded directory loops. Set explicit timeouts on shell commands. Verify the exact revision in ${request.cwd}. Do not change product files, tests, criteria or Git state. Write sanitised evidence even if blocked to ${path.join(artifactDir,'report.md').replaceAll('\\','/')} and use its absolute path as reportPath. Do not write result.json.
Return one JSON object only. Copy these identity fields verbatim: ${JSON.stringify({runId,stage,revision,contractHash:request.contractHash})}.
Include outcome (passed, changes-required or blocked), summary, reportPath, safety, architecture, checks [{command,result}], scenarios, provenance, cleanup, repairable and requiredHumanAction as applicable. Only pass with confirmed safety (safety="confirmed"), architecture="passed" for review and result="passed" for each successful required command exactly as written. ${evidenceInstructions} ${regressionInstructions}` });
        const validated = validateGateReport(report, request);
        const artifactHash = await readGateEvidence(validated, request);
        await assertStableRevision(exec, request.cwd, revision);
        const result = { ...validated, modelSelection: selection, submission: { artifactHash, reportHash: validated.reportHash, submittedAt: new Date().toISOString() } };
        await writeFile(request.resultPath, JSON.stringify(result, null, 2), { flag: 'wx' });
        await save({ lifecycle: 'reported', report: result, completedAt: new Date().toISOString() });
        return result;
      }
      if (signal?.aborted) throw new Error('Verification interrupted before pane creation; resume explicitly.');
      verifier = await herdr.createVerifierPane({ pane: worker.pane, cwd: taskWorktree.path, env: { CROSBY_GATE_REQUEST: requestPath } });
      request.pane = verifier.pane;
      await writeFile(requestPath, JSON.stringify(request, null, 2), { flag: 'wx' });
      await save({ ...verifier, lifecycle: 'launching' });
      const name = `cg-${stage}-${runId.slice(0, 12)}`;
      const started = await herdr.startPiAgent({ pane: verifier.pane, name, agentArgs: ['--approve', '--model', selection.model, '--thinking', selection.thinking] });
      verifier.agent = started.name;
      await save({ ...verifier, lifecycle: 'working', modelSelection: selection });
      const prompt = [
        `You are an independent Crosby ${skillName} for ${task.sourceIssue ?? task.id}. You did not implement this work.`,
        `Read the complete request at ${requestPath}, then load and follow ${skillPath}.`,
        `Repository: ${request.cwd}. Base: ${request.baseSha}. Exact revision: ${revision}.`,
        `Read the applicable repository ${governingInstructions} chain, approved decisions and testing instructions. ${governanceOverride} Do not load an unrelated shared constitution.`,
        'Remain report-only. Never modify implementation/tests/criteria, commit, merge, publish issues, or control other agents. The builder must remain idle.',
        'Inspect command side effects and environment ownership before executing. Missing authorisation or safe prerequisites is blocked, never bypass guards.',
        `Write sanitised Markdown evidence inside ${artifactDir}. Only temporary artifacts belong there.`,
        'Run repository-required checks and the declared commands where safe. Required checks may not be skipped. Treat none as no issue-specific command, not a waiver of repository gates.',
        'Finish with crosby_gate_report. Map APPROVED/PASS to passed, CHANGES REQUIRED/FAIL to changes-required, and BLOCKED to blocked.',
        'Only set repairable true for a concrete defect within approved scope/file boundaries. Ambiguous requirements, unsafe setup and scope changes need a human action, not automatic repair.',
        'Include all declared command and prescribed scenario results. For browser passes include proven runtime provenance and cleanup passed. Never claim browser acceptance from source inspection.',
        evidenceInstructions, regressionInstructions,
        'Your report ends the turn; do not continue working after reporting.',
      ].join('\n');
      await herdr.promptAgent({ agent: started.name, prompt, wait: false });
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (signal?.aborted) throw new Error('Gate interrupted; inspect retained verifier and resume explicitly.');
        let report;
        try { report = JSON.parse(await readFile(request.resultPath, 'utf8')); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        if (report) {
          const settled = await herdr.waitForAgent({ agent: started.name, until: ['idle', 'done'], timeout: 30_000 });
          if (!['idle', 'done'].includes(settled.state)) throw new Error('Verifier has not settled; report cannot complete the gate.');
          await assertStableRevision(exec, request.cwd, revision);
          const result = { ...await validateSubmittedGateReport(report, request), modelSelection: selection };
          await save({ lifecycle: 'reported', report: result, completedAt: new Date().toISOString() });
          return result;
        }
        await new Promise((resolve) => setTimeout(resolve, pollMs));
      }
      throw new Error('Verifier report timed out; inspect the retained pane and environment, then resume.');
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      if (error.stoppedGate === runId) {
        // Only a reattachment may replace a cancelled verifier. Never undo a live cancellation.
        if (retained) {
          signal?.throwIfAborted();
          return runStage({ task, taskWorktree, worker, stage, store, build, expectedRevision:request.revision, reviewRunId });
        }
        return { outcome:'blocked', summary:error.message, requiredHumanAction:'Resume Crosby to start a fresh independent verifier.', artifactDir };
      }
      // Retain panes and worktrees; never silently terminate or discard uncertain work.
      const summary = error instanceof Error ? error.message : String(error);
      await save({ lifecycle: 'blocked', summary, ...verifier });
      return { outcome: 'blocked', summary, requiredHumanAction: `${summary} Evidence: ${artifactDir}. Stop any still-active verifier before resuming.`, artifactDir };
    }
  };
}
