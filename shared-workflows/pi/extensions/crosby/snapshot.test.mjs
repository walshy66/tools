import test from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('preflight collapses on success, then preserves an operator expansion across updates', async () => {
  const html=await readFile(new URL('./snapshot.html',import.meta.url),'utf8');
  const element=()=>({children:[],dataset:{},append(node){this.children.push(node)},replaceChildren(){this.children=[]},
    querySelectorAll(selector){return this.children.filter(node=>selector==='details[open]' && node.open)}});
  const main=element();
  const context={document:{createElement:element,querySelector:()=>main},EventSource:class {},scrollY:0,scrollTo(){},setInterval(){}};
  vm.runInNewContext(html.split('<script>')[1].split('</script>')[0],context);
  const render=state=>{context.render({title:'Test',items:[],preflight:{state,checks:[]}});return main.children.find(node=>node.id==='checks')};
  assert.equal(render('running').open,true);
  assert.equal(render('passed').open,false);
  render('passed').open=true;
  assert.equal(render('passed').open,true);
  assert.equal(render('failed').open,true);
  assert.equal(render('passed').open,false);
});

test('dashboard renders native session anchors across live updates and completion without approval controls',async()=>{
  const html=await readFile(new URL('./snapshot.html',import.meta.url),'utf8');
  const links=[];
  const element=tag=>{const node={dataset:{},append(){},replaceChildren(){links.length=0},querySelectorAll(){return []}};if(tag==='a')links.push(node);return node};
  const context={document:{createElement:element,querySelector:element},EventSource:class {},scrollY:0,scrollTo(){},setInterval(){}};
  vm.runInNewContext(html.split('<script>')[1].split('</script>')[0],context);
  const d=dashboard(), base='t3-thread://v2/74156e08-e011-466c-afd5-3f6f1368a74c/';
  view.applySnapshot(d,{type:'controller',url:base+'root'});
  view.applySnapshot(d,{type:'preflight',tasks,workers:{},blockers:{}});
  view.applySnapshot(d,{type:'session',action:{assignment:tasks[0].id,threadId:'thread:delegated-task:example',role:'build'}});
  for(const type of ['working','blocked','resolved','done']){
    context.render(view.applySnapshot(d,{type,taskId:tasks[0].id}));
    assert.deepEqual(links.map(a=>a.href),[base+'root',base+'thread:delegated-task:example']);
  }
  const title=()=>links.find(a=>a.textContent==='#1 Model')?.href;
  const update=event=>context.render(view.applySnapshot(d,{taskId:tasks[0].id,...event}));
  const working=role=>update({type:'working',role});
  const dispatch=(role,id)=>update({type:'session',action:{assignment:tasks[0].id,role,threadId:'thread:delegated-task:'+id}});
  working('build');
  assert.equal(title(),base+'thread:delegated-task:example');
  for(const role of ['review','test','regression']){
    working(role);
    assert.equal(title(),undefined,'do not link to an earlier worker while dispatch is pending');
    dispatch(role,role);
    assert.equal(title(),base+'thread:delegated-task:'+role);
  }
  working('repair');
  assert.equal(title(),base+'thread:delegated-task:example');
  working('review');
  assert.equal(title(),undefined,'the first reviewer no longer owns the repair');
  dispatch('review','fresh');
  assert.equal(title(),base+'thread:delegated-task:fresh');
});

test('assistance preserves repo references and counts but hides absolute paths, URLs and secrets',()=>{
  const s=view.applySnapshot(dashboard(),{type:'fatal',message:'0/12: .pi/crosby.json app/src/metrics.ts C:\\Users\\private\\data /home/private https://private.test/x token=private'});
  assert.match(s.message,/0\/12: \.pi\/crosby.json app\/src\/metrics.ts/);
  assert.doesNotMatch(s.message,/private/);
});

test('progress detail changes do not restart the active assignment clock',()=>{
  const d=dashboard();
  view.applySnapshot(d,{type:'preflight',tasks,workers:{},blockers:{}});
  const event={type:'working',taskId:tasks[0].id,stage:'Building'};
  view.applySnapshot(d,event);
  d.snapshot.items[0].started=1234;
  view.applySnapshot(d,{...event,stage:'Reviewing'});
  assert.equal(d.snapshot.items[0].started,1234);
});
import assert from 'node:assert/strict';
import * as view from './snapshot.mjs';
test('local dashboard is read-only, replays current state after closing the view and shuts down with its session', async t => {
  const signal = new AbortController();
  t.after(()=>signal.abort());
  const server=await view.openSnapshot({title:'Customers'},signal.signal);
  assert.match(server.path,/^\/crosby\/[a-f0-9-]{36}\/$/);
  const url=`http://127.0.0.1:${server.port}${server.path}`;
  assert.equal((await fetch(new URL('/',url))).status,404);
  assert.equal((await fetch(url,{method:'POST'})).status,405);
  const page=await (await fetch(url)).text();
  assert.match(page,/EventSource/);
  const read=async()=>{const response=await fetch(url+'events');const reader=response.body.getReader();const {value}=await reader.read();await reader.cancel();return new TextDecoder().decode(value)};
  assert.match(await read(),/Customers/);
  server.update({title:'Reconnected'});
  assert.match(await read(),/Reconnected/);
  signal.abort();
  await assert.rejects(fetch(url));
});
const tasks = ['Model','Decision','Directory','Restore'].map((title,i)=>({id:`task-00${i+1}`, title, dependencies:i===3?['task-002']:[]}));
const dashboard = () => ({parentIssueKey:'#100',parentTitle:'Customers',tasks:[],secret:'private'});

test('snapshot keeps decisions above active work, dependency waits separate and finished work out of the list', () => {
  const d=dashboard();
  view.applySnapshot(d,{type:'preflight', tasks, workers:{'task-001':{lifecycle:'integrated'}}, blockers:{}});
  view.applySnapshot(d,{type:'blocked',taskId:'task-002',requiredHumanAction:'Who can restore?'});
  view.applySnapshot(d,{type:'working',taskId:'task-003',stage:'review',modelSelection:{model:'example/model',thinking:'medium'},repairs:1});
  const s=d.snapshot;
  assert.deepEqual(s.items.map(i=>i.state),['done','help','active','waiting']);
  assert.equal(s.items[2].model,'example/model');
  assert.equal(s.items[3].reason,'Needs #2');
  assert.equal(s.preflight.state,'passed');
  const output=view.terminalSnapshot(s).join('\n');
  assert.ok(output.indexOf('Who can restore?') < output.indexOf('Directory'));
  assert.doesNotMatch(output,/private|#1 Model/);
  view.applySnapshot(d,{type:'resolved',taskId:'task-002'});
  assert.equal(s.items[1].state,'waiting');
  assert.equal(s.items[2].state,'active');
});
