import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,SphereGeometry,Group,Mesh} from 'three/webgpu';
import {V,rng} from '../src/lib.js';
import {spoon} from '../src/tear.js';
import {scoopRadius} from '../src/portions.js';
import {previousSide,requestCut} from '../src/terrain-cut.js';
import {center,R} from '../src/earth-space.js';
import {edgeOf,prepareFooting,cutShell} from '../src/topography.js';
import {roadways,groundMaterials} from '../src/paving.js';
import {gravity,rapierReady} from '../src/gravity.js';
import {Streetscape} from '../src/plan.js';

// Stroke 3997 of the 60 Hz playthrough. Its edge grazed the starting
// neighborhood. The entire lane was inside the older 11.8% safety band.
function lateShovel(){
  const p=V(2665861.250830448,-859024.5838138731,-1760741.4585767423);
  const n=V(.4196172405006639,.8648173865431102,-.27570320891740285);
  const up=V(-.7881912561308042,.19566899153297593,-.5834965205649584);
  const stroke={press:.6769677846903311,cant:-.30244207447874094,rake:.703970297028086,
    unit:3346492.2701425296,biteScale:68365996.46200787,tool:'ember',form:'spade',plunge:1.6};
  return spoon(p,n,up,stroke.biteScale*scoopRadius,167241763,true,1,stroke,'blueberry',[
    [.7810578549620193,.6244586673288546,.364,3360934669],
    [.8605050633215432,.5094418867721687,.45499999999999996,2341349419],
    [.8648433677744468,.5020417803495572,.45499999999999996,3788863198]
  ]);
}

test('a continental shovel bite can clear small local holes without copying their geometry',()=>{
  const tool=lateShovel(),bounds=new Box3(V(-60,-.5,-90),V(60,33,90));
  assert(Math.abs(tool.distance(0,0,0)+9457.745124027153)<.001);
  assert.equal(tool.boxSide(bounds,.05),-1);
  assert.equal(tool.boxSide(bounds,.017*tool.r),1);
  assert.equal(previousSide(tool,bounds,.017*tool.r,true),1);
  const empty={street:[],props:[],outer:[],roof:[],tool};
  const rand=rng(3997);
  const previous=Array.from({length:4000},(_,i)=>{
    const box=new Box3().setFromCenterAndSize(V(rand.range(-60,60),-1,rand.range(-90,90)),V(.4,.3,.5));
    const geometry={boundingBox:box};
    return {bounds:box,tool:{r:.5},patch:{children:[{id:i,geometry},{id:i+4000,geometry,sheet:true}]}};
  });
  const work=requestCut({...empty,previous},new Set());
  assert.equal(work.interiors.length,4000);
  assert(work.interiors.every((v,i)=>v.id===i&&v.whole&&!v.geometry));
});

test('the small-mesh bounds never bypass a crossing on a rough rim or inside an overlap',()=>{
  const rand=rng(2305);
  const dir=()=>V(rand()-.5,rand()-.5,rand()-.5).normalize();
  let inside=0,outside=0,unknown=0;
  for(const form of [undefined,'knife','spoon','honey','carve','grip','slab','ladle','spade',
    'mint','cherry','plum','tongs','scoop','tide','ember']){
    for(let i=0;i<8;i++){
      const r=rand.range(1200,3200000),n=dir(),up=dir(),p=dir().multiplyScalar(6371000);
      const stroke={form,unit:r/1.1,biteScale:r/scoopRadius,plunge:rand.range(1,4),
        cant:rand.range(-1,1),rake:rand(),press:rand(),twist:rand.range(-1,1),held:rand()>.5};
      if(i%2)stroke.stance=[...dir().toArray(),rand.range(.1,1.4)*r,rand()];
      const t=spoon(p,n,up,r,rand.int(1,3000000),true,1,stroke,rand.pick(['vanilla','roll','velvet']));
      for(let j=0;j<86;j++){
        const direction=dir(),s=t.shell(...direction.toArray(),V());
        const seam=j%3===0?.017*t.r:0;
        const h=t.r*10**rand.range(-7,-2.45);
        const size=V(h,h*rand(),h*rand());
        if(j%4!==0)s.addScaledVector(dir(),rand.range(.00001,.05)*t.r);
        const box=new Box3().setFromCenterAndSize(s,size);
        const side=t.boxSide(box,seam);
        if(!side){unknown++;continue}
        if(side<0)inside++;else outside++;
        for(let k=0;k<9;k++){
          const q=k===8?s:V(k&1?box.max.x:box.min.x,k&2?box.max.y:box.min.y,k&4?box.max.z:box.min.z);
          assert((t.distance(q.x,q.y,q.z)+seam)*side>0);
        }
      }
    }
  }
  assert(inside>1500&&outside>1500&&unknown>1500);
});

test('a closed scoop preserves the exact fallen object for Undo without rebuilding hidden surfaces',()=>{
  const tool=lateShovel(),seam=.017*tool.r;
  const inset={...tool,seam,closed:true,distance:(...a)=>tool.distance(...a)+seam};
  function trial(position,fast){
    const root=new Group(),part=new Group(),mesh=new Mesh(new SphereGeometry(.85,20,16));
    root.add(part);part.add(mesh);part.rotation.y=.43;part.position.set(.5,1.5,0);
    root.position.copy(position);
    const rig={root,group:[{root:part}]},rigs=new Set([rig]),changes=[];
    const physics={rigs,freeze(m){
      assert.equal(m,rig);assert(rigs.delete(rig));
      return ()=>rigs.add(rig);
    }};
    const frames=[];
    const make=(g,material,f)=>{frames.push(f?'out':'in');g.dispose();return {}};
    cutShell([],[],fast?inset:{...inset,boxSide:null},make,changes,physics);
    const taken=!rigs.has(rig);
    for(const restore of changes.reverse())restore();
    assert(rigs.has(rig));assert(root.position.equals(position));
    assert.equal(root.children[0].children[0],mesh);
    mesh.geometry.dispose();mesh.material.dispose();
    return {taken,frames};
  }
  // The world origin lies under the unpadded stroke but outside its
  // padded shell. The blade's center is entirely inside both.
  assert.deepEqual(trial(V(),true),{taken:false,frames:[]});
  assert.deepEqual(trial(V(),false),{taken:false,frames:[]});
  assert.deepEqual(trial(tool.o,true),{taken:true,frames:[]});
  assert.deepEqual(trial(tool.o,false),{taken:true,frames:['in']});
});

test('cached footing selects the same landing triangles after trimming and undo',()=>{
  const rand=rng(644);
  const dir=()=>V(rand()-.5,rand()-.5,rand()-.5).normalize();
  const cells=[],base=[];
  for(let i=0;i<18;i++){
    const p=dir().multiplyScalar(R*rand.range(.74,.89)).add(center);
    const geometry=new SphereGeometry(R*rand.range(.00001,.068),i<15?12:58,i<15?9:56);
    geometry.translate(p.x,p.y,p.z);
    const m={tile:true,visible:true,geometry};
    if(i%2){delete m.tile;m.earthLayer='terrain';m.sheet={}}
    const tile={patch:{children:[m]},tool:{r:1}};
    cells.push(tile);
    base.push({geometry,visible:true});
    prepareFooting(m);
  }
  const data=base.at(-1).geometry,original=data.index.array.slice();
  const modify=()=>{data.index.needsUpdate=true};
  function compare(){
    for(const finish of [true,false])for(let j=0;j<7;j++){
      const up=dir();
      // Compare the cached paths on patches with the direct evaluation
      // used on the original landscape. Both see the same triangles.
      const a=edgeOf([],cells,up,finish),b=edgeOf(base,[],up,finish);
      assert(a&&b&&a.equals(b));
    }
  }
  compare();
  data.index.array.fill(0);modify();compare();
  data.index.array.set(original);modify();compare();
  data.translate(20000,-45000,210000);compare();
  for(const m of base)m.geometry.dispose();
});

test('a landing among growing bites skips smaller patches and preserves the first equal score',()=>{
  const cells=[],solids=[];
  for(let i=0;i<100;i++){
    const r=1+i*i;
    const geometry=new SphereGeometry(r,16,14);
    geometry.translate(0,R+center.y,0);
    const m={tile:true,visible:true,geometry};
    cells.push({patch:{children:[m]},tool:{r}});
    solids.push({visible:true,geometry});prepareFooting(m);
  }
  const up=V(0,1,0);
  const expected=edgeOf(solids,[],up,false);
  let probes=0;
  for(const {geometry:g} of solids){
    const p=g.attributes.position,read=p.getX;
    p.getX=function(i){probes++;return read.call(this,i)};
  }
  assert(edgeOf([],cells,up,false).equals(expected));
  assert(probes>0&&probes<solids.at(-1).geometry.index.count*3);
  for(const {geometry:g} of solids)g.dispose();

  const twin=x=>{
    const geometry=new SphereGeometry(1000,12,10);
    geometry.translate(x,R+center.y,0);
    return {tile:true,visible:true,geometry};
  };
  const left=twin(-1800),right=twin(1800);
  // Mirror the actual buffer to enforce exactly equal areas and angles.
  const pos=left.geometry.attributes.position;
  const copy=right.geometry.attributes.position;
  for(let i=0;i<pos.count;i++)copy.setXYZ(i,-pos.getX(i),pos.getY(i),-pos.getZ(i));
  for(const [first,last] of [[left,right],[right,left]]){
    const picked=edgeOf([], [{patch:{children:[first,last]}}],up,false);
    const one=edgeOf([first],[],up,false);
    assert(picked.equals(one));
  }
  left.geometry.dispose();right.geometry.dispose();
});

test('all 1,007 shapes of a fallen tree share one floor tile at the edge of town',async()=>{
  await rapierReady;
  const map=new Streetscape({id:'planet',index:0}),root=new Group();
  let samples=0,cut=false;
  map.drop=()=>{samples++;return cut ? .27 : 0};
  const lights={sun:{shadow:{}}},p=gravity({map,scene:new Group(),lights,tags:[]});
  try{
    // The street ends at -90 m, halfway through the [-92, -88] tile.
    // Repeated contacts there used to remove and wake the same support
    // for each part of the tree, preventing the body from sleeping.
    const pos=V(-2.37,.2,-89.51);
    const region=new Box3().setFromCenterAndSize(pos,V(.18,.2,.14));
    const body={isSleeping:()=>false,linvel:()=>V(),translation:()=>root.position,
      rotation:()=>root.quaternion};
    const shapes=Array.from({length:1007},()=>({world:region.clone()}));
    p.rigs.add({body,root,shapes});
    const start=p.w.colliders.len();
    p.update(0);
    assert.equal(samples,64);
    assert.equal(p.w.colliders.len(),start+1);
    p.update(0);
    assert.equal(samples,64);
    cut=true;
    const undo=p.undermine(pos.x,pos.z,{r:.23,max:.32,box:region});
    assert.equal(samples,64+64**2);
    p.update(0);
    assert.equal(samples,64+64**2);
    cut=false;undo();p.update(0);
    assert.equal(samples,64+2*64**2);
    assert.equal(p.w.colliders.len(),start+1);
  }finally{p.w.free()}
});

test('a spoon on the corner never has to cut a triangle stretching across the street',()=>{
  const street=new Group(),a=V(),b=V();
  roadways(street,groundMaterials({road:null,pavement:null,turf:null,bark:null}));
  street.updateMatrixWorld(true);
  let count=0;
  street.traverse(m=>{
    // The original subgrade is divided into a fine grid in edibleGround.
    if(!m.isMesh||m.name==='Subgrade')return;
    const {position}=m.geometry.attributes,indices=m.geometry.index.array;
    let longest=0;
    for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
      a.fromBufferAttribute(position,indices[i+j]).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(position,indices[i+(j+1)%3]).applyMatrix4(m.matrixWorld);
      longest=Math.max(longest,a.distanceTo(b));
    }
    count++;
    assert(longest<2,(m.name||'curb')+' spans '+longest+' m in a single triangle');
  });
  assert(count>=16);
});
