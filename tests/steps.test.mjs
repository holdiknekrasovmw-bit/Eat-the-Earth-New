import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {R,center,outward,radiusAt} from '../src/earth-space.js';
import {stepsOnCake,stepLight} from '../src/footsteps.js';
import {heightFor,posture} from '../src/growth.js';
import {totalVolume} from '../src/earth-space.js';
import {neighbors} from '../src/neighbors.js';

test('reduced motion reuses planted shoes only while the ground and stance are unchanged',()=>{
  const {shoes,walker,player,options}=setup();
  options.still=true;
  let probes=0;
  walker.groundAt=(d,n)=>{probes++;n.copy(d);return walker.ground};
  const tick=(n=0)=>shoes.update(1/60,n,false);
  tick();const first=probes;
  assert.ok(first>=2);
  for(let i=0;i<100;i++)tick();
  assert.equal(probes,first);
  tick(1);const afterCut=probes;assert.ok(afterCut>first);
  tick();assert.ok(probes>afterCut);const afterUndo=probes;
  walker.ground-=12;tick();assert.ok(probes>afterUndo);
  const afterMove=probes;
  player.footing.back.applyAxisAngle(player.footing.up,.08);
  player.footing.right.applyAxisAngle(player.footing.up,.08);
  tick();assert.ok(probes>afterMove);
  const afterTurn=probes;
  walker.falling=true;tick();walker.falling=false;tick();assert.ok(probes>afterTurn);
});

function setup(hand={handle:new T.Group()}){
  const scene=new T.Scene(),player=new T.PerspectiveCamera(76,1.6,.01,2.5*R);
  const up=V(0,1,0),back=V(0,0,1),right=V(1,0,0);
  player.bodySize=heightFor(totalVolume*1e6);
  const height=player.bodySize*posture(player.bodySize,false,-Math.PI/2);
  player.footing={up,back,right,frame:new T.Quaternion()};
  const options={lite:true,hand};
  options.stepLight=stepLight(options);
  const walker={sky:new T.Quaternion(),supported:true,falling:false,ground:R,height,
    pitch:-Math.PI/2,eye:()=>height,groundAt(d,n){n.copy(d);return this.ground}};
  const save=globalThis.OffscreenCanvas;
  // The soft shadow texture is the only part that needs a canvas in Node.
  globalThis.OffscreenCanvas=class {
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}}
  };
  try{
    const shoes=stepsOnCake(scene,player,walker,options);
    return {shoes,player,walker,options,unit:walker.height*.86};
  }finally{
    if(save)globalThis.OffscreenCanvas=save;
    else delete globalThis.OffscreenCanvas;
  }
}

test('looking down keeps each outfit connected past the screen edge, including at 3.86×',()=>{
  const {shoes,player,walker}=setup(),point=V();
  player.fov=86;player.rotation.x=-Math.PI/2;player.updateProjectionMatrix();
  for(const look of neighbors){
    shoes.wear(look);
    for(const s of [1,2.5,3.86,6,1200,500000])for(const low of [false,true]){
      player.bodySize=s;walker.height=s*posture(s,low);
      player.position.set(0,R+center.y+walker.height,0);
      player.updateMatrixWorld(true);
      for(const flying of [false,true]){
        walker.supported=!flying;
        shoes.update(.1,0,false);
        shoes.body.updateMatrixWorld(true);
        for(const {leg,thigh} of shoes.feet){
          assert(thigh.visible&&thigh.layers.isEnabled(0));
          assert(leg.localToWorld(point.set(0,1,0)).distanceTo(thigh.position)<1e-7*s);
          const mesh=thigh.geometry;
          if(!mesh.boundingBox)mesh.computeBoundingBox();
          const {max:{y},min:{z}}=mesh.boundingBox;
          thigh.localToWorld(point.set(0,y,z)).applyMatrix4(player.matrixWorldInverse);
          assert(point.z>=0||point.applyMatrix4(player.projectionMatrix).y<-1,
            `${look.id} at ${s}× exposed the upper edge`);
        }
      }
    }
  }
});

test('a zero shoe shadow still poses the feet and preserves other shadow requests',()=>{
  const {shoes,walker,player,options}=setup();
  const {light,gain}=options.stepLight;
  player.bodySize=1;
  walker.eye=(s,low,tilt)=>s*posture(s,low,tilt);
  function pitch(angle){
    walker.pitch=angle;
    walker.height=walker.eye(player.bodySize,false,angle);
    shoes.update(1/60,0,false);
  }
  light.shadow.needsUpdate=false;
  pitch(-.63);
  assert(shoes.body.visible&&shoes.feet.every(f=>f.ready));
  assert.equal(gain.value,0);
  assert.equal(light.shadow.needsUpdate,false);
  light.shadow.needsUpdate=true;
  pitch(-.63);
  assert.equal(light.shadow.needsUpdate,true);
  light.shadow.needsUpdate=false;
  pitch(-.7351);
  assert(gain.value>0);
  assert.equal(light.shadow.needsUpdate,true);
});

test('two soles stay in contact on a narrow rim with room to bite between them',()=>{
  const {shoes,walker,options,unit}=setup();
  shoes.update(.03,1,false);
  assert.ok(shoes.feet.every(f=>f.ready&&f.node.position.z>.3*unit));
  let queries=0;
  walker.groundAt=(dir,n)=>{
    queries++;
    n.copy(dir);
    return Math.abs(dir.x)*R<unit*.19&&Math.abs(dir.z)*R<unit*.105?R:0;
  };
  shoes.update(.03,2,false);
  for(const f of shoes.feet){
    const n=outward(f.node.position);
    assert.ok(f.ready&&walker.groundAt(n,V()));
    assert.ok(f.node.position.x*f.side>.085*unit);
    assert.ok(Math.abs(f.node.position.distanceTo(center)-R)<.00001);
    assert.ok(f.shadow.visible);
  }
  const last=queries;
  for(let i=0;i<90;i++)shoes.update(1/60,2,false);
  assert.equal(queries,last);
  walker.pitch=-.663;shoes.update(.03,2,false);
  assert.ok(options.stepLight.gain.value>.4);
  shoes.update(.03,3,true);
  assert.ok(!shoes.body.visible&&options.stepLight.gain.value===0);
});

test('feet follow the player in a drop and replant at the new radius',()=>{
  const {shoes,walker}=setup();
  shoes.update(.02,0,false);
  walker.falling=true;
  for(let i=0;i<18;i++){
    walker.ground-=.01*R;
    shoes.update(1/30,1,false);
    for(const f of shoes.feet){
      assert.ok(!f.ready&&!f.shadow.visible&&f.node.visible&&f.leg.visible);
      assert.ok(Math.abs(radiusAt(f.node.position)-walker.ground)<.0025*R);
    }
  }
  walker.falling=false;
  for(let i=0;i<22;i++)shoes.update(1/30,1,false);
  for(const f of shoes.feet){
    assert.ok(f.ready&&f.shadow.visible);
    assert.ok(Math.abs(radiusAt(f.node.position)-walker.ground)<.0001);
  }
});

test('both shoes finish lateral steps during growth immediately after a bite',()=>{
  for(const direction of [-1,1])for(const hz of [30,60,120]){
    const {player,walker,shoes}=setup(),frame=player.footing;
    const forward=V(0,0,1),swing=[0,0];
    walker.eye=s=>s*posture(s,false,walker.pitch);
    player.bodySize=1;walker.height=walker.eye(1);
    shoes.update(1/hz,0,false);
    let maxSwing=0,firstLift=Infinity,along=0;
    for(let i=1;i<=hz;i++){
      player.bodySize=1+.058*i/hz;
      walker.height=walker.eye(player.bodySize);
      along-=direction*1.63*player.bodySize/(hz*R);
      frame.frame.setFromAxisAngle(forward,along);
      frame.up.set(0,1,0).applyQuaternion(frame.frame);
      frame.right.set(1,0,0).applyQuaternion(frame.frame);
      shoes.update(1/hz,1,false);
      for(const [k,foot] of shoes.feet.entries()){
        assert(foot.ready&&foot.shadow.visible);
        if(foot.sole.position.y>.012)firstLift=Math.min(firstLift,i/hz);
        swing[k]=Math.max(swing[k],foot.sole.position.y);
      }
      maxSwing=Math.max(maxSwing,Math.abs(shoes.swing));
      const [left,right]=shoes.feet;
      assert(right.node.position.clone().sub(left.node.position).dot(frame.right)>.1,'feet crossed');
    }
    assert(firstLift<.22&&swing.every(s=>s>.038)&&maxSwing>.24,`${direction}/${hz}: ${firstLift} ${swing} ${maxSwing}`);
  }
});

test('the body shadow follows a changed utensil, lever motion and hidden parts',()=>{
  const handle=new T.Group(),tool=new T.Group(),blade=new T.Mesh(new T.BoxGeometry(.1,.4,.02));
  blade.castShadow=true;handle.add(tool);tool.add(blade);
  const {shoes}=setup({handle,joints:{shoulder:V(.15,-.20,0)}});
  const tick=()=>{handle.updateMatrixWorld(true);shoes.update(1/60,0,false)};
  tick();
  const casters=[];
  shoes.body.traverse(p=>{if(p.isMesh&&p.geometry===blade.geometry)casters.push(p)});
  assert.equal(casters.length,1);
  const [shadow]=casters;
  assert(shadow.castShadow&&shadow.layers.isEnabled(4)&&!shadow.layers.isEnabled(0));
  const sphere=new T.SphereGeometry(.16);
  blade.geometry=sphere;tool.rotation.z=.13;blade.position.set(.15,.02,-.42);
  tick();
  assert.equal(shadow.geometry,sphere);
  assert(shadow.matrix.equals(blade.matrixWorld));
  for(const node of [blade,tool,handle]){
    node.visible=false;tick();assert(!shadow.visible);
    node.visible=true;tick();assert(shadow.visible);
  }
});
