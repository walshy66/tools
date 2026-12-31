import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { readRegistry, updateRegistry } from './registry.mjs';
import { contractHash } from './quality-gates.mjs';
import { validateWorkerReport } from './worker-protocol.mjs';

// The build runner decides what happens next. The controlling session only relays native calls and results.
export function createNativeActions({ publish, reconnect, signal, stableRevision, onSession }) {
  let pending;
  async function request({ store, task, role, instructions, modelSelection, taskWorktree, request: gate, reportRevision, reportSource, timeoutMs }) {
    signal?.throwIfAborted();
    if (pending) throw new Error('Crosby already has an outstanding native action.');
    const registry = await updateRegistry(store, current => {
      const worker = current.workers[task.id];
      const cwd = taskWorktree?.path ?? worker?.taskWorktree?.path;
      const retained = current.nativeAction;
      if (retained) {
        if (!reconnect || !retained.taskId || !retained.threadId || retained.assignment !== task.id || retained.role !== role ||
            retained.cwd !== cwd || retained.contractHash !== contractHash(task) || retained.gateRunId !== gate?.runId ||
            retained.modelSelection.model !== modelSelection.model || retained.modelSelection.thinking !== modelSelection.thinking ||
            (['build', 'repair', 'continue', 'report'].includes(role) && retained.threadId !== worker?.builderThreadId)) {
          throw new Error('Reconcile the retained native action before dispatch.');
        }
        return current;
      }
      const threadId = worker?.builderThreadId;
      if (worker?.nativeRetry && ['build','repair'].includes(role)) {
        const prior = current.nativeHistory?.find(item => item.requestId === worker.nativeRetry);
        if (!threadId || !prior || prior.threadId !== threadId || prior.assignment !== task.id || prior.role !== role ||
            prior.cwd !== cwd || prior.contractHash !== contractHash(task) || prior.modelSelection.model !== modelSelection.model ||
            prior.modelSelection.thinking !== modelSelection.thinking || !prior.retryable) throw new Error('Cannot reconcile stopped builder identity.');
        if (prior.retryOf) throw new Error('Builder retry limit reached. Inspect retained work before further action.');
        current.nativeAction = {requestId:randomUUID(), cwd, contractHash:prior.contractHash, role, assignment:task.id,
          threadId, modelSelection, retryOf:prior.taskId};
        delete worker.nativeRetry;
        return current;
      }
      if (role === 'report') {
        const last = current.nativeHistory?.at(-1);
        if (!threadId || !reportRevision || !reportSource || last?.taskId !== reportSource || last.threadId !== threadId ||
            last.assignment !== task.id || last.cwd !== cwd || last.contractHash !== contractHash(task) ||
            last.actualModel !== modelSelection.model || last.actualThinking !== modelSelection.thinking ||
            !['build','continue','repair','report'].includes(last.role) || (last.reportRevision && last.reportRevision !== reportRevision)) {
          throw new Error('Cannot reconcile retained report identity.');
        }
        if ((last.reportAttempt ?? 0) >= 2) throw new Error('Two report corrections exhausted. Inspect retained builder evidence.');
      }
      if (role === 'continue') {
        const approval = worker?.humanApproval;
        if (!threadId || !approval?.approved || !approval.id || approval.contractHash !== contractHash(task) || worker.decisionSent === approval.id || worker.lifecycle !== 'review') throw new Error('Missing, stale or already sent operator decision.');
        worker.decisionSent = approval.id;
      }
      if (role === 'build' && threadId) throw new Error('Builder already exists.');
      if (role === 'repair' && (!threadId || worker.lifecycle !== 'repairing' || worker.repairAttempts <= (worker.nativeRepairs ?? 0))) throw new Error('Invalid native repair.');
      current.nativeAction = { requestId: randomUUID(), cwd, contractHash: contractHash(task), role, assignment: task.id, modelSelection,
        gateRunId: gate?.runId, reviewRunId: gate?.reviewRunId, ...(['repair','continue','report'].includes(role) ? { threadId } : {}),
        ...(role === 'report' ? {reportRevision, reportAttempt:(current.nativeHistory.at(-1).reportAttempt ?? 0)+1} : {}) };
      return current;
    });
    const { requestId } = registry.nativeAction;
    const action = { ...registry.nativeAction, title: `${task.id} — ${task.title} · ${role}`, instructions };
    if (action.retryOf) action.instructions = `Resume this assignment after a stopped turn. Inspect retained changes, commits and test evidence first. Do not discard work, repeat completed operations or invent evidence. Stop if the prior outcome is uncertain.\n${instructions}`;
    signal?.throwIfAborted();
    const { promise, resolve, reject } = Promise.withResolvers();
    const abort = () => reject(signal.reason);
    const timeout = gate && timeoutMs > 0 ? setTimeout(() => reject(new Error('Native verifier timed out; reservation retained. Confirm it has stopped before resuming.')), timeoutMs) : undefined;
    pending = { store, requestId, resolve, reject };
    signal?.addEventListener('abort', abort, { once: true });
    try {
      Promise.resolve().then(() => {
        signal?.throwIfAborted();
        return action.taskId ? reconnect(action) : publish(action);
      }).catch(reject);
      return await promise;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
      pending = null;
    }
  }

  async function dispatched({ requestId, threadId, taskId }) {
    if (!pending || pending.requestId !== requestId || ![threadId, taskId].every(id => typeof id === 'string' && id.trim())) throw new Error('Native dispatch mismatch.');
    const state = await updateRegistry(pending.store, current => {
      const action = current.nativeAction;
      const history = current.nativeHistory ?? [];
      if (action?.requestId !== requestId || action.taskId || history.some(h => h.taskId === taskId) ||
          (action.threadId ? action.threadId !== threadId : history.some(h => h.threadId === threadId))) throw new Error('Native dispatch mismatch.');
      Object.assign(action, { threadId, taskId });
      const worker = current.workers[action.assignment];
      if (action.role === 'build') worker.builderThreadId = threadId;
      if (action.role === 'repair') worker.nativeRepairs = worker.repairAttempts;
      return current;
    });
    const {assignment,role} = state.nativeAction;
    try { onSession?.({assignment,role,threadId}); } catch { /* Presentation cannot invalidate a durable dispatch. */ }
  }

  async function workerStopped(data) {
    const active = pending;
    if (!active) throw new Error('No pending verifier.');
    const state = await updateRegistry(active.store, current => {
      const action = current.nativeAction;
      if (['build','repair'].includes(action?.role)) {
        const worker = current.workers[action.assignment];
        if (action.requestId !== active.requestId || action.taskId !== data.taskId || action.threadId !== data.childThreadId ||
            data.providerInstanceId !== 'pi' || (data.executedModel && data.executedModel !== action.modelSelection.model) ||
            worker?.builderThreadId !== action.threadId) throw new Error('Stopped builder identity mismatch.');
        const network = data.status === 'failed' && /\b(?:ENOTFOUND|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ECONNREFUSED)\b/.test(data.error?.code ?? data.error?.message ?? data.error ?? '');
        if (!network && data.status !== 'interrupted') throw new Error('Builder stop requires manual reconciliation.');
        (current.nativeHistory ??= []).push({...action,terminalStatus:data.status,retryable:true});
        worker.nativeRetry = action.requestId;
        delete current.nativeAction;
        return current;
      }
      const gate = current.gateRuns?.[action?.gateRunId];
      if (action?.requestId !== active.requestId || action.taskId !== data.taskId || action.threadId !== data.childThreadId ||
          !['review','test','regression'].includes(action.role) || gate?.stage !== action.role ||
          gate.taskId !== action.assignment || !gate.revision || gate.report) throw new Error('Verifier identity mismatch.');
      gate.lifecycle = data.status;
      gate.completedAt = new Date().toISOString();
      (current.nativeHistory ??= []).push({ ...action, terminalStatus:data.status });
      delete current.nativeAction;
      return current;
    });
    const last = state.nativeHistory.at(-1);
    if (last.retryable) {
      if (last.retryOf) return active.reject(new Error('Builder retry limit reached. Inspect retained work before further action.'));
      return active.reject(Object.assign(new Error('Builder interrupted. Explicitly resume the retained assignment.'), { retryNetwork:last.terminalStatus === 'failed' }));
    }
    active.reject(Object.assign(new Error(`Native verifier ${data.status}; no evidence accepted.`), { stoppedGate:last.gateRunId }));
  }

  async function completed({ threadId, taskId, report, actualModel, actualThinking }) {
    const active = pending;
    if (!active || !taskId) throw new Error('Native completion mismatch.');
    await updateRegistry(active.store, current => {
      const action = current.nativeAction;
      if (action?.requestId !== active.requestId || action.taskId !== taskId || action.threadId !== threadId) throw new Error('Native completion mismatch.');
      if (actualModel !== action.modelSelection.model || actualThinking !== action.modelSelection.thinking) throw new Error('Native execution settings mismatch.');
      const history = { ...action, actualModel, actualThinking };
      if (['build','repair','continue','report'].includes(action.role) && report?.outcome === 'complete') {
        try {
          const completion = validateWorkerReport(report);
          // Keep the hand-off atomic with releasing the native reservation. Report-only
          // corrections still need their separate post-response HEAD check first.
          if (action.role !== 'report') {
            const worker = current.workers[action.assignment];
            worker.completionReport = completion;
            worker.completionContractHash = action.contractHash;
          }
        }
        catch (error) {
          if (error.name !== 'WorkerReportError') throw error;
          history.reportProblem = error.message;
          history.reportRevision ??= report.changes?.commit;
        }
      }
      (current.nativeHistory ??= []).push(history);
      delete current.nativeAction;
      return current;
    });
    active.resolve(report);
  }

  async function build(input, role) {
    const instructions = input.prompt.replace('submit exactly one explicit crosby_worker_report terminal report', 'return one JSON object only as your terminal report') +
      '\nComplete: {"outcome":"complete","taskOutcome":"...","summary":"...","changes":{"paths":["..."],"commit":"full HEAD"},"verification":[{"command":"...","result":"passed"}],"risks":[]}. Blocked: {"outcome":"blocked","summary":"...","requiredHumanAction":"...","recoveryNotes":["..."]}. Include the applicable tdd, nonExecutableReason and responses fields described above.';
    const format = 'verification[].result must be exactly "passed" or "skipped". Put counts and details in summary, never in result. Return one JSON object only.';
    const state = await readRegistry(input.store);
    const retained = state.nativeAction?.role === 'report' ? state.nativeAction : undefined;
    const previous = state.nativeHistory?.at(-1);
    const worker = state.workers[input.task.id];
    const evidence = worker?.evidence?.at(-1);
    const sameBuilder = previous?.assignment === input.task.id && previous.threadId === worker?.builderThreadId;
    // Older registries recorded the validation failure only on the blocked worker.
    const legacy = sameBuilder && previous.role === 'build' && evidence?.outcome === 'blocked' &&
      /^Worker report verification\[\d+\]\.result must be 'passed' or 'skipped'\. Recovery:/.test(evidence.summary);
    let problem = retained ? 'Resume the existing correction.' : sameBuilder && (previous.reportProblem || (legacy && evidence.summary));
    let revision = retained?.reportRevision ?? (problem ? previous?.reportRevision : undefined);
    for (;;) {
      let report;
      if (problem) {
        const last = (await readRegistry(input.store)).nativeHistory?.at(-1);
        const cwd = input.taskWorktree?.path ?? input.cwd ?? last?.cwd;
        if (!stableRevision || (!legacy && !/^[a-f0-9]{40}$/.test(revision ?? ''))) throw new Error('Missing verified revision for report correction.');
        const head = await stableRevision(cwd, revision);
        if (!head || (revision && head !== revision)) throw new Error('Report revision changed.');
        revision = head;
        report = await request({ ...input, role:'report', reportRevision:revision, reportSource:last?.taskId,
          instructions:`Correct the report only for ${revision}. Do not modify files, commit, or perform implementation work. Preserve all evidence, commands, outcomes and TDD history. Do not invent missing evidence. ${problem.split(' Recovery:')[0]} ${format}` });
        if (await stableRevision(cwd, revision) !== revision || (report?.changes?.commit && report.changes.commit !== revision)) throw new Error('Report revision changed.');
      } else {
        try { report = await request({ ...input, role, instructions:`${instructions}\n${format}` }); }
        catch (error) {
          if (error.retryNetwork) continue;
          throw error;
        }
      }
      try {
        return { report: validateWorkerReport(report?.outcome === 'blocked' ? { ...report, requestHerdrBlocked: true } : report) };
      } catch (error) {
        if (!stableRevision || error.name !== 'WorkerReportError' || report?.outcome !== 'complete' || !/^[a-f0-9]{40}$/.test(report.changes?.commit)) throw error;
        revision = report.changes.commit;
        problem = error.message;
      }
    }
  }
  return { request, dispatched, completed, workerStopped, fail: error => pending?.reject(error), adapters: {
    createSupervisor: ({ store }) => ({ ensureSupervisor: async () => signal?.throwIfAborted(), launchWorker: input => build({ ...input, store }, 'build') }),
    continueTask: input => build({ ...input, prompt:`${input.prompt}\nOperator response within existing scope: ${input.worker.humanApproval.decision || 'Assistance completed.'}`, modelSelection:input.worker.modelSelection }, 'continue'),
    repairTask: input => build({ ...input, modelSelection: input.worker.modelSelection }, 'repair'),
    waitForReport: async ({ worker }) => worker.report,
  } };
}

// A session sends an exact operation to the controlling turn. Only native tool results,
// never conversational text, are eligible to settle the corresponding request.
export function createNativeSession({ send, signal, stableRevision, onSession }) {
  let operation, running;
  const actions = createNativeActions({ signal, stableRevision, onSession, reconnect({ taskId, threadId, assignment, role }) {
    running = { taskId, threadId };
    try { onSession?.({assignment,role,threadId}); } catch { /* Reattachment must survive presentation errors. */ }
    operation = { tool: 'retained' };
    return send({ retained: true, taskId, threadId });
  }, publish(action) {
    const { model, thinking } = action.modelSelection;
    const message = `Work only in ${action.cwd}. Use absolute paths or git -C there.\n${action.instructions}`;
    const common = { clientRequestId: action.requestId };
    operation = action.threadId
      ? { tool: 't3_thread_send', input: { ...common, threadId: action.threadId, message } }
      : { tool: 'delegate_task', input: { ...common, title: action.title, isolation: 'shared', task: message,
          role: action.role === 'build' ? 'implementation' : action.role === 'regression' ? 'test' : action.role, target: { providerInstanceId: 'pi', model, options: { thinking } } } };
    return send(structuredClone(operation));
  } });
  // Pi exposes a model-only alias as well as T3's public tool name.
  const publicName = name => name.replace(/^mcp__t3_code__/, 'mcp__t3-code__');
  function check({ toolName, input }) {
    if (!operation) return;
    toolName = publicName(toolName);
    if (toolName === 'mcp__t3-code__t3_thread_send' && running && input.threadId === running.threadId) {
      return { block: true, reason: 'Crosby is awaiting this worker. No repair has been authorised.' };
    }
    if (toolName !== `mcp__t3-code__${operation.tool}`) return;
    if (running || !isDeepStrictEqual(input, operation.input)) return { block: true, reason: 'Use the exact pending Crosby operation once.' };
  }
  async function observe({ toolName, input, structuredContent, isError }) {
    if (!operation || signal?.aborted) return;
    toolName = publicName(toolName);
    const dispatch = !running && toolName === `mcp__t3-code__${operation.tool}` && isDeepStrictEqual(input, operation.input);
    const completion = running && toolName === 'mcp__t3-code__task_status' && input.taskId === running.taskId;
    if (!dispatch && !completion) return;
    try {
      if (isError) throw new Error('Native call failed; reconcile retained work.');
      const data = structuredContent?.structuredContent ?? JSON.parse(structuredContent?.content?.find(item => item.type === 'text')?.text);
      if (dispatch) {
        const threadId = operation.tool === 'delegate_task' ? data.childThreadId : data.threadId;
        await actions.dispatched({ requestId: input.clientRequestId, threadId, taskId: data.taskId });
        running = { threadId, taskId: data.taskId };
        return;
      }
      if (data.taskId === running.taskId && data.childThreadId === running.threadId && data.workState === 'result_available' &&
          data.hasPendingChildRuns === false && ['interrupted','cancelled','failed'].includes(data.status) && data.latestTerminalStatus === data.status) {
        operation = running = undefined;
        await actions.workerStopped(data);
        return;
      }
      if (data.taskId !== running.taskId || data.childThreadId !== running.threadId || data.status !== 'completed' ||
          data.workState !== 'result_available' || data.hasPendingChildRuns !== false) {
        throw new Error('Native result mismatch or unfinished worker.');
      }
      const report = JSON.parse(data.summary);
      const identity = running;
      running = operation = undefined;
      if (data.providerInstanceId !== 'pi') throw new Error('Unexpected execution harness.');
      await actions.completed({ ...identity, report, actualModel: data.executedModel,
        actualThinking: data.options?.find(option => option.id === 'thinking')?.value });
    } catch {
      operation = running = undefined;
      actions.fail(new Error('Native operation unresolved; reconcile the retained worker before retrying.'));
    }
  }
  return { adapters: actions.adapters, request: actions.request, check, observe };
}
