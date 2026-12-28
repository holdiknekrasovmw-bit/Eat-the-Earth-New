import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Raycaster} from 'three/webgpu';
import {V} from '../src/lib.js';
import {landform} from '../src/watershed.js';
import {bendGeometry,placeLandscape} from '../src/valley-curve.js';
import {homesteads} from '../src/homesteads.js';
import {edibleGround} from '../src/ground.js';
import {profileDepth} from '../src/topography.js';
import {requestCut,runCut,results} from '../src/terrain-cut.js';
import {shape} from '../src/transfer.js';
import {biteSize} from '../src/growth.js';
import {latePower} from '../src/late-progression.js';

// The shipped game treats the curved landscape as a shared terrain draw.
// Aim at that draw, including a door with seven overlaps and a ladder
// immediately in front of the silo. A stand-alone prop uses another cutter.
function farm(){
  const scene=new Group();
  homesteads(scene,landform());
  for(const mesh of scene.children)bendGeometry(mesh.geometry);
  placeLandscape(scene);
  const [buildings]=scene.children;
  const geo={depth:()=>-100,flavor:()=> 'matcha'};
  const ground=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo},tags:[]});
  function aim(i,angle,eye,direction){
    const {frame}=buildings.landmarks[i].tag;
    const spin=p=>V(...p).applyAxisAngle(V(0,1,0),-angle);
    const ray=new Raycaster(spin(eye).applyMatrix4(frame),spin(direction).transformDirection(frame));
    return ()=>ray.intersectObjects([buildings,ground.root])[0];
  }
  return {ground,geo,aim,buildings};
}
const up=V(1,0,0);
const melon=body=>({biteScale:biteSize(body)*latePower.melon.width,body,form:'melon'});

test('the barn gable, silo ladder, farmhouse glass and roof keep their cake as the player grows',()=>{
  const {ground,aim}=farm();
  for(const [name,i,angle,eye,dir] of [
    ['Barn',0,-.35,[.109,.717,1.24],[0,0,-1]],
    ['Silo',1,-.12,[.011,.302,1.24],[0,0,-1]],
    ['Cottage',2,-.816,[.239,.412,1.24],[0,0,-1]],
    ['Barn',0,-.35,[.21,2.05,.12],[0,-1,0]]
  ])for(const size of [8.95,16]){
    const hit=aim(i,angle,eye,dir),first=hit(),cell=ground.hit(first,size);
    assert.equal(cell.landmark.name,name);
    const cuts=[];
    for(let j=0;j<3;j++){
      const before=hit(),cut=ground.take(ground.hit(before,size),482+j,up,melon(size)),after=hit();
      assert(cut.bit.volume>0);
      const delta=after.distance-before.distance;
      assert(after.object.tile&&delta>0&&delta<1.5*cut.bit.tool.r,name+' at '+size+'×, cut '+j+', depth '+delta);
      cuts.push(cut);
    }
    for(const c of cuts.reverse()){c.undo();c.release()}
    assert.equal(hit().distance,first.distance);
    assert.equal(ground.eaten,0);
  }
});

test('a mirrored worker cut through a tall wall matches replay and respects a detached upper floor',()=>{
  const {ground,aim,geo,buildings}=farm(),hit=aim(0,-.35,[.51,.317,1.24],[0,0,-1]);
  const stroke=melon(16),first=hit(),cell=ground.hit(first,16);
  const plan=ground.plan(cell,482,up,stroke,true);
  assert(plan.waiting);
  const work=structuredClone(requestCut(plan,new Set()));
  const response=runCut(work,shape(plan.tool.params),[],geo,plan.step);
  assert(response?.pair.cavity);
  plan.prepared={...response.pair,...results(plan,response)};
  const cut=ground.take(cell,482,up,stroke,plan),distance=hit().distance;
  assert(hit().object.tile&&distance-first.distance<1.5*plan.tool.r);
  const volume=cut.bit.volume;
  cut.undo();cut.release();
  const replay=ground.take(cell,482,up,{...stroke,restoring:volume});
  assert.equal(hit().distance,distance);
  replay.undo();replay.release();
  const {start,end}=buildings.landmarks[0];
  const surface=ground.shells.find(s=>s.o===buildings);
  const p=first.point.clone().addScaledVector(cell.entry,-.2);
  function depth(){
    const local=ground.plan(cell,482,up,stroke);
    return profileDepth(geo,local.tool,structuredClone(local.profile),()=>-100)(p.x,p.y,p.z);
  }
  surface.freeHeights=[[start,end,p.y-.1]];
  assert(depth()<0);
  surface.freeHeights.length=0;
  assert(depth()>0);
});
