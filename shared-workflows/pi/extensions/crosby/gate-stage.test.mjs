import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createNativeActions, createNativeSession } from './native-actions.mjs';
import { runTaskGates } from './gate-runner.mjs';
import { createRegistryStore, readRegistry, updateRegistry } from './registry.mjs';
import { createGateStage, persistGateReport, validateSubmittedGateReport, ensureGateAgentsSettled } from './gate-stage.mjs';
const revision='a'.repeat(40);
const task={id:'task-007',title:'Example',outcome:'works',verification:['npm test'],reviewContext:'repo rules',browserAcceptance:{required:false,reason:'backend',scenarios:[]}};
function gitExec(dirty=false){return async (_cmd,args)=>({code:0,stdout:args[0]==='rev-parse'?revision:dirty?' M src/a':'',stderr:''});}
test('fresh verifier runs in builder tab sibling, reports revision-bound evidence, and preserves focus',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'crosby-gate-'));let requestPath;const calls=[];const exec=gitExec();
 const herdr={
  waitForAgent:async()=>({state:'idle'}),
  createVerifierPane:async(input)=>{calls.push(input);requestPath=input.env.CROSBY_GATE_REQUEST;return {pane:'verifier-pane',tab:'builder-tab'};},
  startPiAgent:async(input)=>{calls.push(input);return {name:'fresh-reviewer'};},
  promptAgent:async(input)=>{const req=JSON.parse(await readFile(requestPath,'utf8'));assert(!input.prompt.includes('builder conversation'));const reportPath=path.join(req.artifactDir,'review.md');await writeFile(reportPath,'Sanitised review evidence');await persistGateReport({requestPath,pane:'verifier-pane',exec,report:{outcome:'passed',summary:'approved',reportPath,safety:'confirmed',architecture:'passed',checks:[{command:'npm test',result:'passed'}]}});},
 };
 const stage=createGateStage({herdr,exec,root,selectModel:async()=>({model:'provider/model',thinking:'low'}),timeoutMs:1000,pollMs:1});
 const result=await stage({task,taskWorktree:{path:root,baseSha:'base'},worker:{pane:'builder-pane',agent:'builder'},stage:'review'});
 assert.equal(result.outcome,'passed');assert.equal(result.revision,revision);assert.equal(calls[0].pane,'builder-pane');assert.equal(calls[1].pane,'verifier-pane');
 const req=JSON.parse(await readFile(requestPath,'utf8'));assert.equal(req.pane,'verifier-pane');
 await assert.rejects(persistGateReport({requestPath,pane:'builder-pane',exec,report:{}}),/independent verifier/);
 await assert.rejects(validateSubmittedGateReport({...result,submission:undefined},req),/receipt/);
 await writeFile(result.reportPath,'Tampered evidence');
 await assert.rejects(validateSubmittedGateReport(result,req),/evidence changed/);
});
test('native verification uses the shared evidence and revision checks without a pane', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'crosby-native-gate-'));
  const stage = createGateStage({ root, exec: gitExec(), selectModel: async () => ({ model: 'provider/model', thinking: 'low' }),
    nativeRequest: async ({ role, request, instructions }) => {
      assert.equal(role, 'review');
      assert.equal(request.revision, revision);
      assert.equal(request.builderReport.summary, 'Red then green');
      assert.match(instructions, /report-only/);
      assert.match(instructions, /operator explicitly approved \.codex\/AGENTS\.md as governing instructions/);
      assert.equal(request.governingInstructions, '.codex/AGENTS.md');
      assert.ok(instructions.includes(JSON.stringify({runId:request.runId,stage:role,revision,contractHash:request.contractHash})));
      assert.ok(instructions.includes(path.join(request.artifactDir,'request.json').replaceAll('\\','/')));
      assert.match(instructions,/safety="confirmed"/);
      const reportPath = path.join(request.artifactDir, 'review.md');
      await writeFile(reportPath, 'Inspected full change');
      return { runId: request.runId, stage: role, revision, contractHash: request.contractHash,
        outcome: 'passed', summary: 'approved', reportPath, safety: 'confirmed', architecture: 'passed', checks: [{ command: 'npm test', result: 'passed' }] };
    } });
  const result = await stage({ task, taskWorktree: { path: root }, worker: { completionReport: { summary: 'Red then green' } },
    build: { governingInstructions: '.codex/AGENTS.md' }, stage: 'review' });
  assert.equal(result.outcome, 'passed', result.summary);
  assert.match(result.submission.artifactHash, /^[a-f0-9]{64}$/);
});

test('parent request carries original child Red/Green evidence at the reviewed child revision',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'parent-tdd-'));
  const store=createRegistryStore({root,repositoryIdentity:'repo',parentKey:'parent'});
  const commit='b'.repeat(40), tdd=[{revision:commit,red:'observed failure',green:'passed'}];
  await updateRegistry(store,r=>({...r,workers:{[task.id]:{lifecycle:'integrated',completionReport:{changes:{commit},tdd},gates:{revision:commit,outcome:'passed'}}}}));
  let evidence;
  const stage=createGateStage({root,exec:gitExec(),selectModel:async()=>({model:'test/model',thinking:'low'}),nativeRequest:async({request})=>{
    evidence=JSON.parse(await readFile(path.join(request.artifactDir,'request.json'),'utf8')).childEvidence;
    throw new Error('inspection only');
  }});
  await stage({task:{...task,id:'parent-fixture',childContracts:[task]},taskWorktree:{path:root},stage:'review',store});
  assert.deepEqual(evidence,[{taskId:task.id,revision:commit,tdd}]);
});

test('native regression loads the regression skill and binds parent AC evidence to the integrated revision', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'crosby-regression-'));
  const run = createGateStage({ root, exec: gitExec(), selectModel: async () => ({ model: 'provider/model', thinking: 'medium' }),
    nativeRequest: async ({ role, request }) => {
      assert.equal(role, 'regression');
      assert.equal(path.basename(path.dirname(request.skillPath)), 'regression');
      assert.deepEqual(request.criteria, ['AC-01']);
      const reportPath = path.join(request.artifactDir, 'regression.md');
      await writeFile(reportPath, 'AC-01 verified');
      return { runId: request.runId, stage: role, revision, contractHash: request.contractHash, outcome: 'passed',
        summary: 'Passed', reportPath, safety: 'confirmed', preservation: 'passed', criteria: [{ id: 'AC-01', result: 'passed', evidence: 'Observed' }],
        checks: [{ command: 'npm test', result: 'passed' }] };
    } });
  const result = await run({ stage: 'regression', task: { ...task, acceptanceCriteria: ['[ ] AC-01: Works'] }, taskWorktree: { path: root } });
  assert.equal(result.outcome, 'passed', result.summary);
});

test('resume replaces only a confirmed interrupted verifier, preserving the original gate and revision',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'native-interrupt-'));
  const store=createRegistryStore({root,repositoryIdentity:'repo',parentKey:'parent'});
  const selected={model:'test/model',thinking:'low'};
  const input={task,taskWorktree:{path:root},store,stage:'review',expectedRevision:revision};
  const run=(nativeRequest,signal)=>createGateStage({root,signal,nativeRequest,exec:gitExec(),selectModel:async()=>selected})(input);
  const stop=new AbortController();
  const first=createNativeActions({signal:stop.signal,publish:async action=>{
    await first.dispatched({requestId:action.requestId,taskId:'old',threadId:'reviewer'});
    stop.abort();
  }});
  await assert.rejects(run(first.request,stop.signal),{name:'AbortError'});
  const old=(await readRegistry(store)).nativeAction;
  const calls=[],sessions=[];
  const session=createNativeSession({onSession:entry=>sessions.push(entry),send:async op=>{
    calls.push(op.retained?'reattach':op.tool);
    if (op.retained) return session.observe({toolName:'mcp__t3-code__task_status',input:{taskId:'old'},structuredContent:{structuredContent:{taskId:'old',childThreadId:'reviewer',status:'interrupted',latestTerminalStatus:'interrupted',workState:'result_available',hasPendingChildRuns:false}}});
    const current=(await readRegistry(store)).nativeAction;
    assert.notEqual(current.gateRunId,old.gateRunId);
    throw new Error('stop after replacement reservation');
  }});
  const result=await run(session.request);
  assert.deepEqual(calls,['reattach','delegate_task'],result.summary);
  assert.deepEqual(sessions,[{assignment:task.id,role:'review',threadId:'reviewer'}]);
  const state=await readRegistry(store);
  assert.equal(state.gateRuns[old.gateRunId].lifecycle,'interrupted');
  assert.equal(state.nativeHistory[0].taskId,'old');
  assert.equal(state.nativeHistory[0].terminalStatus,'interrupted');
  assert.equal(state.gateRuns[state.nativeAction.gateRunId].revision,revision);
  assert.equal(result.outcome,'blocked');
});

test('native verifier timeout returns control but preserves the unresolved reservation',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'native-timeout-'));
  const store=createRegistryStore({root,repositoryIdentity:'repo',parentKey:'parent'});
  const session=createNativeSession({send:async op=>session.observe({toolName:'mcp__t3-code__delegate_task',input:op.input,structuredContent:{structuredContent:{taskId:'slow',childThreadId:'worker'}}})});
  const run=createGateStage({root,timeoutMs:100,nativeRequest:session.request,exec:gitExec(),selectModel:async()=>({model:'test/model',thinking:'low'})});
  const result=await run({task,taskWorktree:{path:root},store,stage:'review'});
  assert.equal(result.outcome,'blocked');
  assert.match(result.summary,/timed out/);
  assert.equal((await readRegistry(store)).nativeAction.taskId,'slow');
});

test('browser interruption reuses the verified review receipt and original browser request without redispatch', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'crosby-native-recovery-'));
  const store = createRegistryStore({ root, repositoryIdentity: 'repo', parentKey: 'parent' });
  const controller = new AbortController();
  const calls = [];
  const selected = { model: 'test/model', thinking: 'low' };
  const input = { task: { ...task, browserAcceptance: { required: true, scenarios: [{ id: 'PW-01' }] } }, taskWorktree: { path: root }, worker: {}, store };
  let original;
  const finish = async (actions, action) => {
    const req = JSON.parse(await readFile(path.join(root, 'gate-runs', action.gateRunId, 'request.json'), 'utf8'));
    const reportPath = path.join(req.artifactDir, 'report.md');
    await writeFile(reportPath, 'verified');
    await writeFile(path.join(req.artifactDir, 'case.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF7sAAAAASUVORK5CYII=', 'base64'));
    await actions.completed({ threadId: action.role, taskId: action.role, actualModel: selected.model, actualThinking: selected.thinking,
      report: { outcome: 'passed', summary: 'passed', reportPath, safety: 'confirmed', architecture: 'passed', checks: [{ command: 'npm test', result: 'passed' }],
        runId: req.runId, stage: req.stage, revision, contractHash: req.contractHash, screenshots: [{ id: 'PW-01', file: 'case.png' }], scenarios: [{ id: 'PW-01', result: 'passed' }], provenance: 'verified', cleanup: 'passed' } });
  };
  const first = createNativeActions({ signal: controller.signal, publish: async action => {
    calls.push(action.role);
    await first.dispatched({ requestId: action.requestId, threadId: action.role, taskId: action.role });
    if (action.role === 'review') return finish(first, action);
    original = action.gateRunId;
    controller.abort();
  } });
  const run = (actions, signal) => runTaskGates({ ...input, stage: createGateStage({ root, exec: gitExec(), signal,
    nativeRequest: actions.request, selectModel: async () => selected }) });
  await assert.rejects(run(first, controller.signal), { name: 'AbortError' });
  const resumed = createNativeActions({ publish: () => assert.fail('duplicate verifier'), reconnect: async action => {
    assert.equal(action.gateRunId, original);
    calls.push('reattach');
    await finish(resumed, action);
  } });
  const result = await run(resumed);
  assert.equal(result.outcome, 'passed', result.summary);
  assert.deepEqual(calls, ['review', 'test', 'reattach']);
});

test('parent retries cannot overlap a retained active verifier',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'crosby-parent-active-'));
 const store=createRegistryStore({root,repositoryIdentity:'repo',parentKey:'parent'});
 await updateRegistry(store,r=>({...r,gateRuns:{run:{taskId:'parent-github-1',lifecycle:'blocked',pane:'verifier',agent:'test'}}}));
 await assert.rejects(ensureGateAgentsSettled({store,taskId:'parent-github-1',herdr:{inspectAgent:async()=>({state:'working'})}}),/settle or stop/);
});
test('dirty revision blocks before verifier launch instead of restoring user changes',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'crosby-dirty-'));
 const stage=createGateStage({root,exec:gitExec(true),herdr:{},selectModel:async()=>{throw new Error('must not select');}});
 const result=await stage({task,taskWorktree:{path:root},worker:{pane:'builder'},stage:'review'});
 assert.equal(result.outcome,'blocked');assert.match(result.summary,/clean/);
});
