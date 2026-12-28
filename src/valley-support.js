// Each authored landmark shares a terrain draw. Only inspect structures
// within this stroke, and use their original world-space index ranges.
import {Box3,Mesh,Group} from 'three/webgpu';
import {V} from './lib.js';
import {maskLayer} from './crust.js';
import {structureBounds} from './topography.js';
import {subset} from './support.js';

function ranges(f){
  return f.o.landmarks.map(({start,end,tag})=>{
    const box=structureBounds(f,start,end);
    const base=Math.max(box.min.y,tag.frame.elements[13]);
    return {box,base,start,end,g:f.world,f};
  });
}
export function nearStructures(fields,tool){
  let near;
  for(const f of fields)if(f.o.landmarks&&!f.consumed){
    for(const r of f.structures??=ranges(f)){
      if(!r.box.intersectsBox(tool.box)||tool.box.max.y<=r.base)continue;
      (near??=[]).push(r);
    }
  }
  return near;
}

// A gap must run through the whole landmark, including the replacement
// triangles and cut faces of earlier scoops. A window never qualifies.
function gap(r,tool,index,patch){
  const {g,box,base,start,end,f}=r;
  const cap=f.freeHeights?.find(q=>q[0]===start)?.[2]??box.max.y;
  const bottom=Math.max(base,tool.box.min.y),top=Math.min(cap,tool.box.max.y);
  if(top-bottom<.005)return;
  const n=64,step=(top-bottom)/n;
  const solid=new Int32Array(n+1),original=new Int32Array(n+1);
  let highest=base;
  function add(from,to,bins){
    if(bins===solid)highest=Math.max(highest,to);
    const a=Math.max(0,Math.floor((from-bottom)/step)),b=Math.min(n,1+Math.floor((to-bottom)/step));
    if(b>a){bins[a]++;bins[b]--}
  }
  const a=g.attributes.position.array,ix=g.index.array;
  for(let i=start;i<end;i+=3){
    const x=a[3*ix[i]+1],y=a[3*ix[i+1]+1],z=a[3*ix[i+2]+1];
    const lo=Math.min(x,y,z),hi=Math.max(x,y,z);
    add(lo,hi,original);
    if(!f.hidden[i/3])add(lo,hi,solid);
  }
  // One untouched wall or strut is enough. Most strokes end here, so
  // repeatedly scooping one wall need not scan any earlier excavations.
  let live=0;
  for(let j=0;j<n;j++){
    live+=solid[j];
    if(!live)break;
    if(j===n-1)return;
  }
  const layers=[];
  function inspect(p){
    for(const m of p.children){
      if(m.sheet!==f&&!m.tile)continue;
      const geo=m.geometry;
      if(!geo.boundingBox)geo.computeBoundingBox();
      if(!geo.boundingBox.intersectsBox(box))continue;
      layers.push(m);
      faceRanges(geo,box,(_,lo,hi)=>add(lo,hi,solid));
    }
  }
  inspect(patch);
  for(const block of index.blocks)if(block.bounds.intersectsBox(box))
    for(const c of block.items)if(c.patch?.cutBounds.intersectsBox(box))inspect(c.patch);
  let occupied=0,was=0;
  for(let j=0;j<n;j++){
    occupied+=solid[j];was+=original[j];
    const plane=bottom+step*(j+.5);
    if(!occupied&&was>0&&plane<highest-step)return {plane,layers};
  }
}
function faceRanges(geo,{min,max},visit){
  const ix=geo.index.array,a=geo.attributes.position.array;
  for(let i=0;i<ix.length;i+=3){
    const j=3*ix[i],k=3*ix[i+1],l=3*ix[i+2];
    const x=(a[j]+a[k]+a[l])/3,z=(a[j+2]+a[k+2]+a[l+2])/3;
    if(x<min.x||x>max.x||z<min.z||z>max.z)continue;
    const low=Math.min(a[j+1],a[k+1],a[l+1]),high=Math.max(a[j+1],a[k+1],a[l+1]);
    if(low<=max.y&&high>=min.y)visit(i,low,high);
  }
}
export function releaseStructures(structures,index,tool,patch,changes,replay){
  const loose=[];
  for(const r of structures){
    const {g,f,box,start,end,base}=r;
    if(!f.hidden||f.consumed)continue;
    const split=gap(r,tool,index,patch);
    if(!split)continue;
    const {plane,layers}=split;
    const piece={root:new Group(),bounds:new Box3(),landing:base};
    function release(mesh,geo,faces){
      if(replay||!faces.length)return;
      const shard=new Mesh(subset(geo,faces),mesh.material);
      shard.geometry.computeBoundingBox();
      piece.bounds.union(shard.geometry.boundingBox);
      shard.receiveShadow=shard.castShadow=true;shard.layers.enable(1);
      piece.root.add(shard);
    }
    const a=g.attributes.position.array,ix=g.index.array,faces=[],hide=[];
    for(let i=start;i<end;i+=3){
      if(f.hidden[i/3])continue;
      if(a[3*ix[i]+1]>plane){
        hide.push(i);faces.push(ix[i],ix[i+1],ix[i+2]);
      }else piece.landing=Math.max(piece.landing,a[3*ix[i]+1],a[3*ix[i+1]+1],a[3*ix[i+2]+1]);
    }
    release(f.o,g,faces);
    if(hide.length)maskLayer(f,hide,changes);
    for(const m of layers){
      const geo=m.geometry,index=geo.index.array,parent=m.parent;
      const take=[],keep=[];
      let j=0;
      faceRanges(geo,box,(i,low,high)=>{
        if(low<plane){piece.landing=Math.max(piece.landing,high);return}
        while(j<i)keep.push(index[j++]);
        take.push(index[i],index[i+1],index[i+2]);j=i+3;
      });
      if(!take.length)continue;
      while(j<index.length)keep.push(index[j++]);
      release(m,geo,take);
      if(keep.length)m.geometry=subset(geo,keep);
      else parent.remove(m);
      geo.dispose();
      changes.push(()=>{
        if(keep.length)m.geometry.dispose();else parent.add(m);
        m.geometry=geo;
      });
    }
    const old=f.freeHeights;
    f.freeHeights=[...(old||[]).filter(q=>q[0]!==start),[start,end,plane]];
    changes.push(()=>{f.freeHeights=old;piece.cancelled=true});
    if(!piece.bounds.isEmpty()){
      piece.center=piece.bounds.getCenter(V());piece.size=piece.bounds.getSize(V());
      loose.push(piece);
    }
  }
  return loose;
}
