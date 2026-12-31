import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { acknowledgeManualAction } from './manual-recovery.mjs';
import { createRegistryStore, readRegistry, updateRegistry } from './registry.mjs';
import * as native from './native-actions.mjs';

test('confirmed network failure retries once on the same builder, then stops without spending a repair', async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'crosby-network-'));
  t.after(()=>rm(root,{force:true,recursive:true}));
  const store=createRegistryStore({root,repositoryIdentity:'demo',parentKey:'demo'});
  const task={id:'task-001',title:'Clock'},taskWorktree={path:root};
  await updateRegistry(store,r=>({...r,workers:{[task.id]:{taskWorktree,repairAttempts:1}}}));
  const calls=[];
  const event=(tool,input,data)=>session.observe({toolName:`mcp__t3-code__${tool}`,input,structuredContent:{structuredContent:data}});
  const session=native.createNativeSession({send:async op=>{
    calls.push(op);
    const taskId='run-'+calls.length;
    await event(op.tool,op.input,{taskId,childThreadId:'original',threadId:'original'});
    await event('task_status',{taskId},{taskId,childThreadId:'original',providerInstanceId:'pi',workState:'result_available',hasPendingChildRuns:false,status:'failed',latestTerminalStatus:'failed',error:'getaddrinfo ENOTFOUND api.openai.com'});
  }});
  const launch=()=>session.adapters.createSupervisor({store}).launchWorker({task,taskWorktree,prompt:'Build',modelSelection:{model:'openai/example',thinking:'medium'}});
  await assert.rejects(launch(),/retry limit/i);
  assert.deepEqual(calls.map(op=>op.tool),['delegate_task','t3_thread_send']);
  assert.equal(calls[1].input.threadId,'original');
  assert.match(calls[1].input.message,/inspect retained/i);
  const state=await readRegistry(store);
  assert.equal(state.nativeAction,undefined);
  assert.equal(state.nativeHistory.length,2);
  assert.equal(state.workers[task.id].repairAttempts,1);
  await assert.rejects(launch(),/retry limit/i);
  assert.equal(calls.length,2);
});

test('interrupted repair waits for resume, rejects drift, and continues the original builder after restart',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'crosby-interrupt-'));
  t.after(()=>rm(root,{force:true,recursive:true}));
  const store=createRegistryStore({root,repositoryIdentity:'demo',parentKey:'demo'});
  const task={id:'task-001',title:'Clock',outcome:'Fix timer'},taskWorktree={path:root};
  const worker={taskWorktree,builderThreadId:'original',modelSelection:{model:'openai/example',thinking:'medium'},lifecycle:'repairing',repairAttempts:1};
  await updateRegistry(store,r=>({...r,workers:{[task.id]:worker}}));
  const input={task,taskWorktree,store,worker,prompt:'Repair G-01'};
  const calls=[];
  const start=()=>{
    const session=native.createNativeSession({send:async op=>{
      calls.push(op);
      const taskId='run-'+calls.length;
      const observe=(tool,input,data)=>session.observe({toolName:'mcp__t3-code__'+tool,input,structuredContent:{structuredContent:data}});
      await observe(op.tool,op.input,{threadId:'original',taskId});
      const status=calls.length===1?'interrupted':'completed';
      await observe('task_status',{taskId},{taskId,childThreadId:'original',status,latestTerminalStatus:status,workState:'result_available',hasPendingChildRuns:false,
        providerInstanceId:'pi',executedModel:'openai/example',options:[{id:'thinking',value:'medium'}],summary:JSON.stringify({outcome:'complete',taskOutcome:'fixed',summary:'fixed',changes:{paths:['timer.mjs'],commit:'b'.repeat(40)},verification:[{command:'node --test',result:'passed'}],risks:[]})});
    }});
    return session.adapters;
  };
  await assert.rejects(start().repairTask(input),/explicitly resume/i);
  assert.equal(calls.length,1);
  await assert.rejects(start().repairTask({...input,task:{...task,outcome:'changed'}}),/identity/);
  const result=await start().repairTask(input);
  assert.equal(result.report.outcome,'complete');
  assert.deepEqual(calls.map(op=>op.input.threadId),['original','original']);
  assert.match(calls[1].input.message,/G-01/);
  const state=await readRegistry(store);
  assert.equal(state.workers[task.id].repairAttempts,1);
  assert.equal(state.nativeHistory[1].retryOf,'run-1');
});

test('uncertain, mismatched and cancelled provider results never authorise a retry',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'crosby-uncertain-'));
  t.after(()=>rm(root,{force:true,recursive:true}));
  for(const [key,change] of Object.entries({pending:{hasPendingChildRuns:true},stale:{childThreadId:'other'},
    cancelled:{status:'cancelled',latestTerminalStatus:'cancelled'},unknown:{error:'test failed'},
    conflicting:{latestTerminalStatus:'completed'},wrongProvider:{providerInstanceId:'other'},missingProvider:{providerInstanceId:undefined},wrongModel:{executedModel:'other'}})){
    const store=createRegistryStore({root,repositoryIdentity:'demo',parentKey:key});
    const task={id:'task-001',title:'Clock'},taskWorktree={path:root};
    await updateRegistry(store,r=>({...r,workers:{[task.id]:{taskWorktree}}}));
    let sends=0;
    const session=native.createNativeSession({send:async op=>{
      if(++sends>1)throw new Error('duplicate dispatch');
      await session.observe({toolName:'mcp__t3-code__delegate_task',input:op.input,structuredContent:{structuredContent:{taskId:'one',childThreadId:'original'}}});
      const result={taskId:'one',childThreadId:'original',providerInstanceId:'pi',workState:'result_available',hasPendingChildRuns:false,status:'failed',latestTerminalStatus:'failed',error:'ECONNRESET',...change};
      await session.observe({toolName:'mcp__t3-code__task_status',input:{taskId:'one'},structuredContent:{structuredContent:result}});
    }});
    await assert.rejects(session.adapters.createSupervisor({store}).launchWorker({task,taskWorktree,prompt:'Build',modelSelection:{model:'openai/example',thinking:'medium'}}));
    assert.equal(sends,1,key);
    assert.equal((await readRegistry(store)).nativeAction.taskId,'one',key);
  }
});

test('malformed verification is corrected by the original builder without implementation repairs', async t => {
  const root = await mkdtemp(path.join(tmpdir(),'report-'));
  t.after(()=>rm(root,{force:true,recursive:true}));
  const store = createRegistryStore({root,repositoryIdentity:'repo',parentKey:'parent'});
  const task = {id:'task-001',title:'Clock'}, modelSelection = {model:'test/example',thinking:'medium'};
  const taskWorktree = {path:root}, revision = 'a'.repeat(40);
  await updateRegistry(store,r=>({...r,workers:{[task.id]:{taskWorktree,repairAttempts:1}}}));
  const roles = [];
  const actions = native.createNativeActions({stableRevision:async()=>revision,publish:async action=>{
    roles.push(action.role);
    if (roles.length > 1) {
      assert.equal(action.threadId,'original');
      assert.match(action.instructions,/report only/i);
      assert.match(action.instructions,/verification\[0\].result/);
      assert.match(action.instructions,new RegExp(revision));
    }
    const ids = {threadId:'original',taskId:`turn-${roles.length}`};
    await actions.dispatched({...ids,requestId:action.requestId});
    await actions.completed({...ids,actualModel:modelSelection.model,actualThinking:'medium',report:{outcome:'complete',summary:'Clock',taskOutcome:'Done',changes:{paths:['duration.mjs'],commit:revision},verification:[{command:'node --test',result:roles.length===1?'passed: 5 tests':'passed'}],risks:[]}});
  }});
  const supervisor=actions.adapters.createSupervisor({store});
  const {report}=await supervisor.launchWorker({task,taskWorktree,modelSelection,prompt:'Build'});
  assert.equal(report.verification[0].result,'passed');
  assert.deepEqual(roles,['build','report']);
  const registry=await readRegistry(store);
  assert.equal(registry.workers[task.id].repairAttempts,1);
  assert.equal(registry.nativeHistory[1].reportRevision,revision);
});

test('retained verification rejection allows only two same-revision corrections across sessions', async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'report-limit-'));
  t.after(()=>rm(root,{force:true,recursive:true}));
  const store=createRegistryStore({root,repositoryIdentity:'repo',parentKey:'parent'});
  const task={id:'task-001'}, modelSelection={model:'test/example',thinking:'low'}, revision='b'.repeat(40);
  const {contractHash}=await import('./quality-gates.mjs');
  const summary="Worker report verification[0].result must be 'passed' or 'skipped'. Recovery: submit an explicit complete or blocked Crosby worker report with the required task evidence, then retry the supervisor action.";
  await updateRegistry(store,r=>({...r,workers:{[task.id]:{builderThreadId:'original',taskWorktree:{path:root},evidence:[{outcome:'blocked',summary}]}},nativeHistory:[{role:'build',assignment:task.id,threadId:'original',taskId:'first',actualModel:modelSelection.model,actualThinking:'low',contractHash:contractHash(task),cwd:root}]}));
  let count=0;
  for(let i=0;i<2;i++) {
    const actions=native.createNativeActions({stableRevision:async()=>revision,publish:async action=>{
      assert.equal(action.role,'report');assert.ok(++count<=2);
      const ids={threadId:'original',taskId:`retry-${count}`};
      await actions.dispatched({...ids,requestId:action.requestId});
      await actions.completed({...ids,actualModel:modelSelection.model,actualThinking:'low',report:{outcome:'complete',changes:{commit:revision}}});
    }});
    await assert.rejects(actions.adapters.createSupervisor({store}).launchWorker({task,modelSelection,cwd:root,prompt:'Build'}),/corrections exhausted/);
  }
  assert.equal(count,2);
});

test('a decision resumes the original builder once without spending a repair',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'decision-'));
  t.after(()=>rm(root,{force:true,recursive:true}));
  const store=createRegistryStore({root,repositoryIdentity:'repo',parentKey:'parent'});
  const task={id:'task-101',executionMode:'AFK'};
  const modelSelection={model:'test/example',thinking:'medium'};
  await updateRegistry(store,current=>({...current,tasks:{[task.id]:task},workers:{[task.id]:{builderThreadId:'original',modelSelection,taskWorktree:{path:root},lifecycle:'review',report:{outcome:'blocked'},repairAttempts:1}}}));
  await acknowledgeManualAction({store,taskId:task.id,decision:'Admins only'});
  const worker=(await readRegistry(store)).workers[task.id];
  assert.equal(worker.humanApproval.decision,'Admins only');
  const actions=native.createNativeActions({publish:async action=>{
    assert.equal(action.threadId,'original');assert.match(action.instructions,/Admins only/);
    await actions.dispatched({requestId:action.requestId,threadId:'original',taskId:'continued'});
    await actions.completed({threadId:'original',taskId:'continued',actualModel:modelSelection.model,actualThinking:'medium',report:{outcome:'blocked',summary:'More context',requiredHumanAction:'Clarify',recoveryNotes:['Await clarification']}});
  }});
  const input={worker,task,store,prompt:'Continue',taskWorktree:worker.taskWorktree};
  await actions.adapters.continueTask(input);
  await assert.rejects(actions.adapters.continueTask(input),/decision/);
  assert.equal((await readRegistry(store)).workers[task.id].repairAttempts,1);
});

test('Pi model aliases enforce the same dispatch and retained worker checks as public T3 tools', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'native-alias-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  const store = createRegistryStore({ root, repositoryIdentity: 'repo', parentKey: 'parent' });
  const next = Promise.withResolvers();
  const session = native.createNativeSession({ send: next.resolve });
  const result = session.request({ store, task: { id: 'task-101' }, role: 'test', taskWorktree: { path: root },
    modelSelection: { model: 'openai/example', thinking: 'low' }, instructions: 'Inspect only' });
  const { input } = await next.promise;
  const toolName = 'mcp__t3_code__delegate_task';
  assert.equal(session.check({ toolName, input: { ...input, task: 'changed' } })?.block, true);
  assert.equal(session.check({ toolName, input }), undefined);
  await session.observe({ toolName, input, structuredContent: { structuredContent: { taskId: 'one', childThreadId: 'child' } } });
  assert.equal(session.check({ toolName: 'mcp__t3_code__t3_thread_send', input: {threadId:'child'} })?.block, true);
  const data = { taskId:'one', childThreadId:'child', providerInstanceId:'pi', executedModel:'openai/example', options:[{id:'thinking',value:'low'}], status:'completed', workState:'result_available', hasPendingChildRuns:false, summary:'{"probe":"3A"}' };
  await session.observe({ toolName:'mcp__t3_code__task_status', input:{taskId:'one'}, structuredContent:{content:[{type:'text',text:JSON.stringify(data)}]} });
  assert.deepEqual(await result, {probe:'3A'});
});

test('controller relays a native dispatch and only consumes the matching completed task result', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'native-session-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  const store = createRegistryStore({ root, repositoryIdentity: 'repo', parentKey: 'parent' });
  const next = Promise.withResolvers();
  const sessions=[];
  const session = native.createNativeSession({ send: next.resolve, onSession:entry=>sessions.push(entry) });
  const result = session.request({ store, task: { id: 'task-101', title: 'Example' }, role: 'review',
    taskWorktree: { path: root }, modelSelection: { model: 'openai/example', thinking: 'medium' }, instructions: 'Inspect only' });
  const action = await next.promise;
  assert.equal(action.tool, 'delegate_task');
  assert.equal(action.input.isolation, 'shared');
  assert.equal(action.input.target.options.thinking, 'medium');
  const event = (name, input, data) => ({ toolName: `mcp__t3-code__${name}`, input, structuredContent: { structuredContent: data } });
  assert.equal(session.check({ toolName: 'mcp__t3-code__delegate_task', input: { ...action.input, task: 'different' } }).block, true);
  await session.observe(event(action.tool, action.input, { taskId: 'native-1', childThreadId: 'thread-1' }));
  assert.deepEqual(sessions,[{assignment:'task-101',role:'review',threadId:'thread-1'}]);
  const done = { providerInstanceId: 'pi', executedModel: 'openai/example', options: [{ id: 'thinking', value: 'medium' }], status: 'completed', workState: 'result_available', hasPendingChildRuns: false, taskId: 'native-1', childThreadId: 'thread-1', summary: '{"outcome":"passed"}' };
  await session.observe(event('task_status', { taskId: 'other' }, done));
  assert.ok((await readRegistry(store)).nativeAction);
  assert.equal(session.check({ toolName: 'mcp__t3-code__t3_thread_send', input: { threadId: 'thread-1', message: 'unexpected' } })?.block, true);
  await session.observe(event('task_status', { taskId: 'native-1' }, done));
  assert.deepEqual(await result, { outcome: 'passed' });
  const [record] = (await readRegistry(store)).nativeHistory;
  assert.equal(record.actualModel, 'openai/example');
  assert.equal(record.actualThinking, 'medium');
});
