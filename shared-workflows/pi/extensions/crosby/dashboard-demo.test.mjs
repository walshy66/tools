import test from 'node:test';
import assert from 'node:assert/strict';
import * as demo from './dashboard-demo.mjs';

test('synthetic cycle shows a blocked dependency, rejection and repair before independent gates and acceptance',()=>{
  const frames=Array.from(demo.demoCycle(),frame=>structuredClone(frame));
  assert.ok(frames.every(s=>s.title.includes('DEMO')&&!s.controller));
  const start=frames[0];
  assert.equal(start.preflight.state,'passed');
  assert.ok(start.done>0 && start.done<start.items.length);
  assert.match(start.items.find(i=>i.state==='help').action,/unexpected.*outage/i);
  assert.ok(start.items.every(i=>!i.title.startsWith('Choose')));
  assert.ok(start.items.some(i=>i.state==='waiting'&&i.reason.startsWith('Needs')));
  const active=frames.flatMap(s=>s.items.filter(i=>i.state==='active'));
  assert.ok(active[0].started>0);
  assert.match(active.map(i=>i.stage).join(' '),/Building.*Code review.*Browser test.*Rejected.*Repairing.*Code review.*Browser test.*Integrated regression/);
  assert.equal(active.find(i=>i.stage==='Repairing').repairs,1);
  for(const s of frames)for(const i of s.items.filter(i=>i.state==='active'))assert.equal(i.reason,'Ready');
  assert.equal(frames.at(-1).done,start.items.length);
  assert.equal(frames.at(-1).message,'Ready for human acceptance');
  assert.equal(demo.demoCycle().next().value.done,start.done);
});
