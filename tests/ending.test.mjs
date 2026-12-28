import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Raycaster,Vector3} from 'three/webgpu';
import {frameBirthday} from '../src/birthday-cameras.js';
import {lastBite,runtime,home,blow} from '../src/ending-scene.js';

const {scene,camera,compose}=lastBite();
const named=name=>scene.getObjectByName(name);
const shell=named('Shell'),patch=named('Glaze on the fork'),cream=named('Piped cream');
const filling=shell.parent.getObjectByName('Red velvet');
const piece=patch.parent,fork=named('Dessert fork');
const frame=(w=1440,h=900)=>({w,h,width:w,height:h*.43,top:h*.063,left:0});
const at=(t,size=frame())=>compose(t,size);
const vector=(attr,i)=>new Vector3().fromBufferAttribute(attr,i);
const key=v=>v.toArray().map(x=>Math.round(x*1e5)).join('/');

test('the last bite cuts matching skin and one uninterrupted red velvet cross-section',()=>{
  at(1);
  const {position:skin,normal:outer}=shell.geometry.attributes;
  const {position:glaze,normal:inner}=patch.geometry.attributes;
  const edge=new Map();
  for(let i=0;i<skin.count;i++)edge.set(key(vector(skin,i)),vector(outer,i));
  let matched=0;
  for(let i=0;i<glaze.count;i++){
    const n=edge.get(key(vector(glaze,i)));
    if(!n)continue;
    matched++;
    assert(n.distanceTo(vector(inner,i))<1e-4,'specular seam in icing');
    assert(vector(filling.geometry.attributes.position,i).distanceTo(vector(glaze,i))<1e-5,'hole at cut edge');
  }
  assert(matched>128);
  assert(!filling.visible);
  at(2.45);
  const back=piece.getObjectByName('Red velvet');
  assert(back.visible&&filling.visible);
  assert.equal(back.geometry,filling.geometry);
  assert.equal(back.material,filling.material);
  assert.equal(back.material.recipe,'velvet');
  assert.deepEqual(back.geometry.attributes.cakeRest.array,back.geometry.attributes.position.array);
});

test('the glaze takes the pressure and returns to its exact resting shape',()=>{
  at(1.48);
  const {position,normal}=patch.geometry.attributes;
  const rest=position.array.slice(),smooth=normal.array.slice();
  at(1.942);
  let pressed=0,depth=0;
  const p=new Vector3();
  for(let i=0;i<position.count;i++){
    const d=p.fromArray(rest,i*3).distanceTo(vector(position,i));
    if(d>.003)pressed++;
    depth=Math.max(depth,d);
  }
  assert(pressed>20&&pressed<position.count*.45,'pressure too diffuse');
  assert(depth>.045&&depth<.07,'icing compression out of range');
  assert(normal.array.some((v,i)=>Math.abs(v-smooth[i])>.025),'frozen reflection');
  at(2.63);
  assert.deepEqual(position.array,rest);
  assert.deepEqual(normal.array,smooth);
  at(runtime);at(1.48);
  assert.deepEqual(position.array,rest);
  assert.deepEqual(normal.array,smooth);
  assert(piece.visible&&!filling.visible,'skip, undo and replay');
});

function tineCrossings(mesh){
  const ray=new Raycaster();
  return fork.rails.filter((rail,k)=>{
    const v=fork.localToWorld(fork.railPoint(new Vector3(),k,0));
    for(let i=1;i<rail.length;i++){
      const end=fork.localToWorld(fork.railPoint(new Vector3(),k,i));
      ray.set(v,end.clone().sub(v).normalize());
      ray.far=v.distanceTo(end);
      if(ray.intersectObject(mesh,false).length)return true;
      v.copy(end);
    }
    return false;
  }).length;
}
test('all four tines enter the parcel without piercing the rest of the cherry',()=>{
  at(1.6);
  assert.equal(tineCrossings(patch),0);
  at(1.762);
  const first=tineCrossings(patch);
  assert(first>0&&first<4,'the points enter one after another');
  for(const t of [1.89,1.98,2.04,2.138,2.58,2.87,3.4,3.702]){
    at(t);
    assert.equal(tineCrossings(patch),4,'lost the bite at '+t);
    assert.equal(tineCrossings(shell)+tineCrossings(cream)+tineCrossings(filling),0,'pierced the core at '+t);
  }
  const relative=()=>fork.worldToLocal(piece.getWorldPosition(new Vector3()));
  const grip=relative();
  for(const t of [2.05,2.59,3.08,3.46]){at(t);assert(relative().distanceTo(grip)<1e-5)}
});

test('the second sweep lifts the rest without piercing the cream or the open face',()=>{
  const body=shell.parent.parent;
  const relative=()=>fork.worldToLocal(body.getWorldPosition(new Vector3()));
  at(4.946);
  assert.equal(tineCrossings(shell),0);
  const outer=shell.geometry.attributes.position.array,rest=outer.slice();
  at(5.31);
  assert(outer.some((x,i)=>Math.abs(x-rest[i])>.03),'no pressure in the second stroke');
  const grip=relative();
  for(const t of [5.12,5.31,5.469,5.69,5.93,6.16]){
    at(t);
    assert.equal(tineCrossings(shell),4,'lost the cherry at '+t);
    assert.equal(tineCrossings(cream)+tineCrossings(filling),0,'pierced the rosette at '+t);
    if(t>=5.31)assert(relative().distanceTo(grip)<1e-5);
  }
  at(6.5);
  assert.deepEqual(outer,rest);
  assert(!body.visible&&cream.parent.visible);
});

test('cream pulls away from the base of the cherry and settles before the candle rises',()=>{
  const p=new Vector3();
  function heights(mesh,world=false){
    let top=-Infinity,foot=Infinity;
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      mesh.getVertexPosition(i,p);
      if(world)p.applyMatrix4(mesh.matrixWorld);
      top=Math.max(top,p.y);
      foot=Math.min(foot,p.y);
    }
    return {top,foot};
  }
  at(5.295);
  const resting=heights(cream);
  at(5.62);
  const pulled=heights(cream);
  assert(pulled.top>resting.top+.13);
  assert.equal(pulled.foot,resting.foot);
  at(5.72);
  assert(heights(shell,true).foot>heights(cream,true).top+.1,'cherry remains embedded');
  at(6.77);
  assert.deepEqual(heights(cream),resting);
});

test('the spare candle emerges from the rosette, lights and blows out before the cut home',()=>{
  const spare=named('The spare candle'),wax=named('Twisted wax');
  const flame=named('Flame'),smoke=named('Curl of smoke');
  at(6.71);
  assert(!spare.visible);
  at(6.958);
  const early=spare.scale.clone();
  assert(spare.visible&&spare.position.y<-1.49);
  at(7.219);
  assert(spare.visible&&!flame.visible&&!smoke.visible);
  assert.deepEqual(early,spare.scale,'the wax extended instead of emerging');
  at(8.62);
  assert(flame.visible&&!smoke.visible);
  assert(spare.position.y<-.692&&spare.position.y>-1.49);
  at(blow+.224);
  assert(!flame.visible&&smoke.visible);
  at(home-.001);
  const tip=wax.localToWorld(new Vector3(0,90,0)).project(camera);
  const base=wax.localToWorld(new Vector3()).project(camera);
  assert(smoke.visible&&Math.abs(tip.x)<.001);
  assert(Math.abs((1-tip.y)/2-.24)<.022);
  assert(Math.abs((1-base.y)/2-.63)<.022);
  at(runtime);
  assert(!spare.visible&&shell.parent.parent.visible);
});

test('the match cut keeps the same wick and smoke within a pixel on every screen',()=>{
  const ordinary=new PerspectiveCamera(48,1,.005,38);
  const spare=named('The spare candle');
  for(const [w,h] of [[320,656],[390,844],[667,375],[1440,900],[2560,1080]]){
    at(home-.00001,frame(w,h));
    frameBirthday(ordinary,0,w,h,true);
    for(const v of [[0,0,0],[0,.09,0],[.006,.078,.004],[.024,.115,-.005]]){
      const end=spare.localToWorld(new Vector3(...v)).project(camera);
      const start=new Vector3(...v).add(new Vector3(-.052,.20,-.286)).project(ordinary);
      assert(Math.abs(start.x-end.x)*w<1&&Math.abs(start.y-end.y)*h<1,'candle jumped on '+w);
    }
  }
});

test('the cherry stays in shot and the bite passes below the mouth before being consumed',()=>{
  const v=new Vector3();
  function bounds(mesh){
    const p=mesh.geometry.attributes.position;
    const a={left:Infinity,right:-Infinity,top:-Infinity,bottom:Infinity};
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).project(camera);
      a.left=Math.min(a.left,v.x);a.right=Math.max(a.right,v.x);
      a.bottom=Math.min(a.bottom,v.y);a.top=Math.max(a.top,v.y);
    }
    return a;
  }
  for(const [w,h] of [[320,656],[390,844],[430,932],[667,375],[1024,768],[1440,900],[2560,1080]]){
    const size=frame(w,h);
    at(2.879,size);
    const a=bounds(cream),b=bounds(patch);
    assert(a.left>-1&&b.right<1,'piece clipped at width '+w);
    at(3.89,size);
    assert(bounds(patch).top<-1,'cake disappeared on screen at width '+w);
    at(5.75,size);
    const lifted=bounds(shell),stem=bounds(named('Stem'));
    assert(lifted.right<1&&lifted.left>-1&&stem.top<1,'second scoop clipped at '+w);
    at(6.235,size);
    assert(bounds(shell).top<-1&&bounds(named('Stem')).top<-1,'second bite still visible at '+w);
    at(runtime,size);
    assert(!fork.parent.visible&&!piece.visible);
    assert(filling.visible);
  }
});
