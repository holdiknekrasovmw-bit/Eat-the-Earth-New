import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,Raycaster} from 'three/webgpu';
import {V,rng} from '../src/lib.js';
import {Streetscape} from '../src/plan.js';
import {park} from '../src/parking.js';
import {carve,hideSource} from '../src/carve.js';
import {plan,scoopRadius} from '../src/portions.js';
import {biteSize} from '../src/growth.js';
import {latePower} from '../src/late-progression.js';
import {hollow} from '../src/scoop.js';
import {spoon} from '../src/tear.js';
import {pack,shape} from '../src/transfer.js';
import {requestCut,runCut,results} from '../src/terrain-cut.js';
import {cutShell} from '../src/topography.js';
import {currentRigCut} from '../src/rig-cut.js';
import {restoredIndex} from '../src/serving.js';
import {edibleGround} from '../src/ground.js';
import {stageCuts} from '../src/stage.js';

test('a street-sized pizza cut on the starter car reuses the worker rims and keeps Undo exact',()=>{
  const previous=globalThis.document;
  const ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
  const scene=new Group(),map=new Streetscape();
  let car;
  try{
    globalThis.document={createElement:()=>({getContext:()=>ctx})};
    car=park(scene,map).children[0];
  }finally{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  }
  const tag=car.foodTag,geo={depth:(x,y)=>-y};
  const ground=edibleGround({scene,map,world:{geo},tags:[tag]});
  plan(tag);carve(tag);
  const n=V(0,1,0),up=V(0,0,-1);
  let front=tag.parts[0];
  for(let i=0;i<8;i++){
    const ray=new Raycaster(V(i%7*.105-.315,2,1.55-Math.floor(i/7)*.101),V(0,-1,0));
    const hit=ray.intersectObject(front.root)[0];
    const stroke={biteScale:biteSize(1.1),body:1.1,press:.72,rake:.62,cant:-.18,
      edge:[-.003,.005,.022,.009],plunge:1.1};
    front=hollow(front,hit.point,n,up,89029+i,{filling:true},stroke).parts[0];
  }
  const root=new Group(),group=[front,...tag.parts.slice(1)],rig={root,group,tag};
  for(const part of group)root.add(part.root);
  root.position.copy(car.position);
  const rigs=tag.rigs=new Set([rig]);
  hideSource(tag,true);
  const physics=ground.physics={rigs,freeze(obj){
    assert.equal(obj,rig);assert(rigs.delete(rig));return ()=>rigs.add(rig);
  }};
  const p=V(.018,.79,1.47).applyMatrix4(tag.frame),cell={...p,key:'velvet',entry:n};
  const stroke={tool:'pizza',form:'pizza',body:14,biteScale:biteSize(14)*latePower.pizza.width,
    press:.77,cant:-.19,rake:.43,edge:[-.01,-.005,.023,.031],plunge:1.15,detail:18};
  assert(p.y<.86*scoopRadius*stroke.biteScale);
  const job=ground.plan(cell,5023,up,stroke,true);
  assert(job.waiting);
  const t=job.tool,seam=.017*t.r;
  const brush={...t,closed:true,seam,distance:(x,y,z)=>t.distance(x,y,z)+seam};
  const expected=[],changes=[];
  cutShell([],[],brush,(g,material,sheet)=>{if(sheet)expected.push([pack(g),material])},changes,physics);
  changes.pop()();
  const work=structuredClone(requestCut(job,new Set()));
  assert(work.rigs.filter(row=>!row.geometry).length>=4,'skip small fully swallowed surfaces');
  const reply=runCut(work,shape(t.params),[],geo,job.step);
  assert(reply.pair.peel.attributes.glaze);
  const prepared=job.prepared={...reply.pair,...results(job,reply)};
  const staged=stageCuts(scene,{scene:new Group()});
  staged.step({cell,paving:job});staged.done();
  const {rigCuts}=prepared;
  const panel=front.root.children[0],g=panel.geometry,before=g.index.version;
  g.index.needsUpdate=true;g.index.needsUpdate=true;restoredIndex(g,before);
  assert.equal(rigCuts.size,group.reduce((n,p)=>n+p.root.children.length,0));
  for(const [mesh,row] of rigCuts)assert.equal(currentRigCut(mesh,{rigCuts}),row);
  const cut=ground.take(cell,5023,up,stroke,job);
  assert(!rigs.size&&cut.bit.closed&&cut.bit.volume>0);
  const actual=cut.edges[0].children.filter(m=>rigCuts.has(m.sheet?.o));
  assert.equal(actual.length,expected.length);
  for(const [i,m] of actual.entries()){
    assert.equal(m.geometry,rigCuts.get(m.sheet.o).rest,'no synchronous re-split');
    assert.deepEqual(pack(m.geometry),expected[i][0]);
    assert.equal(m.material,expected[i][1]);
  }
  cut.undo();cut.release();
  assert(rigs.has(rig));assert.equal(ground.eaten,0);
  assert.equal(front.cuts.length,8);assert.equal(front.root.children[0].geometry,g);

  // Even one changed transform or permanent index edit must invalidate
  // that surface without suppressing the cut or changing the old shell.
  const stale={...brush,rigCuts};
  const fallback=()=>assert.notEqual(currentRigCut(panel,stale),rigCuts.get(panel));
  root.position.z+=.25;root.updateMatrixWorld(true);fallback();
  root.position.z-=.25;root.updateMatrixWorld(true);
  assert.equal(currentRigCut(panel,stale),rigCuts.get(panel));
  g.index.needsUpdate=true;fallback();
});

test('covered cavity boxes stay inside the padded stroke across poses and stances',()=>{
  const rand=rng(571);
  const direction=()=>V(rand()-.5,rand()-.5,rand()-.5).normalize();
  let covered=0,unknown=0;
  for(const form of [undefined,'pizza','melon','ladle','spade','icecream','whisk','star','golden']){
    for(let i=0;i<12;i++){
      const stroke={form,unit:14,biteScale:24,plunge:rand.range(1,3),press:rand(),
        rake:rand(),cant:rand.range(-1,1),edge:[-.02,.01,.025,.018]};
      if(i%2)stroke.stance=[...direction().toArray(),rand(),rand()];
      const tool=spoon(V(3,1,10),direction(),direction(),1.12,i*3897,true,1,stroke,'velvet');
      const seam=.017*tool.r;
      for(let j=0;j<60;j++){
        const center=tool.o.clone().addScaledVector(direction(),rand()*tool.r);
        const box=new Box3().setFromCenterAndSize(center,V(rand(),rand(),rand()).multiplyScalar(.23));
        if(!tool.coversBox(box,seam)){unknown++;continue}
        covered++;
        for(let k=0;k<9;k++){
          const p=k===8?center:V(k&1?box.max.x:box.min.x,k&2?box.max.y:box.min.y,k&4?box.max.z:box.min.z);
          assert(tool.distance(p.x,p.y,p.z)+seam<0);
        }
      }
    }
  }
  assert(covered>700&&unknown>700);
});
