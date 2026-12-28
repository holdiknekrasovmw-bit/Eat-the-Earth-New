import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BoxGeometry,Group,Matrix4,Mesh,Scene,Vector3} from 'three/webgpu';
import {sharedLift} from '../src/shared-lift.js';

const event={recipe:{tag:0,slot:0,p:[0,0,0],stroke:{body:1,biteScale:1}},seed:301};
const root=()=>{const group=new Group();group.add(new Mesh(new BoxGeometry()));return group};
const part=()=>({root:root(),size:new Vector3(.04,.04,.04),center:new Vector3()});
function fixture({cut=false}={}){
  const scene=new Scene(),paint=root(),mesh=paint.children[0],bytes=mesh.geometry.index.array;
  const frame=new Matrix4(),source={...part(),slot:0,bounds:new Box3().setFromObject(mesh)};
  const tag={parts:[source],regions:[{mesh,start:3,end:17}],frame,carved:true};
  if(cut){
    const rig={root:new Group(),group:[source]};
    source.rig=rig;
    rig.root.add(source.root);scene.add(rig.root);
    tag.rigs=new Set([rig]);
  }else scene.add(paint);
  source.tag=tag;
  const mount=new Group(),bite=new Group();
  mount.scale.setScalar(.001);mount.add(bite);scene.add(mount);
  const peer={actor:{root:mount,fade:1,tool:{mount,bite}},range:.7,stroke:{serial:15,u:.59,k:.086}};
  const result={bit:part(),parts:[part()],loose:[part()]};
  const actor={peerFor:id=>id==='friend'?peer:null};
  const camera={position:new Vector3()};
  const game={time:1,prep:{enabled:true,preview:async()=>result}};
  const lift=sharedLift({scene,cuts:{tags:[tag]},game,camera},actor);
  const show=async()=>{lift.begin('friend',15,event);await Promise.resolve();lift.present()};
  return {game,source,bytes,bite,peer,result,lift,scene,show};
}

test('the peer pulls the actual bite free on contact, and the street is restored for picking',async()=>{
  const {lift,result,source,bytes,bite,peer,scene,show}=fixture();
  const before=bytes.slice();
  peer.stroke.u=.57;
  await show();
  assert.deepEqual(bytes,before);
  assert.equal(scene.getObjectByName('Shared cut'),undefined);
  lift.restore();
  peer.stroke.u=.59;
  for(const phase of [.086,.105,.18,.31,.46,.54]){
    peer.stroke.k=phase;
    lift.present();scene.updateMatrixWorld(true);
    assert(bytes.slice(3,17).every(x=>x===0));
    assert.deepEqual(bytes.slice(17),before.slice(17));
    assert.equal(bite.visible,false);
    assert.equal(scene.getObjectByName('Shared cut').children[0],result.parts[0].root);
    const forkful=scene.getObjectByName('Shared forkful');
    assert.equal(forkful.children[0],result.bit.root);
    assert(forkful.matrixWorld.elements.every(Number.isFinite));
    if(phase===.086){
      const identity=new Matrix4().elements;
      const error=Math.max(...forkful.matrixWorld.elements.map((v,i)=>Math.abs(v-identity[i])));
      assert(error<1e-9,'forkful jumped at separation by '+error);
    }
    lift.restore();
    assert.deepEqual(bytes,before);assert(bite.visible);
    assert.equal(scene.getObjectByName('Shared forkful'),undefined);
    assert.equal(scene.getObjectByName('Shared cut'),undefined);
  }
  assert.equal(lift.remove('friend',16,event),null);
  const commit=lift.remove('friend',15,structuredClone(event));
  assert.equal(commit.source,source);assert.equal(commit.result,result);
  assert.equal(lift.remove('friend',15,event),null);
});

test('a repeat cut restores its old rig and a new source invalidates an in-flight forkful',async()=>{
  const {source,result,lift,scene,show}=fixture({cut:true});
  const original=source.root;
  const released=[];
  for(const p of [result.bit,...result.parts,...result.loose]){
    p.root.children[0].geometry.addEventListener('dispose',()=>released.push(p));
  }
  await show();assert(!original.visible);
  lift.restore();assert(original.visible);
  source.root=root();lift.present();
  assert.equal(scene.getObjectByName('Shared cut'),undefined);
  assert.equal(released.length,3);
  assert.equal(lift.remove('friend',15,event),null);
  lift.close();assert.equal(released.length,3);
});

test('an abandoned gesture, a changed recipe and a delayed worker cannot become a second bite',async()=>{
  for(const why of ['close','timeout','different','canceled']){
    const {game,lift,scene,show,bite,peer,result}=fixture();
    let done,valid;
    if(why==='close'){
      game.prep.preview=(_,r,seed,current)=>new Promise(resolve=>{done=resolve;valid=current});
      lift.begin('friend',15,event);lift.close();
      assert(!valid());done(null);await Promise.resolve();
    }else{
      await show();lift.restore();
      if(why==='timeout')game.time+=6;
      if(why==='different')assert.equal(lift.remove('friend',15,{...event,recipe:{...event.recipe,slot:1}}),null);
      if(why==='canceled'){peer.stroke.canceled=true;lift.remove('friend',15)}
    }
    lift.present();
    assert(bite.visible);
    assert.equal(scene.getObjectByName('Shared cut'),undefined);
    assert.equal(lift.remove('friend',15,event),null);
    assert(!result.parts[0].root.parent);lift.close();
  }
});
