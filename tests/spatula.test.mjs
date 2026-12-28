import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {forkStage,timings} from '../src/fork.js';
import {toolById} from '../src/cutlery.js';
import {response} from '../src/pressure.js';
import {wristLimit} from '../src/reach.js';

function view(t){
  const env={innerWidth:1440,innerHeight:900,OffscreenCanvas:class{
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}}
  }};
  for(const [key,value] of Object.entries(env)){
    const old=globalThis[key];
    globalThis[key]=value;
    t.after(()=>{if(old===undefined)delete globalThis[key];else globalThis[key]=old});
  }
  const camera=new T.PerspectiveCamera(54,1.6,.045,1200);
  camera.position.set(0,1.4,0);camera.rotation.set(-.63,.23,0,'YXZ');camera.updateMatrixWorld();
  return camera;
}

test('the spatula changes length below the frame without moving the grip',t=>{
  const camera=view(t),dt=1/120;
  const hand=forkStage(null,{lite:true},new T.Scene(),camera,new T.DirectionalLight());
  const input={x:.5,y:.5,space:.5062};
  const {wrist}=hand.joints;
  hand.equip(toolById.dessert);
  hand.move(dt,0,null,input,0);
  hand.equip(toolById.scoop);
  for(let i=1;i<=36;i++){
    const old=hand.fork.item,prev=wrist.clone(),angle=hand.handle.quaternion.clone();
    hand.move(dt,i*dt,null,input,0);
    if(hand.fork.item===old)continue;
    assert(prev.distanceTo(wrist)<.001,'grip jumped when the longer handle appeared');
    assert(angle.angleTo(hand.handle.quaternion)<.01,'grip rotated at handoff');
    for(const rail of hand.tracks){
      const tip=rail.at(-1).clone().applyMatrix4(hand.handle.matrixWorld).project(hand.camera);
      assert(tip.y<-1,'the blade appeared above the bottom of the frame');
    }
  }
  assert.equal(hand.fork.item,toolById.scoop);
  assert(hand.tip.clone().applyMatrix4(hand.handle.matrixWorld).project(hand.camera).y>-.5);
});

test('an immediate spatula bite starts at the current wrist, even against a wall',t=>{
  const camera=view(t),dt=1/60;
  const hand=forkStage(null,{lite:true},new T.Scene(),camera,new T.DirectionalLight());
  const normal=V(.089,.14,.986).normalize().applyQuaternion(camera.quaternion);
  for(const [distance,frames] of [[.5062,0],[.216,3],[.216,8]]){
    const input={x:.5,y:.5,space:distance,normal};
    hand.equip(toolById.dessert);
    for(let i=0;i<30;i++)hand.move(dt,i*dt,null,input,0);
    hand.equip(toolById.scoop);
    for(let i=0;i<frames;i++)hand.move(dt,.5+i*dt,null,input,0);
    const wrist=hand.joints.wrist.clone();
    const b={point:camera.localToWorld(V(0,0,-distance)),normal,body:1,perks:{tool:'scoop',tempo:1},
      radius:.06,reaction:response('scoop','velvet'),age:0,sliceTime:timings.slice,chew:0,
      seed:1509210611,twist:0,pullBias:0,rockX:0,rockY:0};
    hand.prepare(b);
    assert.equal(hand.fork.item,toolById.scoop);
    for(let i=1;b.age<timings.touch;i++){
      b.age=Math.min(timings.touch,i*dt);
      hand.move(dt,.5+frames*dt+b.age,b,input,0);
      if(i===1)assert(wrist.distanceTo(hand.joints.wrist)<.003,'wrist snapped at bite start');
      if(hand.contactBlend.value>0)assert(b.depth<.0001,'early contact');
    }
    assert(Math.abs(b.depth)<.0001,'missed first contact');
  }
});

test('the spatula banks and catches a supported slab without changing the swallow',t=>{
  const camera=view(t);
  const sight=camera.quaternion.clone();
  function serve(hz,body,distance,still=false){
    camera.bodySize=body;
    const hand=forkStage(null,{lite:true,still},new T.Scene(),camera,new T.DirectionalLight());
    hand.equip(toolById.scoop);
    const normal=V(.089,.14,.986).normalize().applyQuaternion(sight);
    const input={x:.5,y:.5,space:distance,normal};
    const point=camera.localToWorld(V(0,0,-distance*body));
    const b={point,normal,body,biteScale:body,perks:{tool:'scoop',tempo:1},radius:.06,
      reaction:response('scoop','velvet'),age:0,sliceTime:timings.slice,chew:0,seed:1509210611,
      sourceTag:{kind:'car'},twist:0,pullBias:0,rockX:0,rockY:0};
    const dt=1/hz;
    hand.prepare(b);
    for(let i=1;b.age<b.sliceTime;i++){
      b.age=Math.min(b.sliceTime,i*dt);b.touched=b.age>=timings.touch;
      hand.move(dt,b.age,b,input,0);
    }
    const root=new T.Group(),g=new T.BoxGeometry(.108,.09,.0384,8,6,4).translate(0,0,-.0192);
    root.add(new T.Mesh(g));
    b.bit={root,amount:.95,key:'velvet',tool:{o:V(),w:V(1),h:V(0,1),n:V(0,0,1),r:b.radius,seed:b.seed}};
    b.state={position:point.clone(),rotation:new T.Quaternion().setFromUnitVectors(V(0,0,1),normal),scale:V(body,body,body)};
    assert(hand.grab(b)&&b.cradle);
    const frame=new T.Matrix4(),p=V(),q=hand.handle.quaternion,previous=q.clone();
    let bank,catchAngle;
    for(let i=1;b.chew<timings.bite;i++){
      const age=i*dt;
      b.age=b.sliceTime+age;
      b.chew=Math.max(0,b.age-timings.ready);
      hand.move(dt,b.age,b,input,0);
      assert(hand.joints.shoulder.distanceTo(hand.joints.wrist)<=wristLimit+1e-6);
      assert(camera.quaternion.equals(sight));
      if(age>.16&&age<.57)assert(previous.angleTo(q)<6.5*dt,'wrist snapped');
      previous.copy(q);
      if(i===Math.round(.35*hz))bank=q.clone();
      if(i===Math.round(.485*hz))catchAngle=q.clone();
      if(age<.264||age>.57)continue;
      frame.copy(hand.handle.matrixWorld).invert().multiply(root.children[0].matrixWorld);
      let gap=Infinity;
      for(let j=0;j<g.attributes.position.count;j++){
        p.fromBufferAttribute(g.attributes.position,j).applyMatrix4(frame);
        const steel=b.cradle.top(p.x,p.y,true);
        if(steel>-.35)gap=Math.min(gap,p.z-steel);
      }
      assert(Math.abs(gap)<.00001);
    }
    assert(b.firstContact&&b.taken);
    hand.consume();
    // Local Y is the shaft. Normal delivery turns away from the
    // player, the flick reverses that turn as the wrist catches up.
    return 2*bank.invert().multiply(catchAngle).y;
  }
  assert(serve(60,1,.5062)<-.3);
  assert(serve(20,61000,.5062)<-.3);
  assert(serve(60,1,.216)>-.12);
  assert(serve(60,1,.5062,true)>0);
});
