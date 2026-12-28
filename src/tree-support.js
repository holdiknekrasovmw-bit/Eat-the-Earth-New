// Wide cuts trim a street or a hillside in one pass. Keep crowns attached
// to their own stems, even where two canopies occupy exactly the same box.
import {Box3,Group,Mesh,Vector3} from 'three/webgpu';
import {fieldUnit,onEarth} from './earth-space.js';
import {maskSpans,worldGeometry} from './crust.js';
import {subset} from './support.js';
import {releaseCut} from './cut-lifetime.js';

const cell=x=>Math.floor(x/32);
const key=(x,z)=>x*4096+z;
const directions=Array.from({length:10},(_,i)=>[Math.cos(i*Math.PI/5),Math.sin(i*Math.PI/5)]);

// Probe complete cross sections below the first forks. A graze or an
// overhead trim doesn't release a tree. Opposing cuts can finish the job.
function severed(t,tool,older){
  const {base:a,top:b,radius}=t;
  const {min,max}=tool.box;
  if(a.y>max.y||b.y<min.y)return false;
  // The terrain cutter removes whole runs deep inside a giant scoop.
  // Only the boundary can leave an exposed crown. Use the same broad
  // margin as the terrain pass, padded for the height and spread.
  if(tool.r>60){
    const d=tool.distance(a.x,a.y,a.z);
    if(Math.abs(d)>tool.r*.12+t.height*2.5)return false;
  }
  const inside=(c,x,y,z)=>c.distance(x,y,z)<-.017*c.r;
  function through(x,y,z,r){
    let hit=inside(tool,x,y,z);
    if(!hit&&!older.some(c=>inside(c,x,y,z)))return false;
    for(const [dx,dz] of directions){
      const u=x+r*dx,v=z+r*dz;
      if(inside(tool,u,y,v)){hit=true;continue}
      if(!older.some(c=>inside(c,u,y,v)))return false;
    }
    return hit;
  }
  for(let i=0;i<=5;i++){
    const s=i/5,x=a.x+s*(b.x-a.x),y=a.y+s*(b.y-a.y),z=a.z+s*(b.z-a.z);
    if(x+radius<min.x||x-radius>max.x||z+radius<min.z||z-radius>max.z||y<min.y||y>max.y)continue;
    if(through(x,y,z,radius*(i?1-.17*s:1.3)))return true;
  }
  return false;
}

export function treeIndex(objects,shells){
  const grid=new Map(),trees=[],town=new Map(),bounds=new Box3();
  function insert(base,top,radius,height,tag){
    const t={base,top,radius,height,tag,id:trees.length+1,parts:[]};
    bounds.expandByPoint(base).expandByPoint(top);
    const bin=key(cell(base.x),cell(base.z));
    if(!grid.has(bin))grid.set(bin,[]);
    grid.get(bin).push(t);trees.push(t);
    return t;
  }
  for(const f of [...objects,...shells]){
    const spans=[];
    function register(t,start,end){
      spans.push(start,end,t.id);
      t.parts.push({f,start,end});
    }
    if(Array.isArray(f.o.regions))for(const {start,end,tag} of f.o.regions){
      if(tag.kind!=='tree'||!tag.arbor)continue;
      let t=town.get(tag);
      if(!t){
        const path=tag.arbor.arms[0].path;
        const base=new Vector3().setFromMatrixPosition(tag.frame);
        const y=tag.h*(tag.type==='pine'?.15:.22);
        const n=path.findIndex(p=>p[1]>=y);
        const a=path[n-1],b=path[n];
        const top=new Vector3().fromArray(a).lerp(new Vector3().fromArray(b),(y-a[1])/(b[1]-a[1])).applyMatrix4(tag.frame);
        const scale=tag.frame.getMaxScaleOnAxis();
        t=insert(base,top,path[1][3]*scale,tag.h*scale,tag);
        town.set(tag,t);tag.treeId=t.id;
      }
      register(t,start,end);
    }
    const rows=f.o.treeRows;
    if(rows)for(let i=0;i<rows.length;i+=9){
      const x=rows[i+2],y=rows[i+3],z=rows[i+4],h=rows[i+5];
      const top=onEarth(x+rows[i+6]*.22,y+h*.22,z+rows[i+7]*.22);
      register(insert(onEarth(x,y,z),top,fieldUnit*rows[i+8],fieldUnit*h),rows[i],rows[i+1]);
    }
    if(spans.length)f.treeRanges=Uint32Array.from(spans);
  }
  bounds.expandByScalar(4);
  const forestBox=bounds.clone().expandByScalar(48);
  function affected(tool,older){
    if(!trees.length||!tool.box.intersectsBox(bounds))return;
    if(tool.r>1040&&tool.boxSide?.(forestBox,.017*tool.r))return;
    const {min,max}=tool.box;
    let found;
    function check(t){
      // Small street cuts use the articulated tree. Orchard and forest
      // trunks live in the landscape regardless of utensil size.
      if(t.tag&&tool.r<=.94||t.gone||t.tag?.uprooted||t.parts.every(p=>p.f.consumed))return;
      if(severed(t,tool,older))(found??=new Map()).set(t.id,t);
    }
    if(tool.r>500)for(const t of trees)check(t);
    else for(let u=cell(min.x-4);u<=cell(max.x+4);u++)for(let v=cell(min.z-4);v<=cell(max.z+4);v++){
      const bin=grid.get(key(u,v));if(bin)for(const tree of bin)check(tree);
    }
    return found;
  }
  function reset(){
    for(const t of trees)t.gone=false;
    for(const f of [...objects,...shells])f.goneTrees=undefined;
  }
  return {affected,reset};
}

// Retire only still-visible spans. An older mask belongs to an older
// Undo entry. Merge whole runs instead of allocating an offset per leaf.
function clearStem(f,start,end,changes,fall){
  if(f.consumed||!f.o.visible)return;
  const spans=[];
  let count=0;
  for(let j=start/3;j<end/3;){
    if(f.hidden?.[j]){j++;continue}
    const first=j;
    if(!f.hidden)j=end/3;
    else while(j<end/3&&!f.hidden[j])j++;
    spans.push(first*3,j*3);count+=j-first;
  }
  if(!count)return;
  if(fall){
    const g=f.world??=worldGeometry({geometry:f.original,matrixWorld:f.o.matrixWorld});
    const ix=g.index.array,faces=new Uint32Array(count*3);
    for(let i=0,n=0;i<spans.length;i+=2){
      faces.set(ix.subarray(spans[i],spans[i+1]),n);
      n+=spans[i+1]-spans[i];
    }
    const m=new Mesh(subset(g,faces),f.o.material.userData.staticSkin||f.o.material);
    m.castShadow=m.receiveShadow=true;m.layers.enable(1);
    m.geometry.computeBoundingBox();
    fall.bounds.union(m.geometry.boundingBox);
    fall.root.add(m);
  }
  maskSpans(f,spans,count,changes);
}

// New and old edges carry the same tree number through repeated splits.
// Keep other trees, paving and the lower filling even on a shared edge.
function clearPatch(patch,trees,changes){
  for(let j=patch.children.length-1;j>=0;j--){
    const m=patch.children[j],g=m.geometry;
    const whole=trees.has(m.sheet?.treeId);
    const owner=g.attributes.twig?.array;
    if(!whole&&(!owner||!m.tile&&!m.sheet?.treeRanges))continue;
    const ix=g.index.array;
    let left;
    if(!whole)for(let i=0;i<ix.length;i+=3){
      if(trees.has(-owner[ix[i]])||trees.has(-owner[ix[i+1]])||trees.has(-owner[ix[i+2]])){
        left??=Array.from(ix.subarray(0,i));
      }else if(left)left.push(ix[i],ix[i+1],ix[i+2]);
    }
    if(!whole&&!left)continue;
    if(left?.length){
      m.geometry=subset(g,left);g.dispose();
      changes.push(()=>{m.geometry.dispose();m.geometry=g});
    }else{
      patch.remove(m);releaseCut(m);
      changes.push(()=>{patch.add(m);patch.children.splice(j,0,patch.children.pop())});
    }
  }
}

export function dropTrees(trees,index,patch,changes,loose,replay,tool){
  const area=new Box3();
  for(const t of trees.values()){
    t.gone=true;
    const tag=t.tag,old=tag?.largeCut;
    if(tag)tag.largeCut=true;
    const fall=!replay&&loose.length<6&&tool.r<60?{root:new Group(),bounds:new Box3(),landing:t.base.y}:null;
    for(const {f,start,end} of t.parts){
      (f.goneTrees??=new Set()).add(t.id);
      if(!tag?.rigs)clearStem(f,start,end,changes,fall);
    }
    area.expandByPoint(t.base).expandByPoint(t.top);
    if(fall&&!fall.bounds.isEmpty()){
      fall.center=fall.bounds.getCenter(new Vector3());
      fall.size=fall.bounds.getSize(new Vector3());
      loose.push(fall);
    }
    changes.push(()=>{
      if(fall)fall.cancelled=true;
      t.gone=false;
      if(tag)tag.largeCut=old;
      for(const {f} of t.parts)f.goneTrees.delete(t.id);
    });
  }
  clearPatch(patch,trees,changes);
  area.expandByScalar(40);
  for(const b of index.blocks)if(b.bounds.intersectsBox(area))
    for(const c of b.items)if(c.patch?.cutBounds.intersectsBox(area))clearPatch(c.patch,trees,changes);
}
