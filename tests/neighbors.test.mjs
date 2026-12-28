import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Matrix4,Quaternion,Vector3} from 'three/webgpu';
import {makeNeighbor} from '../src/neighbor-rig.js';
import {motion,journeyAt,walkDuration} from '../src/neighbor-motion.js';
import {neighbors,neighborFor,armWidth,wristRadius} from '../src/neighbors.js';
import {tools} from '../src/cutlery.js';
import {journey} from '../src/journey.js';
import {shadows} from '../src/figure-shadows.js';
import {sampleSpot,pickupAt,pickupSeconds,biteTime} from '../src/neighbor-sample.js';

const close=(a,b,epsilon=1e-6)=>assert(Math.abs(a-b)<epsilon,`${a} expected ${b}`);
const models=neighbors.map(c=>makeNeighbor(c.id));

test('four distinct profiles, finite cloth, a grounded stance and a bounded draw count',()=>{
  assert.equal(new Set(neighbors.map(n=>n.id)).size,4);
  assert.equal(neighborFor('unknown'),neighbors[0]);
  const sizes=[];
  for(const a of models){
    a.pose();const box=new Box3().setFromObject(a.root,true);
    close(box.min.y,0);
    const dim=box.getSize(new Vector3());
    assert(dim.y>=1.5&&dim.y<2.04);
    sizes.push(Math.round(100*dim.x));
    let count=0;
    a.root.traverseVisible(o=>{
      if(!o.isMesh)return;
      count++;
      for(const attribute of Object.values(o.geometry.attributes)){
        assert(attribute.array.every(Number.isFinite),o.name);
      }
    });
    assert(count<28,count+' meshes per character');
  }
  assert.equal(new Set(sizes).size,4);
});

test('the tines can reach each mouth without stretching either bone, across all nine tools',()=>{
  for(const a of models){
    const {upper,lower,thigh,shin,mouth}=a.look;
    for(const tool of tools){
      a.setTool(tool.id);
      assert.equal(a.tool.fork.item.id,tool.id);
      for(const walk of [0,.36,1]){
        for(let j=0;j<=12;j++){
          a.pose({t:j*.57,walk,chew:.54});
          const point=a.tool.mount.getWorldPosition(new Vector3());
          const target=a.head.localToWorld(new Vector3(...mouth));
          close(point.distanceTo(target),0,1e-5);
          assert(a.tool.angle<=Math.PI/6,'the fork should pivot in the grip');
          for(const {upperArm,forearm,palm,femur,calf,foot} of a.limbs){
            close(upperArm.position.distanceTo(forearm.position),upper);
            close(forearm.position.distanceTo(palm.position),lower);
            close(femur.position.distanceTo(calf.position),thigh);
            close(calf.position.distanceTo(foot.position),shin);
          }
        }
      }
      a.pose({chew:.2});assert(a.tool.bite.visible);
      a.pose({chew:.61});assert(!a.tool.bite.visible);
    }
    a.setTool('dessert');
  }
});

test('the forearm and gripping hand share a moving wrist plane',()=>{
  for(const a of models){
    const {palm,upperArm,forearm}=a.limbs[0];
    const skin=upperArm.getObjectByName('Sleeve');
    const {normal,position}=skin.geometry.attributes;
    const steps=skin.userData.parts.get('wrist');
    const spot=sampleSpot(a.look.id),radius=armWidth(a.look)*wristRadius;
    const p=new Vector3(),n=new Vector3(),dir=new Vector3();
    for(const u of [0,.29,.464,.59,.7,.88,1]){
      a.pose({t:u*pickupSeconds+.32,chew:u*.144,pickup:pickupAt(spot,u)});
      const hand=a.tool.grip.position.clone().applyQuaternion(palm.quaternion).normalize();
      dir.subVectors(palm.position,forearm.position).normalize().add(hand).normalize();
      close(dir.distanceTo(a.tool.wristAxis),0);
      let matched=0;
      for(const [first,last] of steps)for(let i=first;i<last;i++){
        p.fromBufferAttribute(position,i).applyQuaternion(upperArm.quaternion).add(upperArm.position).sub(palm.position);
        if(Math.abs(dir.dot(p))>.001)continue;
        close(p.length(),radius,.001);
        n.fromBufferAttribute(normal,i).applyQuaternion(upperArm.quaternion);
        close(p.normalize().dot(n),1,.0001);
        matched++;
      }
      assert(matched>=32,a.look.id+' wrist separated from the forearm');
    }
  }
});

test('finger pads squeeze the handle at contact and release on the way back',()=>{
  const a=models[0],spot=sampleSpot(a.look.id);
  const skin=a.tool.grip.getObjectByName('Utensil grip').geometry.attributes.position;
  const pose=(u,k=.144*u)=>a.pose({t:.32+u*pickupSeconds,chew:k,pickup:pickupAt(spot,u)});
  pose(0);
  const relaxed=skin.array.slice();
  pose(biteTime);
  let thumb=0,index=0;
  for(let i=0;i<skin.count;i++){
    if(relaxed[3*i+1]<24)continue;
    const pressure=skin.getZ(i)-relaxed[3*i+2];
    if(pressure<-.3)thumb++;
    if(pressure>.3)index++;
  }
  assert(thumb>32&&index>32,'both sides should pinch the handle');
  pose(1,.88);
  for(let i=0;i<skin.count;i++)if(relaxed[3*i+1]>4){
    close(skin.getY(i),relaxed[3*i+1]);
    close(skin.getZ(i),relaxed[3*i+2]);
  }
  a.pose();
});

test('a moving neighbor has a planted shoe and the fabric returns to the same pose',()=>{
  for(const a of models){
    const state={walk:1,t:.33};
    const sleeve=a.limbs[0].upperArm.getObjectByName('Sleeve').geometry;
    a.pose(state);
    const before=sleeve.attributes.position.array.slice();
    let changed=false;
    for(let i=0;i<140;i++){
      a.pose({t:i/50,walk:1,chew:(i%81)/80});
      // The ankle rises during toe-off even when the toe is planted.
      const soles=a.limbs.map(l=>l.groundClearance);
      close(Math.min(...soles),0);
      if(Math.max(...soles)>15)changed=true;
    }
    assert(changed);
    assert.notDeepEqual(before,sleeve.attributes.position.array);
    a.pose(state);assert.deepEqual(before,sleeve.attributes.position.array);
  }
});

test('a walk starts and ends at rest with no foot slide, toe tunnelling or knee flips',()=>{
  const box=new Box3();
  for(const a of models)for(const length of [938,1700,2720]){
    const seconds=walkDuration(length),frames=Math.ceil(seconds*37);
    const planted=[null,null],before=[null,null];
    const rest=a.pose({t:0}).position.clone();
    const init=a.limbs.map(({foot})=>foot.position.clone());
    const flat=[0,0],high=[0,0];
    for(let i=0;i<=frames;i++){
      const t= i*seconds/frames,route=journeyAt(t,length);
      a.pose({t,route});
      let low=Infinity;
      for(const [j,l] of a.limbs.entries()){
        l.foot.updateWorldMatrix(true,true);
        const y=box.setFromObject(l.foot,true).min.y;
        assert(y>-.0012,a.look.name+' foot through the ground');
        high[j]=Math.max(high[j],y);
        low=Math.min(low,y);
        if(l.planted&&Math.abs(l.roll)<1e-8){
          const anchor=l.foot.getWorldPosition(new Vector3());
          anchor.z+=route.travel*.001;
          if(planted[j]){close(anchor.distanceTo(planted[j]),0,2e-6);flat[j]++}
          planted[j]=anchor;
        }else planted[j]=null;
        if(before[j])assert(before[j].distanceTo(l.calf.position)<133,'knee jumped at '+t);
        before[j]=l.calf.position.clone();
        if(i===0||i===frames)close(l.foot.position.distanceTo(init[j]),0,.0001);
      }
      assert(low<.0015,a.look.name+' floating above the street');
    }
    close(a.root.position.distanceTo(rest),0);
    // A short shuffle has a shorter flight than a long stride. Both feet
    // should lift clear of the road, then spend time fully flat on it.
    for(let j=0;j<2;j++){
      assert(high[j]>.027,a.look.name+' dragged shoe '+j);
      assert(flat[j]>.1*frames,a.look.name+' never planted shoe '+j);
    }
    assert(flat[0]+flat[1]>.4*frames);
    close(a.body.position.z,0);
  }
});

test('appearance changes neither gameplay nor saved progression and stays local in a preview',()=>{
  const previous=globalThis.localStorage;
  const storage=new Map();
  globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  try{
    const load=q=>journey(new URLSearchParams(q));
    const normal=load('');
    const gains=normal.extras.stroke({cell:{key:'matcha'}});
    for(const c of neighbors){
      normal.here.character=c.id;normal.save();
      const resumed=load('');
      assert.equal(resumed.here.character,c.id);
      assert.equal(resumed.score.bites,0);
      assert.equal(resumed.absolute,1);
      assert.deepEqual(resumed.extras.stroke({cell:{key:'matcha'}}),gains);
      for(const f of ['preview','nosave']){
        const preview=load(f);
        preview.here.character='other';preview.save();
        assert(!preview.canSave);assert.equal(load('').here.character,c.id);
      }
    }
  }finally{
    if(previous===undefined)delete globalThis.localStorage;else globalThis.localStorage=previous;
  }
});

test('face and garment occlusion follow their own vertices through a chew and blink',()=>{
  for(const a of models){
    const {id}=a.look;
    const find=name=>a.body.getObjectByName(name);
    for(const [name,baked] of Object.entries(shadows[id])){
      const colors=find(name).geometry.attributes.color;
      assert.equal(Buffer.from(baked,'base64').length,colors.count,id+' '+name+' needs a new shadow bake');
    }
    const lips=find('Expression').geometry.attributes.position;
    const face=find('Face').geometry.attributes.position;
    const eye=find('Eye').parent;
    const height=()=>{
      let low=Infinity,high=-Infinity;
      for(let i=0;i<lips.count;i++){
        low=Math.min(low,lips.getY(i));high=Math.max(high,lips.getY(i));
      }
      return high-low;
    };
    a.pose({t:.47,blink:0});
    const start=height(),rest=lips.array.slice(),skin=face.array.slice();
    close(eye.scale.y,1);
    a.pose({t:.47,chew:.481});
    assert(height()>start+9,id+' jaw stayed shut');
    assert.notDeepEqual(skin,face.array);
    a.pose({t:.47,chew:.551});
    assert(eye.scale.y<.3,id+' did not blink');
    a.pose({t:.47,chew:.672});
    assert.notDeepEqual(skin,face.array);
    assert(lips.array.every(Number.isFinite));
    a.pose({t:.47,chew:1});
    assert.deepEqual(rest,lips.array);
    assert.deepEqual(skin,face.array);
    close(eye.scale.y,1);
  }
});

test('opening a real mouth lowers the chin and keeps both lip seams attached',()=>{
  for(const a of models){
    const {id}=a.look;
    const face=a.head.getObjectByName('Face');
    const p=face.geometry.attributes.position;
    const lip=a.head.getObjectByName('Expression').geometry.attributes.position;
    const {border}=face.userData;
    const y={hal:-199,nia:-120,mack:-164,dot:-118}[id];
    a.pose({t:.51});
    let chin=-1,delta=Infinity;
    for(let i=0;i<p.count;i++){
      const d=Math.hypot(p.getX(i),p.getY(i)-y);
      if(p.getZ(i)>60&&d<delta){chin=i;delta=d}
    }
    assert(delta<4);
    const neutral=new Vector3().fromBufferAttribute(p,chin),v=new Vector3(),q=new Vector3();
    const spot=sampleSpot(id);
    for(const chew of [0,.05,.09,.144,.29,.4,.48,.53,.58,.66,.74,.86,1]){
      a.pose({t:.51,chew,pickup:pickupAt(spot,Math.min(chew/.144,1))});
      v.fromBufferAttribute(p,chin);
      assert(Math.abs(v.z-neutral.z)<2,id+' chin pulled in');
      if(chew===.48)assert(neutral.y-v.y>14&&neutral.y-v.y<28,id+' jaw travel');
      if(chew===1)close(v.distanceTo(neutral),0);
      const local=a.chest.worldToLocal(a.head.localToWorld(v));
      assert(local.y-a.look.shoulderY>90,id+' chin fell into collar');
      for(const [side,edge] of border.entries())for(const [i,k] of edge.entries()){
        q.fromBufferAttribute(lip,side?lip.count-edge.length+i:i);
        close(v.fromBufferAttribute(p,k).distanceTo(q),0,.0001);
      }
    }
  }
});

test('the working elbow stays tucked, wrist follows the handle and only metal reaches the mailbox',()=>{
  const v=new Vector3(),side=new Vector3(),upper=new Vector3(),lower=new Vector3(),grip=new Vector3();
  const m=new Matrix4(),local=new Matrix4();
  // The curved lid, support, base and cross-rail in prop coordinates.
  // Sample actual bent skin and clothing instead of just the joint centres.
  function intersects({x,y,z}){
    const h=Math.max(0,y-1.114);
    return (y>.947&&z>-.171&&z<.393&&x*x+h*h<.135**2)||
      (Math.abs(x)<.061&&Math.abs(z+.232)<.06&&y<1.21)||
      (Math.abs(x)<.125&&Math.abs(z-.102)<.264&&Math.abs(y-.936)<.021)||
      (Math.abs(x)<.061&&Math.abs(z-.012)<.305&&Math.abs(y-.883)<.057);
  }
  for(const a of models){
    const id=a.look.id,spot=sampleSpot(id),{upperArm,forearm,palm}=a.limbs[0];
    const skin=[upperArm.getObjectByName('Sleeve'),palm.getObjectByName('Utensil grip'),
      a.head.getObjectByName('Profile'),a.chest.getObjectByName('Top'),a.waist.getObjectByName('Waist')];
    local.compose(spot.origin.clone().multiplyScalar(.001),spot.frame,v.setScalar(.001*spot.scale)).invert();
    for(const item of tools){
      a.setTool(item.id);
      for(const age of [.26,.43,.522,biteTime,.667,.742,.88,1,1.13,1.24,1.37,1.54,1.78,2.06]){
        const u=Math.min(1,age),t=u*pickupSeconds,chew=.144*u+Math.max(0,age-1)*.68;
        a.pose({t:.32+t+Math.max(0,age-1)*motion[id].action*.68,chew,pickup:pickupAt(spot,u)});
        a.root.updateMatrixWorld(true);
        const at=id+' / '+item.id+' at '+age;
        side.set(-1,0,0).applyQuaternion(a.chest.quaternion);
        upper.subVectors(forearm.position,upperArm.position).normalize();
        lower.subVectors(palm.position,forearm.position).normalize();
        a.body.worldToLocal(a.tool.grip.getWorldPosition(grip)).sub(palm.position);
        assert(upper.dot(side)<Math.sin(54*Math.PI/180),at+' winged elbow');
        assert(upper.angleTo(lower)<136*Math.PI/180,at+' over-folded arm');
        assert(lower.angleTo(grip)<27*Math.PI/180,at+' over-bent wrist');
        assert(a.tool.extension<.1,at+' telescoping grip');
        if(age>1.24)continue;
        for(const mesh of skin){
          const vertices=mesh.geometry.attributes.position;
          m.multiplyMatrices(local,mesh.matrixWorld);
          for(let j=0;j<vertices.count;j++){
            v.fromBufferAttribute(vertices,j).applyMatrix4(m);
            if(intersects(v))assert.fail(at+' '+mesh.name+' entered the mailbox');
          }
        }
      }
    }
    a.setTool('dessert');
  }
});

test('the elbow and neck stay fluid as the cutting stroke becomes a lift',()=>{
  const v=new Vector3();
  for(const a of models){
    const {id}=a.look,spot=sampleSpot(id),length=motion[id].action;
    const nodes=[a.head,a.tool.mount,...a.limbs.map(l=>l.palm),...a.limbs.map(l=>l.forearm)];
    const frames=nodes.map(()=>({p:new Vector3(),q:new Quaternion(),step:new Vector3()}));
    const span=pickupSeconds+.856*length;
    const n=Math.ceil(60*span),dt=span/n;
    for(let i=0;i<=n;i++){
      const age=i*dt,u=Math.min(age/pickupSeconds,1);
      const chew=.144*u+Math.max(0,age-pickupSeconds)/length;
      a.pose({t:age+.32,chew,pickup:pickupAt(spot,u),look:.054});
      for(const [j,node] of nodes.entries()){
        const f=frames[j],p=node.getWorldPosition(new Vector3()),q=node.getWorldQuaternion(new Quaternion());
        const delta=v.subVectors(p,f.p);
        if(i){
          assert(q.angleTo(f.q)<dt*[3,4,4,6,5,7][j],id+' '+node.name+' joint snapped at '+age);
          assert(delta.length()<1.18*dt,id+' skipped a frame at '+age);
          if(j===1&&u>biteTime+dt/pickupSeconds&&chew<.44)assert(delta.y>-.00013,id+' dropped the fork on the way up');
          if(i>=2)assert(delta.distanceTo(f.step)<17*dt*dt,id+' abrupt reversal at '+age);
        }
        f.p.copy(p);f.q.copy(q);f.step.copy(delta);
      }
    }
    // The frame after the reaction is the exact same pose as idle.
    a.pose({t:span+.32,look:.054});
    for(const [j,node] of nodes.entries()){
      close(node.getWorldPosition(v).distanceTo(frames[j].p),0,.00001);
      close(node.getWorldQuaternion(new Quaternion()).angleTo(frames[j].q),0,.00001);
    }
  }
});

test('both hands move continuously through the reach, pickup, bite and reaction',()=>{
  for(const a of models){
    const {id}=a.look;
    const spot=sampleSpot(id),duration=motion[id].action;
    const palms=a.limbs.map(l=>l.palm),tip=a.tool.mount;
    const track=[...palms,tip];
    for(const sampling of [true,false]){
      const span=sampling?pickupSeconds+.856*duration:duration;
      const steps=Math.ceil(span*36),dt=span/steps;
      const prev=track.map(()=>({position:new Vector3(),rotation:new Quaternion()}));
      const point=new Vector3(),rotation=new Quaternion();
      a.setTool(sampling?tools.at(-1).id:'dessert');
      if(sampling){
        a.pose({chew:.144*biteTime,pickup:pickupAt(spot,biteTime)});
        close(tip.getWorldPosition(point).distanceTo(spot.tip.clone().multiplyScalar(.001)),0,1e-5);
      }
      for(let i=0;i<=steps;i++){
        const t=i*dt,u=Math.min(1,t/pickupSeconds);
        const chew=sampling?.144*u+Math.max(0,t-pickupSeconds)/duration:t/duration;
        a.pose({t:t+.32,chew,pickup:sampling?pickupAt(spot,u):null,route:sampling?null:journeyAt(.42+t,2720)});
        assert(a.tool.extension<.5,id+' cannot reach at '+t);
        // The widest part of the handle heel is 314 mm down the stem
        // in the tool's original coordinates. It must clear the wrist.
        const tail=palms[0].worldToLocal(a.tool.fork.localToWorld(point.set(0,-314,0)));
        const wrist=a.tool.wristAxis.clone().applyQuaternion(rotation.copy(palms[0].quaternion).invert());
        const radius=wristRadius*armWidth(a.look)/a.look.mitt;
        assert(tail.addScaledVector(wrist,-tail.dot(wrist)).length()>radius+7,
          id+' handle crossed into the wrist at '+t);
        for(const [j,obj] of track.entries()){
          obj.getWorldPosition(point);obj.getWorldQuaternion(rotation);
          if(i){
            assert(point.distanceTo(prev[j].position)<3.5*dt,id+' position jump at '+t);
            assert(rotation.angleTo(prev[j].rotation)<10*dt,id+' wrist snap at '+t);
          }
          prev[j].position.copy(point);prev[j].rotation.copy(rotation);
        }
        if(sampling&&u>.3&&u<=.694){
          const wrist=palms[0].getWorldPosition(new Vector3());
          const hand=a.tool.grip.getWorldPosition(new Vector3());
          assert(point.z>hand.z+.053&&hand.z>wrist.z,id+' reached with the handle first');
          const blade=new Vector3(0,0,1).applyQuaternion(rotation);
          assert(blade.y>.65,id+' tipped the cake off');
        }
      }
    }
    a.setTool('dessert');
  }
});
