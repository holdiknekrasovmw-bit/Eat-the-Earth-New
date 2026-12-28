import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {spoon} from '../src/tear.js';
import {lining,split,hollow} from '../src/scoop.js';
import {stock} from '../src/stock.js';
import {measure} from '../src/serving.js';
import {encodePage,decodePage} from '../src/bite-log.js';
import {shape} from '../src/transfer.js';
import {findPurchase,indexPurchase,prefit,sponge} from '../src/sponge.js';
import {stageCuts} from '../src/stage.js';
import {bending} from '../src/impression.js';
import {actions} from '../src/fork.js';
import {bearingSurface,cradle,readPlate,fitCradle} from '../src/cradle.js';

const normal=V(0,0,1),up=V(0,1,0),solid=(x,y,z)=>-z;
const near=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,a+' vs '+b);
const press={body:1,biteScale:1,press:.778,cant:.03,rake:.628,unit:1};
const profiles=[
  ['dessert',[-1,30,16,22]],['mint',[7,1,21,6]],['cherry',[2,9,18,7]],
  ['honey',[-4,-12,22,3]],['plum',[-15,26,23,20]],['tongs',[0,4,16,12]],
  ['scoop',[6,-23,14,64]],['tide',[5,5,12,13]],['ember',[6,-19,18,25]]
];
const cut=(stroke,seed=1509210611)=>spoon(V(),normal,up,.0445*stroke.biteScale,seed,false,1,stroke,'velvet');

test('a deeper leading edge releases more cake and the old starter cut stays unchanged',()=>{
  const old=cut(press);
  near(measure(old,solid),205.8410506330724);
  const sample=old.shell(.6,0,-.8,V());
  near(sample.distanceTo(V(.0232985153697994,.005249910462739558,-.03525338140300353)),0);
  const flat=cut({...press,edge:[-.001,.03,.016,.022]});
  const amount=measure(flat,solid);
  assert(amount>65&&amount<120);
  assert(flat.o.y>old.o.y);
  const large={...press,body:150,biteScale:240,unit:150};
  near(measure(cut({...large,edge:[.01,.005,.02,.012]}),solid),measure(cut(large),solid));
  for(const [tool,mm] of profiles){
    const edge=mm.map(m=>m*.001),stroke={...press,tool,form:actions[tool].form,edge};
    const tap=cut(stroke),deep=cut({...stroke,edge:[edge[0],edge[1],edge[2]*1.3,edge[3]]});
    const hold=cut({...stroke,held:true});
    const narrow=cut({...stroke,edge:[edge[0],edge[1],edge[2],edge[3]*.65]});
    const volume=measure(tap,solid);
    assert(tap.depth<deep.depth,tool);
    assert(volume<measure(deep,solid),tool);
    assert(volume<measure(hold,solid),tool);
    assert(volume>measure(narrow,solid),tool);
    near(measure(tap,(x,y,z)=>tap.distance(x,y,z)),0);
    const saved=decodePage(encodePage([{params:tap.params}],'storage'));
    const recovered=shape(decodePage(encodePage(saved,'wire'))[0].params);
    near(measure(recovered,solid),volume);
    for(let i=0;i<96;i++){
      const d=V(Math.cos(i*.853),Math.sin(i*.754),Math.cos(i*.391)).normalize();
      const v=tap.shell(d.x,d.y,d.z,V());
      near(v.distanceTo(recovered.shell(d.x,d.y,d.z,V())),0,1e-9);
      near(tap.distance(v.x,v.y,v.z),0);
    }
  }
});

test('the carried face and its hollow share a rim, material coordinates and opposite normals',()=>{
  const cutout=cut({...press,edge:[-.001,.03,.016,.022]});
  const {peel,cavity}=lining(cutout,solid,.0254);
  // Raised crumbs are individual decorations appended after the common base.
  const first=peel.attributes.position,second=cavity.attributes.position;
  let matched=0;
  for(let i=0;i<Math.min(first.count,second.count);i++){
    const p=V().fromBufferAttribute(first,i);
    if(p.distanceToSquared(V().fromBufferAttribute(second,i))>1e-15)break;
    const a=peel.attributes,b=cavity.attributes;
    near(a.uv.getX(i),b.uv.getX(i));near(a.uv.getY(i),b.uv.getY(i));
    near(V().fromBufferAttribute(a.normal,i).add(V().fromBufferAttribute(b.normal,i)).length(),0);
    matched++;
  }
  assert(matched>1500);
  // Both sides of the exterior split use the same intersection vertices.
  const plate=new T.PlaneGeometry(.34,.36);
  plate.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(12).fill(1),3));
  const {take,rest}=split(plate,cutout,false,true);
  const edge=new Set();
  let border=0;
  for(const g of [take,rest]){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const point=V().fromBufferAttribute(p,i);
      if(point.z!==0){
        assert(point.z<0); // Turned coating stays below its intact surface.
        if(g===take)border++;
        continue;
      }
      if(Math.abs(cutout.distance(point.x,point.y,point.z))>1e-5)continue;
      const key=point.toArray().join(',');
      if(g===take)edge.add(key);else edge.delete(key);
    }
    if(g===take)assert(edge.size>150);
  }
  assert.equal(edge.size,0);
  assert(border>150);
  for(const g of [take,rest,plate,peel,cavity])g.dispose();
});

test('changes in utensil and player size do not shift cream bands between adjacent cuts',()=>{
  function block(){
    const g=new T.BoxGeometry(.58,.58,.29).translate(0,0,-.145);
    g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));
    const root=new T.Group();
    root.add(new T.Mesh(g));
    const bounds=new T.Box3().setFromObject(root);
    const p={bounds,size:bounds.getSize(V()),root,key:'velvet',cuts:[],fixed:true,
      tag:{kind:'car',name:'Side panel',units:1,volumeScale:1}};
    p.form=stock(p);p.ids=p.form.ids;
    return p;
  }
  const filling={filling:true};
  for(const first of [press,{...press,edge:[-.001,.03,.016,.022]}]){
    const {parts,bit}=hollow(block(),V(),normal,up,3,filling,first);
    const next={...press,body:2.14,biteScale:2.36,tool:'cherry',form:actions.cherry.form,edge:[.002,.009,.018,.007]};
    const {bit:piece}=hollow(parts[0],V(.068,.01,0),normal,up,7,filling,next);
    near(bit.step,piece.step);
    const layers=piece.root.children.filter(m=>m.material.filling);
    assert(layers.length>=2);
    for(const m of layers){
      const uv=m.geometry.attributes.uv;
      for(let i=0;i<uv.count;i++)near(uv.getX(i),1/bit.step,1e-5);
    }
  }
});

test('an unsupported ribbon bends over a real blade while its centre stays in contact',()=>{
  const blade=new T.BoxGeometry(.022,.078,.003);
  blade.computeBoundingBox();
  const tool=new T.Group();
  tool.item={id:'mint'};
  tool.add(new T.Mesh(blade));
  const top=bearingSurface(tool,(x,y)=>Math.abs(x)<=.011&&Math.abs(y)<=.039?{height:.0015}:null);
  near(top.overhang(0,0),0);
  near(top.overhang(.029,0),.018,.0011);
  assert(top.overhang(.049,0)>top.overhang(.029,0));
  assert.equal(top(.049,0,true),-1);
  const g=new T.BoxGeometry(.094,.024,.023,18,4,2),root=new T.Group(),lift=new T.Group();
  root.add(new T.Mesh(g));lift.add(root);tool.add(lift);
  const bit={root,key:'velvet',step:.0254,amount:1,tool:cut({...press,edge:[.007,.001,.021,.006]})};
  const q=new T.Quaternion(),scale=V(1,1,1),world=new T.Matrix4(),seat=V();
  const tracks=[-.009,-.003,.003,.009].map(x=>Array.from({length:13},(_,i)=>V(x,.002*i-.019,.0015)));
  const face=V(.112,-.409,.914).normalize();
  const support=cradle('mint',bit,.0445,face,seat,q,scale,tracks,top);
  const copy=readPlate(structuredClone(top.samples));
  const edge={id:'mint',radius:.0445,face:face.toArray(),prongs:tracks.map(t=>t.map(p=>p.toArray())),
    seat:[0,0,-.021],rotation:q.toArray(),scale:scale.toArray()};
  assert.equal(prefit(bit,edge,copy),null);
  const recovered=prefit(bit,{...edge,retry:[[0,0,-.019],seat.toArray(),[.004,0,0]]},copy);
  assert.deepEqual(recovered.seat,seat.toArray());
  assert.deepEqual(recovered.tray.seating,support.seating);
  const packed=structuredClone(fitCradle('mint',bit,.0445,face,seat,q,scale,tracks,copy));
  const prepared=cradle('mint',bit,.0445,face,seat,q,scale,tracks,top,packed);
  for(const field of ['end','offset','seating','drape'])assert.deepEqual(prepared[field],support[field]);
  assert(support);
  support.apply(lift,.4,0);
  const flex=sponge(bit,seat,q,scale,true,tracks,tracks.map(()=>true),{position:V(),rotation:q,scale});
  const b={age:.4,sliceTime:0,chew:0,radius:.0445,cradle:support,reaction:{broken:false},meal:{begin:()=>false}};
  const from=g.attributes.position.clone();
  flex(1/60,b,tool,world);
  lift.updateMatrix();
  let sag=0,hits=0;
  for(let i=0;i<from.count;i++){
    const a=V().fromBufferAttribute(from,i).applyMatrix4(lift.matrix);
    const v=V().fromBufferAttribute(g.attributes.position,i).applyMatrix4(lift.matrix);
    const metal=top(v.x,v.y,true);
    if(metal>-.5){
      assert(v.z>=metal-1e-7);
      if(v.z<metal+1e-6)hits++;
    }
    sag=Math.max(sag,a.z-v.z);
  }
  assert(hits>6);
  assert(sag>.003&&sag<.008);
  for(const mesh of [tool.children[0],root.children[0]]){mesh.geometry.dispose();mesh.material.dispose()}
});

test('predicted tine contacts are verified against live positions, coverage and pose',()=>{
  const root=new T.Group(),g=new T.PlaneGeometry(.08,.06,60,60),mesh=new T.Mesh(g);
  root.add(mesh);
  const bit={root,step:.0254,amount:.64,key:'velvet',tool:cut({...press,edge:[.005,.024,.015,.022]})};
  const q=new T.Quaternion(),scale=V(-1,1,1);
  const rails=[-.033,-.014,.014,.033].map(x=>[V(x,.002,.017),V(x,.002,-.017)]);
  const frame={seat:[0,0,0],rotation:q.toArray(),scale:scale.toArray(),prongs:rails.map(line=>line.map(p=>p.toArray()))};
  const {contacts}=structuredClone(prefit(bit,frame));
  const attr=g.attributes.position,read=attr.getX;
  let reads=0;
  attr.getX=function(i){reads++;return read.call(this,i)};
  const live=(seat=V())=>findPurchase(bit,seat,q,scale,rails,contacts);
  assert.deepEqual(live(),[true,true,true,true]);
  assert.equal(reads,3*rails.length);
  for(const x of [.003,.018,.067,.18]){
    const seat=V(x,0,0);
    assert.deepEqual(live(seat),findPurchase(bit,seat,q,scale,rails));
  }
  mesh.material.sprig={w:1,h:1,bits:new Uint8Array([0])};
  assert.deepEqual(live(),[false,false,false,false]);
  mesh.material.sprig=null;
  g.translate(0,0,.05);
  assert.deepEqual(live(),[false,false,false,false]);
  g.dispose();mesh.material.dispose();
});

test('a missed rail skips old cuts, but still catches moved faces and a shifted grip',()=>{
  const root=new T.Group(),q=new T.Quaternion(),scale=V(-1,1,1);
  for(let i=0;i<17;i++)root.add(new T.Mesh(new T.PlaneGeometry(.04,.04,36,36).translate(i*.1,0,0)));
  const bit={root,step:.0254,amount:.64,key:'velvet',tool:cut(press)};
  const rails=[0,-.046].map(x=>[V(x,0,.01),V(x,0,-.01)]);
  const grip=structuredClone(prefit(bit,{seat:[0,0,0],rotation:q.toArray(),scale:scale.toArray(),
    prongs:rails.map(row=>row.map(p=>p.toArray()))}));
  const query=(seat=V())=>findPurchase(bit,seat,q,scale,rails,grip.contacts);
  const second=root.children[1].geometry.attributes.position;
  let reads=0;
  const original=second.getX;
  second.getX=function(i){reads++;return original.call(this,i)};
  assert.deepEqual(query(),[true,false]);
  assert(reads>1000);
  reads=0;indexPurchase(bit,grip);
  assert.deepEqual(query(),[true,false]);
  assert.equal(reads,0);
  assert.deepEqual(query(V(.055,0,0)),[false,true]);
  root.children[1].geometry.translate(-.054,0,0);
  assert.deepEqual(query(),[true,true]);
  for(const m of root.children){m.geometry.dispose();m.material.dispose()}
});

test('late heavy cuts have a bounded upload window that resets when cancelled',()=>{
  const stage=stageCuts(new T.Scene(),{scene:new T.Scene()});
  const root=new T.Group(),active={bit:{rig:true},result:{bit:{root},parts:[]}};
  assert.equal(stage.preparing(active),false);
  for(let i=0;i<32;i++)root.add(new T.Mesh(new T.PlaneGeometry(1,1,49,49)));
  for(let i=0;i<4;i++){
    assert(stage.preparing(active));
    stage.step(active);stage.clear();
  }
  assert.equal(stage.preparing(active),false);
  stage.discard();
  assert.equal(stage.preparing({}),false);
  assert.equal(root.parent,null);
  for(const mesh of root.children)mesh.material.dispose();
});

test('a lifted stack of old cut surfaces keeps the same lighting with worker preparation',()=>{
  const root=new T.Group(),q=new T.Quaternion(),scale=V(1,1,1);
  for(let i=0;i<18;i++){
    const g=new T.PlaneGeometry(.06,.055,32,32);
    // Some of the previously exposed filling faces the other way.
    if(i%2)for(let k=0;k<g.index.count;k+=3){
      const ix=g.index.array,t=ix[k+1];ix[k+1]=ix[k+2];ix[k+2]=t;
    }
    root.add(new T.Mesh(g));
  }
  const bit={root,step:.0254,amount:.64,key:'velvet',tool:cut(press)};
  const grip=structuredClone(prefit(bit,{seat:[0,0,0],rotation:q.toArray(),scale:scale.toArray(),
    prongs:[[[0,0,.016],[0,0,-.016]]]}));
  const staged=stageCuts(new T.Scene(),{scene:new T.Scene()});
  const result={bit,parts:[],grip},active={bit:{rig:true},result};
  staged.step(active);staged.done();
  for(const [i,mesh] of root.children.entries()){
    const g=mesh.geometry,control=g.clone(),fresh=bending(control);
    assert(grip.data[i].flat?.length===g.attributes.normal.array.length);
    assert.equal(!!grip.data[i].oriented,!!(i%2));
    const cached=result.preparedLighting.get(mesh)(g);
    for(const strength of [.75,.13,0]){
      for(const a of [g,control])a.attributes.position.setZ(33,.014*strength);
      fresh(strength);cached(strength);
      assert.deepEqual(g.attributes.normal.array,control.attributes.normal.array);
    }
    assert.deepEqual(g.index.array,control.index.array);
    g.dispose();control.dispose();mesh.material.dispose();
  }
});

test('the initial pressure mark is continuous and precomputed grip weights match the local solve',()=>{
  function trace(cache){
    const root=new T.Group(),grip=new T.Group(),g=new T.PlaneGeometry(.06,.055,9,9);
    const mesh=new T.Mesh(g);root.add(mesh);grip.add(root);
    const blade=cut({...press,edge:[.005,.024,.015,.022]});
    const bit={root,step:.0254,amount:.64,key:'velvet',tool:blade};
    const q=new T.Quaternion(),scale=V(1,1,1),world=new T.Matrix4();
    const rails=[[V(0,0,.016),V(0,0,-.016)]];
    const frame={seat:[0,0,0],rotation:q.toArray(),scale:scale.toArray(),prongs:rails.map(line=>line.map(p=>p.toArray()))};
    const fit=cache?structuredClone(prefit(bit,frame)):null;
    const mark={frame:world,field:{offset:(p,out)=>out.set(0,0,-.003)}};
    if(cache){
      const staged=stageCuts(new T.Scene(),{scene:new T.Scene()});
      const result={bit,parts:[]},active={bit:{rig:true},result};
      staged.step(active);staged.clear();staged.step(active);staged.done();
      mark.lighting=result.preparedLighting;
      assert.equal(typeof mark.lighting.get(mesh)(g),'function');
    }
    const flex=sponge(bit,V(),q,scale,false,rails,[true],{position:V(),rotation:q,scale},fit,null,mark);
    if(cache)assert.equal(mark.lighting.get(mesh)(g),null,'a previous bend must invalidate the staged slopes');
    const b={age:0,sliceTime:0,chew:0,radius:.0445,reaction:{broken:false},meal:{begin:()=>false}};
    const result=[];
    for(let i=0;i<20;i++){
      b.age=i/90;grip.position.z=.00019*i*i;
      flex(1/90,b,grip,world);
      flex.shade();
      const p=g.attributes.position;
      if(!i)for(let j=0;j<p.count;j++)near(p.getZ(j),-.003);
      result.push([b.reaction.torn,...p.array,...g.attributes.normal.array]);
    }
    assert(b.reaction.broken&&b.reaction.torn>.999);
    g.dispose();mesh.material.dispose();
    return result;
  }
  assert.deepEqual(trace(false),trace(true));
});
