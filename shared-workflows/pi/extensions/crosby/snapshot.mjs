import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';

export async function openSnapshot(initial, signal) {
  const page = await readFile(new URL('./snapshot.html', import.meta.url));
  signal.throwIfAborted();
  const path = `/crosby/${randomUUID()}/`;
  const streams = new Set();
  let latest = initial;
  const send = response => {
    if (response.writableLength > 256_000) return response.destroy();
    response.write(`data: ${JSON.stringify(latest)}\n\n`);
  };
  const server = createServer((request, response) => {
    if (request.method !== 'GET') return response.writeHead(405).end();
    if (![path,path+'events'].includes(request.url) || !/^(localhost|127\.0\.0\.1):\d+$/.test(request.headers.host ?? '')) return response.writeHead(404).end();
    response.setHeader('Cache-Control','no-store');
    response.setHeader('Referrer-Policy','no-referrer');
    response.setHeader('Content-Security-Policy',"default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'");
    if (request.url === path) return response.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page);
    response.writeHead(200,{'Content-Type':'text/event-stream','X-Accel-Buffering':'no'});
    response.on('error',()=>streams.delete(response));
    streams.add(response);
    response.on('close',()=>streams.delete(response));
    send(response);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  server.unref();
  const port = server.address().port;
  const close = () => {
    signal.removeEventListener('abort',close);
    server.close();
    server.closeAllConnections();
  };
  signal.addEventListener('abort',close,{once:true});
  if (signal.aborted) { close(); signal.throwIfAborted(); }
  return {port,path,close,update(state){ latest=state; streams.forEach(send); }};
}

const issue = id => String(id).replace(/^task-0*/, '#');
const clean = text => String(text ?? '').replace(/[\x00-\x1f\x7f]/g,' ')
  .replace(/(?:token|password|secret|authorization)\s*[:=].*/ig,'[withheld]')
  .replace(/(?:[a-z][\w+.-]*:\/\/|[a-z]:[\\/]|(?<![\w.-])[\\/])\S+/ig,'[reference]').slice(0,240);
const sessionLabels = new Map([['build','Builder'],['review','Reviewer'],['test','Tester'],['regression','Regression']]);
const finished = worker => ['integrated','external-completed','human-completed'].includes(worker?.lifecycle);

export function applySnapshot(dashboard, event) {
  const s = dashboard.snapshot ??= { title: clean(`${dashboard.parentIssueKey} ${dashboard.parentTitle}`), preflight: {state:'running', checks:[]}, items:[] };
  if (event.type === 'controller') s.controller = event.url;
  const session = action => {
    if (!s.controller || !/^thread:delegated-task:(?:[\w:-]|%3A)+$/i.test(action?.threadId)) return;
    const label = sessionLabels.get(action.role);
    const target = s.items.find(item => item.id === action.assignment) ?? (action.assignment?.startsWith('parent-') ? s : null);
    if (!label || !target) return;
    const url = s.controller.replace(/[^/]+$/,action.threadId);
    (target.sessions ??= {})[label] = url;
    if (event.type === 'session' && target.state === 'active' && target.role === action.role) target.activeUrl = url;
  };
  if (event.type === 'session') session(event.action);
  if (event.type === 'preflight') {
    const checks = Object.entries(event.blockers).map(([id,reason]) => `${issue(id)}: ${clean(reason)}`);
    s.preflight = {state: checks.length ? 'failed' : 'passed', checks: checks.length ? checks : ['Repository and committed guidance', 'GitHub access and labels', 'Assignment prerequisites and workflow skills']};
    s.message = '';
    s.items = event.tasks.map(task => {
      const worker = event.workers[task.id];
      const help = event.blockers[task.id] || (!worker?.humanApproval && !worker?.report?.dependencyBlocked && worker?.report?.requiredHumanAction);
      return {id:task.id, key:issue(task.id), title:clean(task.title), dependencies:task.dependencies ?? [], state:finished(worker)?'done':help?'help':'waiting', action:clean(help)};
    });
    delete s.sessions;
    for (const item of s.items) session({assignment:item.id,role:'build',threadId:event.workers[item.id]?.builderThreadId});
    for (const action of event.sessions ?? []) session(action);
  }
  const row = s.items.find(item => item.id === event.taskId);
  if (event.type === 'working' && row) {
    for (const other of s.items) if (other.state === 'active' && other !== row) other.state = 'waiting';
    if (row.state !== 'active') row.started = Date.now();
    row.role = event.role === 'repair' ? 'build' : event.role;
    row.activeUrl = row.role === 'build' ? row.sessions?.Builder : undefined;
    Object.assign(row,{state:'active',stage:event.stage,model:event.modelSelection?.model,thinking:event.modelSelection?.thinking,repairs:event.repairs ?? row.repairs ?? 0});
  }
  if (event.type === 'blocked' && row) {
    row.state = event.dependencyBlocked ? 'waiting' : 'help';
    row.action = clean(event.requiredHumanAction || event.summary);
    if (event.dependencyBlocked) row.action = '';
  }
  if (event.type === 'resolved' && row) row.state = 'waiting';
  if (event.type === 'done' && row) row.state = 'done';
  if (event.type === 'finish') {
    for (const item of s.items) {
      const blocker = event.blockers.find(b => b.taskId === item.id);
      if (blocker) applySnapshot(dashboard,{...blocker,type:'blocked'});
      else if (event.completed.includes(item.id)) item.state = 'done';
      else if (item.state === 'active') item.state = 'waiting';
    }
    s.message = event.ready ? 'Ready for human acceptance' : clean(event.blockers.find(b => !b.taskId)?.summary);
  }
  if (event.type === 'fatal') {
    s.message = clean(event.message);
    if (s.preflight.state === 'running') s.preflight = {state:'failed',checks:[s.message]};
    for (const item of s.items) if (item.state === 'active') item.state='waiting';
  }
  const done = new Set(s.items.filter(item => item.state === 'done').map(item => item.id));
  for (const item of s.items) {
    const missing = item.dependencies.filter(id => !done.has(id));
    item.reason = missing.length ? `Needs ${missing.map(issue).join(', ')}` : 'Ready';
  }
  s.done = done.size;
  return s;
}

export function terminalSnapshot(s) {
  const bar = s.items.map(item => ({done:'✓',active:'●',help:'!',waiting:'·'})[item.state]).join('');
  const lines = [`Crosby ${s.title}`, `${bar} ${s.done}/${s.items.length} complete`];
  if (s.preflight.state !== 'passed') lines.push(`Preflight: ${s.preflight.state}`, ...s.preflight.checks);
  if (s.message) lines.push(s.message);
  for (const state of ['help','active','waiting']) for (const item of s.items.filter(i => i.state === state)) {
    const detail = state === 'help' ? `Assistance: ${item.action} — reply in Crosby` : state === 'active' ? `${item.stage} · ${item.model ?? ''} ${item.thinking ?? ''} · repairs ${item.repairs}/3` : item.reason;
    lines.push(`${item.key} ${item.title} — ${detail}`);
  }
  if (s.preflight.state === 'passed') lines.push('✓ Preflight passed');
  return lines;
}
