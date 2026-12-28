// Position along a particular piece of wood. The integral part of
// station / 32 names one sweep, the rest interpolates between its rings.
// All the leaves and flowers on one shoot carry the same attachment.
import * as T from 'three/webgpu';
import {V,clamp} from './lib.js';

const stride=32;
function closest(path,x,y,z){
  let station=0,d=Infinity;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    const u=x-a[0],v=y-a[1],w=z-a[2];
    const t=clamp((u*dx+v*dy+w*dz)/(dx*dx+dy*dy+dz*dz),0,1);
    const q=(u-dx*t)**2+(v-dy*t)**2+(w-dz*t)**2;
    if(q<d){station=i-1+t;d=q}
  }
  return station;
}
export function markBranches(mesh,{arms,crowns}){
  const g=mesh.geometry,twig=new Float32Array(g.attributes.position.count);
  if(mesh.name==='Painted trunks'){
    // Every sweep starts with a cap, then four vertices per side
    // between consecutive rings, and a final cap.
    for(const [i,{start,n,path}] of arms.entries()){
      let k=start;
      const a=i*stride;
      twig.fill(a,k,k+n);k+=n;
      for(let j=1;j<path.length;j++)for(let side=0;side<n;side++){
        twig[k++]=a+j-1;twig[k++]=a+j-1;
        twig[k++]=a+j;twig[k++]=a+j;
      }
      twig.fill(a+path.length-1,k,k+n);
    }
  }else{
    const field=['Painted boughs','Summer leaves','Sculpted foliage'].indexOf(mesh.name);
    if(field<0)return;
    let begin=0;
    for(const {arm,at,ends} of crowns){
      const {path}=arms[arm];
      const anchor=at?closest(path,...at):path.length-1;
      twig.fill(arm*stride+anchor,begin,ends[field]);
      begin=ends[field];
    }
  }
  g.setAttribute('twig',new T.BufferAttribute(twig,1));
}

// A hole at the centre of a branch is not a break. Check the rim and
// the interior of each section against the union of cuts, including cuts
// from the back. Only examine spans near the utensil.
function gaps({path,n,rings},tools){
  const start=V(),end=V(),box=new T.Box3(),centre=V();
  const p=V(),prev=V(),q=V();
  const stops=[];
  let open=null,last=0;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i];
    start.fromArray(a);end.fromArray(b);
    box.makeEmpty().expandByPoint(start).expandByPoint(end).expandByScalar(1.08*Math.max(a[3],b[3]));
    const cuts=tools.filter(c=>box.intersectsBox(c.box));
    if(!cuts.length){close();continue}
    const removed=(x,y,z)=>{
      for(const c of cuts)if(c.distance(x,y,z)<0)return true;
      return false;
    };
    const steps=Math.ceil(start.distanceTo(end)/.011);
    for(let j=0;j<=steps;j++){
      const t=j/steps;
      centre.lerpVectors(start,end,t);
      const {x,y,z}=centre;
      let severed=removed(x,y,z);
      // Measure along the actual irregular, tapered polygon. A circular
      // proxy leaves invisible bridges at the flat sides of thin forks.
      if(severed)for(let k=-1;k<n;k++){
        const offset=3*((i-1)*n+(k<0?n-1:k));
        p.fromArray(rings,offset).lerp(q.fromArray(rings,offset+3*n),t);
        if(k>=0&&(!removed(p.x,p.y,p.z)||
          !removed((p.x+prev.x)*.5,(p.y+prev.y)*.5,(p.z+prev.z)*.5)||
          !removed((p.x+x)*.5,(p.y+y)*.5,(p.z+z)*.5))){
          severed=false;break;
        }
        prev.copy(p);
      }
      if(severed){
        last=i-1+t;
        open??=last;
      }else close();
    }
  }
  close();
  return stops;
  function close(){
    if(open===null)return;
    // The narrow tip is buried inside the edible crown. Cutting into
    // that tip alone must not unpin all the leaves around it.
    const n=path.length;
    const remaining=(n-1-open)*V().fromArray(path[n-2]).distanceTo(V().fromArray(path[n-1]));
    if(last<n-1||remaining>.23)stops.push((open+last)*.5);
    open=null;
  }
}

// Give collision cells an address along a real limb. This lookup is
// needed only when something breaks. Rendered leaves always use their
// precise attachment above, including those inside a neighbouring crown.
const addresses=new WeakMap();
function armCells(form,arms){
  let data=addresses.get(form);
  if(data)return data;
  data=new Float32Array(form.count);
  const {xyz}=form;
  // Project many cells onto the same set of branch segments. Keep
  // their displacements and squared lengths in sweep order so matching
  // endpoints still choose exactly the original support.
  const lines=[];
  for(let k=0;k<arms.length;k++){
    const path=arms[k].path;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
      lines.push(a[0],a[1],a[2],dx,dy,dz,dx*dx+dy*dy+dz*dz,k*stride+i-1);
    }
  }
  for(let j=0;j<form.ids.length;j++){
    const id=form.ids[j],x=xyz[3*id],y=xyz[3*id+1],z=xyz[3*id+2];
    let best=Infinity;
    for(let i=0;i<lines.length;i+=8){
      const u=x-lines[i],v=y-lines[i+1],w=z-lines[i+2];
      const dx=lines[i+3],dy=lines[i+4],dz=lines[i+5];
      const t=clamp((u*dx+v*dy+w*dz)/lines[i+6],0,1);
      const d=(u-dx*t)**2+(v-dy*t)**2+(w-dz*t)**2;
      if(d<best){best=d;data[id]=lines[i+7]+t}
    }
  }
  addresses.set(form,data);
  return data;
}

export function branchGroups(part,tool,live){
  const {arms}=part.tag.arbor;
  const zones=[],tools=[tool,...part.cuts];
  const at=(k,t)=>{
    const q=zones[k];let i=0;
    while(i<q.stops.length&&q.stops[i]<t)i++;
    return q.parts[i];
  };
  const lookup=s=>at(Math.floor(s/stride),s%stride);
  const root={ids:[],fixed:part.fixed};
  let broken=false;
  for(let i=0;i<arms.length;i++){
    const {path,parent}=arms[i];
    const base=i?at(parent,closest(arms[parent].path,...path[0])):root;
    const stops=gaps(arms[i],tools);
    // A buried buttress can hold the stump too.
    if(path.at(-1)[1]<0&&!stops.length)base.fixed=part.fixed;
    broken||=!!stops.length;
    zones.push({stops,parts:[base,...stops.map(()=>({ids:[],fixed:false}))]});
  }
  if(!broken)return [{ids:part.ids.filter(i=>live[i]),fixed:part.fixed}];
  const cell=armCells(part.form,arms),present=new Set();
  for(const i of part.ids)if(live[i]){
    const piece=lookup(cell[i]);piece.ids.push(i);present.add(piece);
  }
  const groups=[...present].sort((a,b)=>b.ids.length-a.ids.length);
  if(!groups.length)return [];
  for(const [i,p] of groups.entries()){p.ids=Int32Array.from(p.ids);p.index=i}
  groups.atArm=s=>lookup(s).index??0;
  return groups;
}

// Fit capsules only to surviving spans. Two intersecting leaf clouds
// must not trap an otherwise free branch in a box around the canopy.
export function branchExtents(part,includeCrown){
  const limits=part.tag.arbor.arms.map(()=>[Infinity,-Infinity]),crowns=new Map(),p=V();
  for(const m of part.root.children){
    const {twig,position}=m.geometry.attributes;
    if(!twig)continue;
    if(m.name==='Painted trunks'){
      for(const station of twig.array){
        const id=Math.floor(station/stride),t=station-id*stride,range=limits[id];
        range[0]=Math.min(range[0],t);range[1]=Math.max(range[1],t);
      }
    }else if(includeCrown){
      for(let j=0;j<twig.count;j++){
        const k=Math.round(twig.array[j]*1000);
        let box=crowns.get(k);if(!box){box=new T.Box3();crowns.set(k,box)}
        box.expandByPoint(p.fromBufferAttribute(position,j));
      }
    }
  }
  return {limits,boxes:Array.from(crowns.values(),b=>[...b.min.toArray(),...b.max.toArray()])};
}
export function fitBranches(part,R,scale,add){
  const arms=part.tag.arbor.arms;
  const includeCrown=!part.fixed||part.tag.uprooted;
  const {limits,boxes}=part.branchFit||branchExtents(part,includeCrown);
  const p=V(),a=V(),b=V(),axis=V(),up=V(0,1,0);
  let count=0;
  const size=Math.abs(scale.x);
  for(let i=0;i<arms.length;i++){
    const {path}=arms[i],[start,end]=limits[i];
    for(let j=0;j<path.length-1;j++){
      const lo=Math.max(0,start-j),hi=Math.min(1,end-j);
      if(lo>=hi)continue;
      const first=path[j],last=path[j+1];
      a.fromArray(first);b.fromArray(last);axis.subVectors(b,a);
      b.copy(a).addScaledVector(axis,hi);a.addScaledVector(axis,lo);
      const width=(first[3]+(last[3]-first[3])*(lo+hi)*.5)*.89;
      const bounds=new T.Box3().expandByPoint(a).expandByPoint(b).expandByScalar(width);
      a.multiply(scale);b.multiply(scale);p.lerpVectors(a,b,.5);
      axis.subVectors(b,a);
      const radius=width*size,half=axis.length()*.5;
      // On a short shoulder a full-radius capsule extends beyond the
      // cut and pushes the crown up when both pieces first go live.
      const shape=half<=radius?R.ColliderDesc.cylinder(half,radius):R.ColliderDesc.capsule(half-radius,radius);
      shape.setRotation(new T.Quaternion().setFromUnitVectors(up,axis.normalize()))
        .setTranslation(p.x,p.y,p.z).setDensity(1.67).setRestitution(.071).setFriction(.68);
      // Needles may brush past wood from the adjacent crown while
      // timber still strikes the trunk and all ordinary colliders.
      shape.setCollisionGroups((2<<16)|0xfffb);
      add(shape,bounds);count++;
    }
  }
  if(includeCrown)for(const box of boxes){
    const bounds=new T.Box3(V().fromArray(box),V().fromArray(box,3));
    bounds.getCenter(p).multiply(scale);
    const d=bounds.getSize(a);
    // Leave the outer tips free to brush the ground. These low-density
    // contacts give the branch a soft landing rather than a rigid bounce.
    const radius=Math.max(.014,Math.min(d.x,d.y,d.z)*.43)*size;
    add(R.ColliderDesc.ball(radius).setTranslation(p.x,p.y,p.z)
      .setDensity(.011).setFriction(.79).setRestitution(.014).setCollisionGroups((4<<16)|0xfff9),bounds);
    count++;
  }
  return count;
}
