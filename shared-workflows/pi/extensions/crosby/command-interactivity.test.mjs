import test from 'node:test';
import { applySnapshot } from './snapshot.mjs';
import { startDemo } from './dashboard-demo.mjs';
import * as dashboard from './dashboard.mjs';
import { createPreflight } from './preflight.mjs';
import { createNativeSession } from './native-actions.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import path from 'node:path';
import { setImmediate as turn } from 'node:timers/promises';

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const blocked = () => ({ registry: {}, readyForReview: false, blockers: [{ summary: 'Synthetic assistance required' }], build: { buildId: 'test', parentBranch: 'test' }, completed: [] });

// Execute the real command registration, replacing only imported IO boundaries.
// No GitHub, provider, terminal, process or managed-worktree operations are run.
async function harness(runBuild, overrides = {}) {
  const commands = new Map(), events = new Map(), notices = [], entries = [];
  let gateSignal, assist;
  const pi = {
    on: (name, handler) => events.set(name, handler),
    getActiveTools: () => ['mcp__t3-code__delegate_task', 'mcp__t3-code__task_status'],
    getAllTools: () => [{ name: 'mcp__t3-code__t3_thread_send' }],
    sendMessage: (message, options) => entries.push({ ...message, options }),
    tools: [],
    registerTool: tool => { pi.tools.push(tool.name); if(tool.name==='crosby_review_complete') assist=tool.execute; },
    registerCommand: (name, options) => commands.set(name, options.handler),
    exec: async () => ({ code: 0, stdout: 'https://github.com/example/synthetic', stderr: '' }),
    appendEntry: (type, data) => entries.push({ type, data }),
  };
  const ctx = {
    model: { provider: 'synthetic', id: 'test' },
    modelRegistry: { getAvailable: () => [] },
    ui: { setStatus: () => {}, notify: (message, level) => notices.push({ message, level }) },
  };
  let source = stripTypeScriptTypes(await readFile(new URL('./index.ts', import.meta.url), 'utf8'));
  source = source.replace(/^import\s+[\s\S]*?\s+from\s+["'][^"']+["'];?\s*$/gm, '')
    .replace('export default function crosbyExtension', 'function crosbyExtension')
    .replaceAll('import.meta.url', JSON.stringify(new URL('./index.ts', import.meta.url).href));
  const [load, monitor] = vm.runInNewContext(`${source}\n[crosbyExtension, startGitHubQueueMonitor]`, {
    process: { env: {}, cwd: () => '/synthetic-checkout' }, path, AbortController, setTimeout, clearTimeout,
    homedir: () => '/synthetic-home',
    Type: new Proxy({}, { get: () => () => ({}) }),
    registerGateWorker: () => false,
    parseGitHubCommand: () => null,
    parseBuildCommandArgs: () => ({ mode: 'run', buildFolder: '/synthetic-build' }),
    requireCrosbyHerdrContext: () => ({ workspace: 'test-workspace', pane: 'test-pane' }),
    createHerdrCliInvoker: () => () => {}, createHerdrClient: () => ({}),
    buildModelCandidates: () => [],
    createGateStage: ({ signal }) => { gateSignal = signal; return () => {}; },
    createParentVerifier: () => () => {}, createParentRepairPreparation: () => () => {},
    createProgressNotifier: (notify) => (message, level = 'info') => notify(message, level),
    oneLine: (text) => String(text).replaceAll('\n', ' '),
    readBuildStatus: async () => ({ progress: {} }), formatBuildProgress: () => 'synthetic progress',
    ...dashboard, applySnapshot, startDemo, persistDashboardEvent:()=>{}, openSnapshot:async()=>({port:5050,path:'/local/',update(){}}),
    loadBuild:async()=>({buildId:'local-clock',tasks:[{id:'task-001',title:'Clock'}]}),
    createPreflight, createNativeSession, runBuild, ...overrides,
  }, { filename: 'crosby-command-under-test.js' });
  load(pi);
  const identity = async (id, thread, alias=false) => {
    const result = (tool,input,data) => events.get('tool_result')({toolName:(alias?'mcp__t3_code__':'mcp__t3-code__')+tool,input,
      details:{server:'t3-code',tool},structuredContent:{structuredContent:data},isError:false});
    await result('orchestrator_capabilities',{}, {parentThreadId:id});
    await result('t3_thread_read',{threadId:id,limit:1,maxCharsPerItem:1,runLimit:1},{thread});
  };
  return { assist:params=>assist('test',params), identity, tools:pi.tools, commands:[...commands.keys()], monitor, invoke: (args = 'run /synthetic-build') => commands.get('crosby')(args, ctx), shutdown: () => events.get('session_shutdown')(), notices, entries, signal: () => gateSignal };
}

test('only controllers register orchestration and assistance; incomplete builder identities fail closed', async () => {
  const load = env => harness(()=>assert.fail('no build'), {process:{env}});
  const controller = await load({});
  assert.deepEqual(controller.commands,['crosby']);
  assert.deepEqual(controller.tools,['crosby_review_complete']);
  const worker = await load({CROSBY_TASK_KEY:'task-001',CROSBY_REGISTRY_ROOT:'root',CROSBY_REPOSITORY_ID:'repo',CROSBY_PARENT_KEY:'parent'});
  assert.deepEqual(worker.commands,[]);
  assert.deepEqual(worker.tools,['crosby_worker_report']);
  const partial = await load({CROSBY_TASK_KEY:'task-001'});
  assert.deepEqual(partial.commands,[]);
  assert.deepEqual(partial.tools,[]);
});

const topLevel = {threadId:'root',parentThreadId:null,relationshipToParent:null};

test('native child and mismatched identity cannot activate any Crosby controller authority',async()=>{
  for(const thread of [{threadId:'child',parentThreadId:'root',relationshipToParent:'subagent'},topLevel,{threadId:'child'}]){
    let starts=0;
    const app=await harness(async()=>{starts++;return blocked()},{process:{env:{T3_PI_RUNTIME_MODE:'full-access'},cwd:()=>'/synthetic'}});
    assert.deepEqual(app.tools,[]);
    await app.invoke();
    await app.identity('child',thread);
    await turn();
    assert.equal(starts,0);
    assert.deepEqual(app.tools,[]);
    assert.ok(app.notices.some(note=>note.level==='error'));
    await app.shutdown();
  }
});

test('late native identity after shutdown cannot start a controller',async()=>{
  const app=await harness(()=>assert.fail('no work'),{process:{env:{T3_PI_RUNTIME_MODE:'full-access'}}});
  await app.invoke();await app.shutdown();await app.identity('root',topLevel);
  assert.deepEqual(app.tools,[]);
});

test('native controller receives the authoritative blocked result, not just a UI notice',async t=>{
  const app=await harness(async()=>blocked(),{process:{env:{T3_PI_RUNTIME_MODE:'full-access'},cwd:()=>'/synthetic'}});
  t.after(()=>app.shutdown());
  await app.invoke();await app.identity('root',topLevel);await turn();
  const messages=app.entries.filter(item=>item.customType==='crosby-outcome');
  assert.equal(messages.length,1,JSON.stringify(app.notices));
  assert.match(messages[0].content,/BLOCKED.*Synthetic assistance required/s);
  assert.equal(messages[0].options.triggerTurn,true);
  assert.equal(messages[0].display,false);
  assert.equal(app.notices.length,0);
});

test('dashboard routes to the verified controller and retained native sessions only',async t=>{
  const frames=[];
  const base='t3-thread://v2/74156e08-e011-466c-afd5-3f6f1368a74c/';
  const child='thread:delegated-task:command%3Amcp%3A123';
  const app=await harness(async({adapters})=>{
    await adapters.preflight({build:{tasks:[{id:'task-001',title:'Clock'}]},registry:{workers:{'task-001':{builderThreadId:child}},nativeHistory:[{assignment:'task-001',role:'test',threadId:'javascript:alert(1)'}],nativeAction:{assignment:'task-001',role:'review',threadId:'thread:delegated-task:review'}}});
    return blocked();
  },{process:{env:{T3_PI_RUNTIME_MODE:'full-access'},cwd:()=>'/synthetic'},createPreflight:()=>async()=>({blockers:{}}),
    openSnapshot:async()=>({port:5050,path:'/local/',update:s=>frames.push(structuredClone(s))})});
  t.after(()=>app.shutdown());
  await app.invoke();await app.identity('root',{...topLevel,link:`[Root](${base}root)`});await turn();
  const frame=frames.at(-1);
  assert.equal(frame.controller,base+'root');
  assert.deepEqual(frame.items[0].sessions,{Builder:base+child,Reviewer:base+'thread:delegated-task:review'});
});

test('demo panel is reusable and stops independently without touching the live build',async t=>{
  const servers=[],build=deferred();let runs=0;
  const app=await harness(async()=>{runs++;return build.promise},{process:{env:{T3_PI_RUNTIME_MODE:'full-access'},cwd:()=>'/synthetic'},
    openSnapshot:async(initial,signal)=>{servers.push({initial,signal});return {port:5500+servers.length,path:'/demo/',update(){}}}});
  t.after(async()=>{await app.shutdown();build.resolve(blocked())});
  await app.invoke();await app.identity('root',topLevel);await turn();
  await app.invoke('demo');await turn();await app.invoke('demo');await turn();
  assert.equal(servers.length,2);
  assert.match(servers[1].initial.title,/DEMO/);
  await app.invoke('demo stop');
  assert.equal(servers[1].signal.aborted,true);
  assert.equal(servers[0].signal.aborted,false);
  await app.invoke('dashboard');
  assert.match(app.entries.at(-1).content,/5501/);
  assert.equal(runs,1);
});

test('local T3 build opens one dashboard and reports completion without a GitHub queue',async t=>{
  const frames=[];
  const app=await harness(async({adapters})=>{
    const task={id:'task-001',title:'Clock'};
    await adapters.preflight({build:{tasks:[task]},registry:{workers:{}}});
    return {...blocked(),readyForReview:true,blockers:[],parent:{path:'/parent'},completed:[{task}]};
  },{process:{env:{T3_PI_RUNTIME_MODE:'full-access'},cwd:()=>'/synthetic'},createPreflight:()=>async()=>({blockers:{}}),
    openSnapshot:async()=>({port:5050,path:'/local/',update:s=>frames.push(structuredClone(s))})});
  t.after(()=>app.shutdown());
  await app.invoke();await app.identity('root',topLevel);await turn();
  assert.equal(app.entries.filter(e=>e.customType==='crosby-preview').length,1,JSON.stringify(app.notices));
  assert.match(frames[0].title,/local-clock/);
  assert.equal(frames.at(-1).items[0].state,'done');
  const outcome=app.entries.find(e=>e.customType==='crosby-outcome');
  assert.match(outcome.content,/Ready for human acceptance/);
  assert.equal(outcome.display,false);
  assert.deepEqual(app.notices,[],'no routine progress or duplicate terminal notices');
});

test('reopening the same build keeps its live endpoint and targets it before any stale preview',async t=>{
  let starts=0;
  const app=await harness(async()=>blocked(),{process:{env:{T3_PI_RUNTIME_MODE:'full-access'},cwd:()=>'/synthetic'},
    openSnapshot:async()=>({port:5300+starts++,path:'/crosby/current/',update(){}})});
  t.after(()=>app.shutdown());
  await app.invoke();await app.identity('root',topLevel);await turn();
  await app.invoke();await turn();
  assert.equal(starts,1);
  const prompt=app.entries.filter(e=>e.customType==='crosby-preview').at(-1).content;
  assert.match(prompt,/5300.*preview_navigate.*fill/s);
  assert.doesNotMatch(prompt,/preview_open/);
  assert.doesNotMatch(prompt,/or its title|fixed dimensions|freeform/);
});

test('successive builds target only the previous Crosby tab and never overwrite unrelated previews',async t=>{
  let count=0;
  const app=await harness(async()=>blocked(),{process:{env:{T3_PI_RUNTIME_MODE:'full-access'},cwd:()=>'/synthetic'},
    loadBuild:async()=>({buildId:`build-${count}`,tasks:[]}),
    openSnapshot:async()=>({port:5200+count++,path:'/crosby/dashboard/',update(){}})});
  t.after(()=>app.shutdown());
  await app.invoke();await app.identity('root',topLevel);await turn();
  await app.invoke();await turn();
  const prompts=app.entries.filter(e=>e.customType==='crosby-preview');
  assert.equal(prompts.length,2);
  assert.match(prompts[1].content,/5200.*preview_navigate.*tabId.*5201/s);
  assert.match(prompts[1].content,/visible.*leave it untouched/i);
  assert.match(prompts[1].content,/ownership.*do not open another/i);
  assert.doesNotMatch(prompts[1].content,/preview_open/);
  assert.match(prompts[1].content,/plain inline code/);
  assert.doesNotMatch(prompts[1].content,/open=true|force=true/);
  assert.match(prompts[1].content,/Never create a tab/);
  assert.match(prompts[1].content,/never close/i);
});

test('local assistance queues only the selected blocked task through the original build without GitHub',async t=>{
  const runs=[], decisions=[];
  const app=await harness(async input=>{runs.push(input);return blocked();},{
    process:{env:{T3_PI_RUNTIME_MODE:'full-access'},cwd:()=>'/synthetic'},
    readRegistry:async()=>({workers:{'task-001':{lifecycle:'review',report:{outcome:'blocked'}},'task-002':{lifecycle:'integrated'}}}),
    acknowledgeManualAction:async input=>{decisions.push(input);return {manualOnly:false};},
  });
  t.after(()=>app.shutdown());
  await app.invoke();await app.identity('root',topLevel);await turn();
  await assert.rejects(app.assist({issue:'2'}),/waiting/);
  await app.assist({issue:'#1',decision:'Use clock mode'});await turn();
  assert.equal(decisions[0].taskId,'task-001');assert.equal(decisions[0].decision,'Use clock mode');
  assert.equal(runs.length,2);assert.equal(runs[1].resume,true);
  assert.equal(runs[1].adapters.priorityTasks[0],'task-001');
});

test('GitHub T3 snapshot requests one fill-mode preview, updates without model turns and closes on shutdown', async t => {
  const build = deferred(), frames = [];
  let stopped = false;
  const app = await harness(async ({adapters}) => {
    await adapters.preflight({build:{tasks:[{id:'task-001',title:'Customers'}]},registry:{workers:{}}});
    return build.promise;
  }, {
    ...dashboard, applySnapshot, persistDashboardEvent:()=>{},
    process:{env:{T3_PI_RUNTIME_MODE:'full-access'},cwd:()=>'/synthetic-checkout'},
    createGitHubClient:()=>({loadParentQueue:async()=>({parent:{identifier:'#100',title:'Demo'},children:[]})}),
    writeGitHubBuild:async()=>'/synthetic-build',createPreflight:()=>async()=>({blockers:{}}),
    openSnapshot:async (initial,signal)=>{signal.addEventListener('abort',()=>{stopped=true});return {port:5050,path:'/sample/',update:s=>frames.push(structuredClone(s))}},
  });
  t.after(async()=>{await app.shutdown();build.resolve(blocked())});
  await app.invoke('#100');
  await app.identity('root',topLevel,true);await turn();
  const prompts=app.entries.filter(entry=>entry.customType==='crosby-preview');
  assert.equal(prompts.length,1,JSON.stringify(app.notices));
  assert.match(prompts[0].content,/preview_resize.*mode.*fill/);
  assert.doesNotMatch(prompts[0].content,/freeform|400.*530/);
  assert.equal(frames.at(-1).preflight.state,'passed');
  await app.invoke('dashboard');
  assert.equal(app.entries.filter(e=>e.customType==='crosby-preview').length,2);
  assert.equal(stopped,false);
  await app.shutdown();assert.equal(stopped,true);
});

test('T3 command selects native actions without needing a Herdr pane or blocking the conversation', async t => {
  const build = deferred();
  let execution;
  const app = await harness(async input => { execution = input; return build.promise; }, {
    process: { env: { T3_PI_RUNTIME_MODE: 'full-access' }, cwd: () => '/synthetic-checkout' },
    requireCrosbyHerdrContext: () => assert.fail('T3 must not require a pane'),
    createHerdrClient: () => assert.fail('T3 must not create a Herdr client'),
  });
  t.after(async () => { await app.shutdown(); build.resolve(blocked()); });
  await app.invoke();
  assert.equal(execution,undefined);
  await app.identity('root',topLevel);
  await turn();
  assert.deepEqual(app.tools,['crosby_review_complete']);
  assert.equal(typeof execution?.adapters.createSupervisor, 'function', JSON.stringify(app.notices));
  assert.equal(typeof execution.adapters.repairTask, 'function');
  assert.equal(execution.workspace, 't3');
  assert.equal(typeof execution.adapters.preflight, 'function');
});

test('trigger accepts the next normal input while the real Crosby command awaits its build', async (t) => {
  const build = deferred();
  let started = 0, returned = false;
  const app = await harness(async () => { started++; return build.promise; });
  const command = Promise.resolve(app.invoke()).then(() => { returned = true; });
  t.after(async () => { build.resolve(blocked()); await command; });
  await turn();
  assert.equal(started, 1, JSON.stringify(app.notices));
  assert.equal(returned, true, 'Crosby must release Pi submission before the build settles');
  const conversation = [];
  await command;
  conversation.push('ordinary user input processed');
  assert.equal(conversation.length, 1);
  assert.equal(app.entries.some(entry => entry.type === 'crosby-build-settled'), false);
});

test('a second Crosby invocation cannot launch a duplicate while supervision is pending', async (t) => {
  const build = deferred();
  let starts = 0;
  const app = await harness(async () => { starts++; return build.promise; });
  t.after(async () => { build.resolve(blocked()); await turn(); });
  await app.invoke();
  await turn();
  await app.invoke();
  await turn();
  assert.equal(starts, 1);
  assert(app.notices.some(entry => /already running/i.test(entry.message)));
});

test('back-to-back commands cannot both enter setup before the first build starts', async (t) => {
  const build = deferred();
  let starts = 0;
  const app = await harness(async () => { starts++; return build.promise; });
  t.after(async () => { build.resolve(blocked()); await turn(); });
  await Promise.all([app.invoke(), app.invoke()]);
  await turn();
  assert.equal(starts, 1);
  assert(app.notices.some(entry => /already running/i.test(entry.message)));
});

test('a late worker failure after shutdown cannot notify or settle the closed session', async () => {
  const build = deferred();
  const app = await harness(() => build.promise);
  await app.invoke();
  await turn();
  assert.equal(app.signal().aborted, false);
  await app.shutdown();
  const before = [app.notices.length, app.entries.length];
  build.reject(new Error('Late worker failure'));
  await turn();
  assert.deepEqual([app.notices.length, app.entries.length], before);
});

test('background failure stays visible and releases the invocation guard for explicit retry', async () => {
  let starts = 0;
  const app = await harness(async () => { starts++; throw new Error('Synthetic supervisor failure'); });
  await app.invoke();
  await turn();
  assert(app.notices.some(entry => /Synthetic supervisor failure/.test(entry.message)));
  assert.equal(app.entries.some(entry => entry.type === 'crosby-build-settled'), false);
  await app.invoke();
  await turn();
  assert.equal(starts, 2);
});

test('shutdown aborts supervision and suppresses late completion and further launches', async () => {
  const build = deferred();
  let starts = 0;
  const app = await harness(async () => { starts++; return build.promise; });
  await app.invoke();
  await turn();
  await app.shutdown();
  assert.equal(app.signal().aborted, true);
  const noticeCount = app.notices.length, entryCount = app.entries.length;
  build.resolve(blocked());
  await turn();
  assert.equal(app.notices.length, noticeCount, 'No stale-session notification after shutdown');
  assert.equal(app.entries.length, entryCount, 'No late completion claimed after shutdown');
  await app.invoke();
  await turn();
  assert.equal(starts, 1);
});

test('shutdown during command setup prevents a late worker launch', async () => {
  let starts = 0;
  const app = await harness(async () => { starts++; return blocked(); });
  // The command is returned to Pi before its first IO resumes.
  await app.invoke();
  await app.shutdown();
  await turn();
  assert.equal(starts, 0);
  assert.equal(app.entries.some(entry => entry.type === 'crosby-build-settled'), false);
});

test('stopping an idle queue monitor drains in-flight IO without resuming a stale build', async () => {
  const fetch = deferred();
  let scheduled, refreshed = 0, writes = 0, starts = 0, stopped = false;
  const app = await harness(async () => blocked(), {
    setTimeout: (callback) => { scheduled = callback; return 1; }, clearTimeout: () => {},
    writeGitHubBuild: async () => { writes++; return '/synthetic-build'; },
  });
  const queue = { parent: { identifier: '#100', body: 'old', state: { name: 'Building' } }, children: [] };
  const stop = app.monitor({ client: { loadParentQueue: () => fetch.promise }, queue,
    dashboardController: { queueRefreshed: () => { refreshed++; } },
    runBuild: async () => { starts++; return blocked(); } });
  const polling = scheduled();
  const stopping = Promise.resolve(stop()).then(() => { stopped = true; });
  await turn();
  assert.equal(stopped, false, 'A new command must not race the old monitor IO');
  fetch.resolve({ ...queue, parent: { ...queue.parent, body: 'new' } });
  await polling;
  await stopping;
  assert.equal(refreshed, 0);
  assert.equal(writes, 0);
  assert.equal(starts, 0);
});
