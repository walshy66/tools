import { applySnapshot, openSnapshot } from './snapshot.mjs';

export async function startDemo(signal, open = openSnapshot) {
  let cycle = demoCycle();
  const server = await open(cycle.next().value,signal);
  signal.throwIfAborted();
  const timer = setInterval(()=>{
    const next = cycle.next();
    if (next.done) cycle = demoCycle();
    server.update(next.done ? cycle.next().value : next.value);
  }, 6000);
  signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
  return server;
}

const id = number => `task-${number}`;
const tasks = [
  ['Store event times in UTC'],
  ['Load the weekly calendar', 101],
  ['Schedule reminders ten minutes before events'],
  ['Create an event on a small screen', 102],
  ['Send reminders for upcoming events', 103, 104],
  ['Verify the complete scheduling journey', 105],
].map(([title,...needs],index)=>({id:id(101+index),title,dependencies:needs.map(id)}));

export function* demoCycle() {
  const dashboard = {parentIssueKey:'DEMO · Synthetic data ·',parentTitle:'Team calendar'};
  const emit = event => applySnapshot(dashboard,event);
  const work = (number,stage,repairs=0) => emit({type:'working',taskId:id(number),stage,repairs,
    modelSelection:{model:'Simulated worker',thinking:'medium'}});
  const done = number => emit({type:'done',taskId:id(number)});
  emit({type:'preflight',tasks,workers:{[id(101)]:{lifecycle:'integrated'},[id(102)]:{lifecycle:'integrated'}},blockers:{}});
  emit({type:'blocked',taskId:id(103),requiredHumanAction:'Unexpected test service outage · retries exhausted. Restore the sandbox to resume. (Simulation)'});
  yield work(104,'Building');
  yield work(104,'Code review · independent reviewer');
  yield work(104,'Browser test · mobile layout');
  yield work(104,'Rejected · Save button is off-screen at 390 px');
  yield work(104,'Repairing',1);
  yield work(104,'Code review · fresh reviewer',1);
  yield work(104,'Browser test · verify the fix at 390 px',1);
  yield done(104);
  emit({type:'resolved',taskId:id(103)});
  yield work(103,'Retrying · test service restored');
  yield work(103,'Code review · independent reviewer');
  done(103);
  yield work(105,'Building');
  yield work(105,'Code review · independent reviewer');
  done(105);
  yield work(106,'Integrated regression · create event and check reminder');
  yield emit({type:'finish',completed:tasks.map(task=>task.id),blockers:[],ready:true});
}
