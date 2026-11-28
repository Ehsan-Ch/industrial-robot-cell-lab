import test from 'node:test';
import assert from 'node:assert/strict';
import {BINS, HOME, RECIPES, partsFor, solve, forward, plan, stateAt} from './cell.mjs';

test('inverse kinematics reaches every target and rejects out-of-range inputs',()=>{
  for(const target of [HOME,...BINS,...Object.keys(RECIPES).flatMap(partsFor)]) {
    const tip=forward(solve(target))[1];
    assert.ok(Math.hypot(tip.x-target.x,tip.y-target.y)<1e-10);
  }
  assert.throws(()=>solve({x:2,y:0}),RangeError);
  assert.throws(()=>solve({x:0,y:0}),RangeError);
});

test('each recipe and policy sorts every part once with contiguous actions',()=>{
  for(const recipe of Object.keys(RECIPES))for(const policy of ['fifo','nearest']){
    const parts=partsFor(recipe),schedule=plan(parts,policy);
    assert.deepEqual(schedule.jobs.map(j=>j.id).sort((a,b)=>a-b),parts.map(p=>p.id));
    assert.ok(schedule.jobs.every(j=>j.bin===parts[j.id-1].bin&&j.start<j.pickup&&j.pickup<j.drop&&j.drop<j.end));
    let end=0;
    for(const action of schedule.actions){
      assert.equal(action.start,end);
      assert.ok(action.end>action.start);
      end=action.end;
    }
    assert.equal(end,schedule.duration);
  }
});

test('gripper transitions happen at the logged pick and drop boundaries',()=>{
  const schedule=plan(partsFor('mixed'),'fifo');
  for(const job of schedule.jobs){
    assert.equal(stateAt(schedule,job.pickup-1e-6).carried,null);
    assert.equal(stateAt(schedule,job.pickup).carried,job.id);
    assert.equal(stateAt(schedule,job.drop-1e-6).carried,job.id);
    assert.equal(stateAt(schedule,job.drop).carried,null);
  }
  assert.equal(stateAt(schedule,schedule.duration).phase,'Complete');
});

test('FIFO follows tray order while nearest uses the lowest joint travel time', async()=>{
  const {travel}=await import('./cell.mjs');
  const parts=partsFor('mixed');
  assert.deepEqual(plan(parts,'fifo').jobs.map(j=>j.id),parts.map(p=>p.id));
  const remaining=[...parts];
  let position=solve(HOME);
  for(const job of plan(parts,'nearest').jobs){
    const target=remaining.find(p=>p.id===job.id);
    const cost=travel(position,solve(target));
    assert.ok(remaining.every(p=>cost<=travel(position,solve(p))));
    remaining.splice(remaining.indexOf(target),1);
    position=solve(BINS[job.bin]);
  }
});
