import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {response,insertion,push,pullBack,printField,predictPrint,samplePrint,resolvePrint} from '../src/pressure.js';
import {utensil} from '../src/flatware.js';
import {forkById,forks} from '../src/cutlery.js';
import {impression} from '../src/impression.js';
import {surfaceMeasure} from '../src/serving.js';
import {sponge} from '../src/sponge.js';
import {mouthful} from '../src/mouth.js';
import {timings} from '../src/gesture.js';
import {foleyBank} from '../src/foley.js';

test('the drive is monotone and exposed cake yields sooner than intact icing',()=>{
  for(const {id} of forks)for(const firm of [false,true]){
    const crust=response(id,'caramel'),exposed=response(id,'caramel',true);
    let last=0;
    for(let i=0;i<=500;i++){
      const u=i/500,q=insertion(crust,u,firm);
      assert(Number.isFinite(q)&&q>=last&&q<=1);
      if(!i)assert.equal(q,0);
      assert(insertion(exposed,u,firm)>=q);
      last=q;
    }
    assert.equal(last,1);
    push(exposed,.0034,1,1/60,firm);
    push(crust,.0034,1,1/60,firm);
    assert(exposed.punctured&&!crust.punctured);
    push(crust,.011,1,1/60,firm);
    assert(crust.punctured);
  }
});
test('icing cannot sink past the metal, and grip deflection releases at low and high rates',()=>{
  for(const hz of [15,20,60,120,165]){
    const j=response('dessert','berry');
    for(let i=0;i<=hz;i++){
      const depth=.029*Math.sin(i/hz*Math.PI);
      push(j,depth,i/hz,1/hz,true);
      assert(j.dent<=depth*.78+1e-8&&j.dent>=0);
      assert(j.force<=1.35&&j.force>=0);
    }
    j.traction=1.15;
    for(let i=0;i<hz*.1;i++)pullBack(j,1/hz,i/hz,false);
    assert(j.offset>.006&&j.offset<=.0141);
    j.traction=0;
    let recoil=0;
    for(let i=0;i<hz*.39;i++){
      pullBack(j,1/hz,.1+i/hz,false);
      recoil=Math.max(recoil,j.recoil);
    }
    assert(recoil>.025);assert.equal(Math.abs(j.offset),0);
  }
});
test('elastic tines and hinged tongs use the same coordinates as their contact samples',()=>{
  const fork=utensil();
  for(const id of ['dessert','plum']){
    fork.fit(forkById[id]);
    const g=fork.children[0].geometry;
    const positions=g.attributes.position.array.slice(),normals=g.attributes.normal.array.slice();
    const k=3,i=12,point=fork.rails[k][i],fixed=fork.rails[0][i];
    const flex=fork.deflect(.9,V(.2,.1,.86).normalize(),[0,0,0,1]);
    assert(flex>0&&flex<.001);
    assert(fork.railPoint(V(),k,i).distanceTo(point)>.02);
    assert(fork.railPoint(V(),0,i).equals(fixed));
    assert(!positions.every((v,i)=>v===g.attributes.position.array[i]));
    fork.deflect(0);
    assert(fork.railPoint(V(),k,i).equals(point));
    assert.deepEqual(g.attributes.position.array,positions);
    assert.deepEqual(g.attributes.normal.array,normals);
  }
  fork.fit(forkById.tongs);
  const gap=()=>fork.railPoint(V(),0,12).distanceTo(fork.railPoint(V(),3,12));
  const open=gap();fork.animate(1,0);
  assert(gap()<open);fork.animate(1,1);
  assert(Math.abs(gap()-open)<1e-7);
});

function underFork(){
  const field=printField(),handle=new T.Group();
  const b={point:V(),body:1,radius:.046,travel:.84,reaction:response('dessert','velvet'),touched:true};
  const tracks=[-.009,-.003,.003,.009].map((x,i)=>[V(x,0,.023),V(x,0,i===3?.004:-.014)]);
  for(let i=0;i<8;i++)field.measure(tracks,handle,b.point,V(0,0,1),.014,1/60,b);
  return {field,b};
}
test('unloaded tines leave no mark and the displaced lip recovers outside the bite',()=>{
  const {field}=underFork(),p=V();
  assert.deepEqual([...field.strength],[1,1,1,0]);
  assert(field.dent>.005);
  field.offset(V(-.009,0,0),p);
  const loaded=p.z;
  field.offset(V(.009,0,0),p);
  assert(loaded<p.z-.001);
  field.offset(V(.029,0,0),p);
  assert(p.z>0);
  field.offset(V(.11,0,0),p);
  assert.equal(p.length(),0);
});
test('a staged mark keeps the live spring depth and rejects a slide or a shifted tine',()=>{
  const handle=new T.Group(),normal=V(0,0,1),tracks=[-.009,-.003,.003,.009].map(x=>[V(x,0,.023),V(x,0,-.014)]);
  const seat=V(.05,.03,.11),scale=V(-1,1,1),center=V(),q=handle.quaternion;
  const pose={id:'honey',radius:.053,seat:seat.toArray(),scale:scale.toArray(),rotation:q.toArray(),
    print:{position:handle.position.toArray(),rotation:q.toArray(),normal:normal.toArray(),center:center.toArray()}};
  const p=predictPrint(structuredClone(pose),tracks),live=printField();
  const b={radius:pose.radius,reaction:response(pose.id,'velvet')};
  const g=new T.PlaneGeometry(.12,.12,19,19).translate(...pose.seat),rest=g.attributes.position.array;
  const taper=Float32Array.from({length:rest.length/3},(_,i)=>(i%7)/6);
  const unit=samplePrint(rest,seat,p.frame,p.field,taper,true);
  for(const dt of [.003,.017,.045]){
    live.measure(tracks,handle,center,normal,.014,dt,b);
    assert(p.matches(seat,p.frame,live,pose.id));
    const actual=resolvePrint(rest,seat,p.frame,live,taper,unit);
    assert.deepEqual(actual,samplePrint(rest,seat,p.frame,live,taper));
    assert(actual.some(x=>x<0));
    assert(!p.matches(seat.clone().addScalar(.0001),p.frame,live,pose.id));
    assert(!p.matches(seat,p.frame.clone().makeRotationY(.0001),live,pose.id));
  }
  tracks[0][1].x+=.0001;
  live.measure(tracks,handle,center,normal,.014,.01,b);
  assert(!p.matches(seat,p.frame,live,pose.id));
  g.dispose();
});
test('temporary fine detail restores the source indices, positions, normals and UVs on every exit',()=>{
  const {field,b}=underFork();
  const g=new T.PlaneGeometry(10,10);
  const original=g.index.array.slice(),attrs=Object.values(g.attributes).map(a=>a.array.slice());
  b.skin=new T.Mesh(g,new T.MeshBasicMaterial());
  const camera=new T.PerspectiveCamera();
  const skin=impression(camera,field);
  for(const clear of [false,true]){
    const handle=skin.show(b),[m]=b.skin.children;
    assert(m&&b.pressedFaces>500);
    assert(g.index.array.every(v=>!v));
    const {position:p,normal:n}=m.geometry.attributes;
    assert(p.array.some((x,i)=>i%3===2&&x<-.004));
    assert(n.array.every(Number.isFinite));
    assert(n.array.some((x,i)=>i%3===0&&Math.abs(x)>.03));
    if(clear)skin.clear();else handle.restore();
    assert.equal(b.skin.children.length,0);
    assert.deepEqual(g.index.array,original);
    Object.values(g.attributes).forEach((a,i)=>assert.deepEqual(a.array,attrs[i]));
  }
  b.aim={};assert.equal(skin.show(b),null);
});
test('a repeat bite leaves exposed filling in place during both pressure and release',()=>{
  const {field,b}=underFork();
  const face=new T.Mesh(new T.PlaneGeometry(.19,.19,12,12),new T.MeshBasicMaterial());
  face.material.filling=true;
  const edge=new T.Group();
  edge.add(face);
  b.skin=face;
  const skin=impression(new T.PerspectiveCamera(),field);
  for(const phase of ['press','release']){
    if(phase==='release'){
      b.aim={};b.edges=[edge];b.age=b.sliceTime=.47;b.bit={};
    }
    const handle=skin.show(b);
    assert.equal(face.children.length,0,phase);
    assert.equal(face.geometry.index.version,0,phase);
    assert.equal(phase==='press'?b.pressedFaces:b.rimFaces,0,phase);
    handle?.restore();
  }
  skin.clear();
  face.geometry.dispose();face.material.dispose();
});
test('preparing another contact cannot change a live impression or its undo mask',()=>{
  const camera=new T.PerspectiveCamera();
  function press(n){
    const {field,b}=underFork();
    b.skin=new T.Mesh(new T.PlaneGeometry(.42,.21,n,n));
    const original=b.skin.geometry.index.array.slice();
    const dent=impression(camera,field);
    const frame=dent.show(b),patch=b.skin.children[0].geometry;
    return {patch,finish(){
      frame.restore();dent.clear();assert.deepEqual(b.skin.geometry.index.array,original);
      b.skin.geometry.dispose();b.skin.material.dispose();
    }};
  }
  const first=press(3);
  const ix=first.patch.index.array.slice(),p=first.patch.attributes.position.array.slice();
  // Cross the 16-bit index boundary and return to a small panel.
  for(const n of [45,184,264,9,1]){
    const second=press(n);
    assert(second.patch.index.array.every(i=>i<second.patch.attributes.position.count));
    second.finish();
    assert.deepEqual(first.patch.index.array,ix);
    assert.deepEqual(first.patch.attributes.position.array,p);
  }
  first.finish();
});
test('the tines compress a dense hillside without opening a crack at the edge of the mark',()=>{
  const {field,b}=underFork(),g=new T.PlaneGeometry(.138,.138,188,188);
  const original=g.index.array.slice();
  b.skin=new T.Mesh(g,new T.MeshBasicMaterial());
  const skin=impression(new T.PerspectiveCamera(),field);
  const draw=skin.show(b),[surface]=b.skin.children;
  assert(b.pressedFaces>200&&b.pressedFaces*3<48500);
  const p=surface.geometry.attributes.position;
  let depth=0,r=0,still=0;
  for(let i=0;i<p.count;i++){
    depth=Math.max(depth,-p.getZ(i));
    r=Math.max(r,Math.hypot(p.getX(i),p.getY(i)));
  }
  for(let i=0;i<p.count;i++)if(Math.hypot(p.getX(i),p.getY(i))>r-.00018){
    assert(Math.abs(p.getZ(i))<1e-7);still++;
  }
  assert(depth>.004&&still>5);
  draw.restore();skin.clear();
  assert.deepEqual(g.index.array,original);
  assert.equal(b.skin.children.length,0);
  g.dispose();b.skin.material.dispose();
});
test('overlapping thin panels still show a dimple when the full refinement would overflow',()=>{
  const {field,b}=underFork();
  const g=new T.BufferGeometry(),positions=[],normals=[],indices=[];
  for(let i=0;i<7;i++){
    const x=4*i,z=-i*.0032;
    positions.push(-.13,-.14,z,.13,-.14,z,-.13,.14,z,.13,.14,z);
    for(let j=0;j<4;j++)normals.push(0,0,1);
    indices.push(x,x+1,x+2,x+1,x+3,x+2);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setIndex(indices);
  b.skin=new T.Mesh(g,new T.MeshBasicMaterial());
  const skin=impression(new T.PerspectiveCamera(),field);
  const draw=skin.show(b),[surface]=b.skin.children;
  assert(b.pressedFaces>100&&b.pressedFaces*3<48500);
  assert(g.index.array.every(x=>!x));
  const p=surface.geometry.attributes.position;
  let top=-Infinity;
  for(let i=0;i<p.count;i++)if(Math.hypot(p.getX(i),p.getY(i))<.004)top=Math.max(top,p.getZ(i));
  assert(Number.isFinite(top)&&top<-.002);
  draw.restore();skin.clear();
  assert.deepEqual([...g.index.array],indices);
  g.dispose();b.skin.material.dispose();
});
test('drawing the dent keeps the true volume cached but changing a face still invalidates it',()=>{
  const {field,b}=underFork();
  const g=new T.PlaneGeometry(.19,.19,12,12),origin=V(0,0,1);
  b.skin=new T.Mesh(g,new T.MeshBasicMaterial());
  const skin=impression(new T.PerspectiveCamera(),field);
  const first=surfaceMeasure(g,origin);
  for(let i=0;i<8;i++){
    skin.show(b).restore();
    assert.equal(surfaceMeasure(g,origin),first);
  }
  g.index.array[0]=g.index.array[1];
  g.index.needsUpdate=true;
  skin.show(b).restore();
  const changed=surfaceMeasure(g,origin);
  assert.notEqual(changed,first);
  assert(changed.area<first.area);
  const draw=skin.show(b);
  g.index.needsUpdate=true;
  draw.restore();
  assert.notEqual(surfaceMeasure(g,origin),changed);
  skin.clear();g.dispose();b.skin.material.dispose();
});
test('preparing the torn edge in advance preserves the final dent, pull and lighting',()=>{
  function sample(preview,shift){
    const {field,b}=underFork();
    const material=new T.MeshBasicMaterial(),plane=()=>new T.Mesh(new T.PlaneGeometry(.20,.16,3,3),material);
    const camera=new T.PerspectiveCamera(),root=new T.Group(),edge=plane(),scene=new T.Scene();
    const surface=impression(camera,field,scene);
    const tool={r:b.radius,o:V(),n:V(0,0,1),w:V(1),h:V(0,1),distance:(x,y,z)=>Math.hypot(x,y,z)-b.radius};
    root.add(edge);
    const indices=edge.geometry.index.array.slice();
    b.bit={tag:{frame:new T.Matrix4()}};
    b.result={bit:{tool},parts:[{root}]};
    b.skin=plane();b.contact=V();
    if(preview)for(let i=0;i<4;i++){
      const waiting=surface.show(b);
      scene.updateMatrixWorld();
      waiting?.restore();
      assert.deepEqual(edge.geometry.index.array,indices);
      assert.equal(edge.children.length,0);
    }
    root.position.x=shift;root.updateMatrixWorld(true);
    b.bit=b.result.bit;b.aim={pin:V(),frame:new T.Matrix4()};
    b.rockX=.73;b.rockY=-.18;
    b.edges=[root];b.sliceTime=.436;b.age=.469;
    b.reaction.offset=.004;b.reaction.traction=.62;
    const draw=surface.show(b);
    // The ground doesn't place its cuts again. The rim must be there already.
    assert.deepEqual(edge.children[0].matrixWorld.elements,edge.matrixWorld.elements);
    const {position,normal}=edge.children[0].geometry.attributes;
    const result={position:position.array.slice(),normal:normal.array.slice(),n:b.rimFaces};
    assert(b.rimFaces>0&&b.rimTravel>0);
    assert.equal(b.preparedFaces||0,preview&&!shift?b.rimFaces:0);
    draw.restore();surface.clear();
    assert.deepEqual(edge.geometry.index.array,indices);
    assert.equal(edge.children.length,0);
    edge.geometry.dispose();b.skin.geometry.dispose();material.dispose();
    return result;
  }
  for(const shift of [0,.023])assert.deepEqual(sample(true,shift),sample(false,shift));
});
test('rim bonds break with motion and cannot heal on a return to the cut',()=>{
  const root=new T.Group(),tool=new T.Group(),g=new T.PlaneGeometry(.08,.08,6,6);
  root.add(new T.Mesh(g));tool.add(root);
  const bit={root,amount:1,key:'velvet',tool:{o:V(),w:V(1),h:V(0,1),n:V(0,0,1),r:.044,seed:7}};
  const b={age:0,sliceTime:0,chew:0,radius:.044,reaction:response('dessert',bit.key),aim:{latched:false},meal:{begin:()=>false}};
  const q=new T.Quaternion(),s=V(1,1,1),world=new T.Matrix4();
  const flex=sponge(bit,V(),q,s,false,[[V(0,0,.014),V(0,0,-.014)]],[true],{position:V(),rotation:q,scale:s});
  let last=0;
  for(const [age,x] of [[.037,0],[.064,.012],[.079,.017],[.085,.008],[.101,.065],[.119,0]]){
    tool.position.x=x;b.age=age;
    flex(1/60,b,tool,world);flex.shade();
    assert(b.reaction.torn>=last-1e-6);
    if(x===0&&!last)assert(!b.reaction.broken);
    if(age===.101)assert(b.reaction.broken);
    last=b.reaction.torn;
  }
  assert(last>.99);assert(b.reaction.tearAge>0);
});
test('the jaw waits for real food and receives each point before the metal returns',()=>{
  for(const {id} of forks){
    const root=new T.Group(),tool=new T.Group(),g=new T.BoxGeometry(.072,.059,.082);
    root.add(new T.Mesh(g));tool.add(root);
    const lip=V(.002,-.085,-.042),normal=new T.Quaternion(),b={radius:.045,bit:{root},reaction:response(id,'velvet')};
    const meal=mouthful(b,V(),normal,V(1,1,1),normal,lip);
    b.chew=timings.bite;
    tool.position.copy(meal.target);tool.position.z-=.3;
    assert(!meal.begin(tool));assert(!b.firstContact);
    const v=V();
    for(let i=0;i<=60;i++){
      b.chew=i/60*timings.bite;
      tool.position.copy(meal.target);
      tool.position.z-=Math.max(0,timings.lip-b.chew)*.6;
      if(!meal.begin(tool))continue;
      for(let j=0;j<g.attributes.position.count;j++){
        v.fromBufferAttribute(g.attributes.position,j);
        meal.press(v.x,v.y,v.z,v);
        assert(Number.isFinite(v.x+v.y+v.z));
      }
      meal.end();
      if(!b.firstContact)assert(!b.taken);
    }
    assert(b.firstContact>0&&b.firstContact<=timings.lip);
    assert(b.taken&&b.inside===1&&meal.clear>=.028);
  }
});
test('the offline foley atlas decodes finite single-channel samples with quiet edges',()=>{
  const bank=foleyBank({createBuffer:(n,count,rate)=>{
    assert.equal(n,1);assert.equal(rate,24000);
    const data=new Float32Array(count);
    return {getChannelData:()=>data};
  }});
  assert(bank.fork&&bank.split&&bank.chew);
  for(const entry of Object.values(bank)){
    const a=entry.getChannelData(0);
    assert(a.every(Number.isFinite)&&a.length>1000&&a.length<12000);
    assert.equal(a[0],0);assert.equal(a.at(-1),0);
    const peak=Math.max(...a.map(Math.abs));assert(peak>.1&&peak<.99);
  }
});
