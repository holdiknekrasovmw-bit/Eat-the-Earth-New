import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {box,mat,V} from '../src/lib.js';
import {batch,food} from '../src/static.js';
import {plan} from '../src/portions.js';
import {carve} from '../src/carve.js';
import {baker} from '../src/baker.js';
import {hollow} from '../src/scoop.js';
import {encoded,pack,vector} from '../src/transfer.js';
import {checkpoint,fixedHouse,paidPiece} from '../src/prop-checkpoint.js';
import {idleCheckpoints} from '../src/idle-checkpoints.js';
import {restoreCheckpoint,finishReplayWrites} from '../src/replay-cache.js';
import {gravity,rapierReady} from '../src/gravity.js';
import {Streetscape} from '../src/plan.js';

function house(){
  const g=new T.Group(),tag=food(g,'house',{style:0});
  box(g,mat(0x887760),0,1.5,0,4,3,4);
  box(g,mat(0x443322),1.8,1.3,2,.2,.3,.2);
  batch(g);g.updateMatrixWorld(true);plan(tag);
  return tag;
}

function live(count=5){
  const tag=house();carve(tag);
  let part=tag.parts[0],bit;
  const steps=[],stroke={body:3.755,biteScale:4.405,press:.86,plunge:1.15,edge:[.007,.001,.021,.006]};
  for(let i=0;i<count;i++){
    const recipe={tag:0,slot:0,p:[-1.12+i*.16,3,.17],n:[0,1,0],u:[0,0,1],stroke};
    const seed=417+i;
    const cut=hollow(part,vector(recipe.p),vector(recipe.n),vector(recipe.u),seed,{filling:true,recipe:'birthday'},stroke);
    assert.equal(cut.parts.length,1);
    bit=cut.bit;part=cut.parts[0];
    steps.push({recipe,seed,vol:bit.volume});
  }
  tag.rigs=new Set([{fixed:true,group:[part]}]);
  return {tag,part,bit,steps};
}

function bases(){
  const tag=house();carve(tag,true);
  return tag.parts.map(p=>encoded(p));
}

function comparePart(a,b){
  for(const k of ['lo','hi','fixed','ids','gaps','zones'])assert.deepEqual(a[k],b[k]);
  assert.equal(a.meshes.length,b.meshes.length);
  for(const [i,m] of a.meshes.entries()){
    for(const k of ['source','data','bounds','flavor'])assert.deepEqual(m[k],b.meshes[i][k]);
  }
}

test('the fixed house captures live paint and support, resumes a prefix and keeps all brush parameters',()=>{
  const {tag,bit,part,steps}=live();
  const snapshot=fixedHouse(tag,steps,paidPiece(bit));
  assert.equal(snapshot.joined,steps.length);
  const full=checkpoint(bases(),steps);
  const compact=checkpoint(bases(),steps,null,true);
  for(const candidate of [snapshot,compact]){
    assert.deepEqual(candidate.history.map(r=>r.tool),full.history.map(r=>r.tool));
    assert.equal(candidate.history.filter(r=>r.parts).length,1);
    comparePart(candidate.history.at(-1).parts[0],full.history.at(-1).parts[0]);
  }
  const prefix=checkpoint(bases(),steps.slice(0,3),null,true);
  const grown=checkpoint(bases(),steps,prefix,true);
  assert.equal(grown.reused,3);
  assert.deepEqual(grown.history,compact.history);
  assert.throws(()=>checkpoint(bases(),steps,snapshot,false),/Mismatched/);
  assert.equal(fixedHouse(tag,steps.slice(1),paidPiece(bit)),undefined);
  part.zones=[[new Uint8Array(1),0]];
  assert.equal(fixedHouse(tag,steps,paidPiece(bit)),undefined);
});

function mock(t,globals){
  for(const [name,value] of Object.entries(globals)){
    const prev=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>prev?Object.defineProperty(globalThis,name,prev):delete globalThis[name]);
  }
}

test('idle copies transfer independently of Undo and do not restart the timer while eating',t=>{
  const {tag,part,bit,steps}=live(3);
  let timeout,idle,packet,starts=0;
  mock(t,{navigator:{hardwareConcurrency:6},indexedDB:{},__CHECKPOINT_WORKER__:new Blob(['']),__CUTTER_REVISION__:'test',
    setTimeout(fn){timeout=fn;starts++;return 1},clearTimeout(){timeout=null},
    requestIdleCallback(fn){idle=fn;return 2},cancelIdleCallback(){idle=null},
    Worker:class{
      postMessage(data,transfer){packet=structuredClone(data,{transfer})}
      terminate(){}
    }
  });
  const visit={events:steps,ratio:.001};
  const queue=idleCheckpoints(visit,[tag],()=>true);
  for(const event of steps)queue.changed(event,bit);
  assert.equal(starts,1);
  timeout();
  for(let i=0;i<12&&!packet;i++)idle({timeRemaining:()=>10});
  assert.equal(packet.snapshot.joined,3);
  assert.deepEqual(packet.bases.map(p=>p.meshes),bases().map(p=>p.meshes));
  assert.deepEqual(packet.snapshot.history.at(-1).parts[0].ids,part.ids);
  assert(part.ids.length>0);
  for(const m of part.root.children)assert(m.geometry.index.count>0&&m.geometry.index.array.byteLength>0);
  queue.clear();
});

function storage(rows){
  return {open(){
    const req={result:{transaction(){
      const reads=[];
      const tx={objectStore(){return {
        get(k){const r={result:structuredClone(rows.get(k))};reads.push(r);return r},
        delete(k){rows.delete(k)},
        put(v,k){rows.set(k,structuredClone(v));return {result:k}}
      }}};
      queueMicrotask(()=>{for(const r of reads)r.onsuccess?.();tx.oncomplete()});
      return tx;
    }}};
    queueMicrotask(()=>req.onsuccess());
    return req;
  }};
}

test('a first reload installs one editable collider, while interleaved, stale and corrupt histories never skip cuts',async t=>{
  await rapierReady;
  const rows=new Map(),requests=[];
  mock(t,{indexedDB:storage(rows),__SCOOP_WORKER__:'',__CUTTER_REVISION__:'test',Worker:class{
    async postMessage({job,data}){
      if(!data)return;
      if(data.flushReplays){await finishReplayWrites();this.onmessage({data:{job,result:true}});return}
      requests.push(data.checkpoint);
      const result=await restoreCheckpoint(structuredClone(data.checkpoint),checkpoint);
      this.onmessage({data:{job,result}});
    }
    terminate(){}
  }});
  const {startPropReplay}=await import('../src/replay-props.js?house');
  const {tag,bit,part,steps}=live(4);
  const info={version:'test',slot:0,join:true,bases:bases(),steps};
  const noCut=()=>assert.fail('Recomputed the prepared wall');
  await restoreCheckpoint({...info,snapshot:fixedHouse(tag,steps,paidPiece(bit))},noCut);
  await finishReplayWrites();
  assert.equal((await restoreCheckpoint(info,noCut)).reused,4);
  const next=house();
  const w=gravity({map:new Streetscape({id:'planet',index:0}),scene:new T.Group(),tags:[next],lights:{sun:{shadow:{}}}});
  t.after(()=>w.w.free());
  const pool=startPropReplay(steps,[next],6);
  assert(pool);
  let shell;
  for(const [i,event] of steps.entries()){
    const item=await pool.get(event);
    assert(item.result.cached);
    if(i===0){
      assert.equal(item.joined,4);
      shell=item.result.parts[0];
      w.detach(item.source,{position:V(0,5,0)},item.result).release();
    }else assert(item.skip);
    pool.applied(event);
  }
  assert.equal(requests.length,1);
  assert.equal(shell.cuts.length,steps.length);
  assert.equal(shell.rig.body.numColliders(),1);
  assert.deepEqual(shell.ids,part.ids);
  for(const [i,m] of part.root.children.entries())assert.deepEqual(pack(shell.root.children[i].geometry),pack(m.geometry));
  const s=steps.at(-1),added=baker(false).local(shell,V(.31,3,.17),vector(s.recipe.n),vector(s.recipe.u),630,s.recipe.stroke);
  assert(added.bit?.volume>0);
  const undoable=w.detach(shell,{position:V(0,5,0)},added);
  undoable.release();undoable.undo();
  assert([...next.rigs].some(r=>r.group.includes(shell)));
  const stale=house(),changed=startPropReplay(steps,[stale],6);
  stale.rigs=new Set();
  for(const e of steps){
    assert.equal(await changed.get(e),undefined);changed.applied(e);
  }
  const packed=structuredClone(rows.get('actor.0'));
  const mixed=[steps[0],{cell:{},stroke:{biteScale:2}},...steps.slice(1)];
  const separate=startPropReplay(mixed,[house()],6);
  for(const e of steps){
    assert(!(await separate.get(e))?.skip);separate.applied(e);
  }
  assert(!requests.at(-1).join);
  await finishReplayWrites();
  packed.skeleton.history[1].bit.volume=0;
  rows.set('actor.0',packed);
  const recovered=await restoreCheckpoint(info,checkpoint);
  assert.equal(recovered.reused,0);
  assert.equal(recovered.history.length,steps.length);
  comparePart(recovered.history.at(-1).parts[0],fixedHouse(tag,steps,paidPiece(bit)).history.at(-1).parts[0]);
});
