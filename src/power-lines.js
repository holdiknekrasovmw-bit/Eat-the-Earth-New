import {releaseCut} from './cut-lifetime.js';
// Keep the original sweep in recipe space. Only lines whose mounts
// change need a separate skin, and every ring remains a cuttable target.
import * as T from 'three/webgpu';
import {V,clamp} from './lib.js';
import {carve,hideSource} from './carve.js';
import {disposePayload} from './scoop.js';

const dt=1/90;

// Find the piece which still owns an insulator. Cutting the bottom of
// the pole leaves its top moving, while eating the insulator frees it.
function anchor({tag,local,point}){
  if(!tag)return null;
  if(!tag.rigs)return tag.largeCut?null:{point};
  const reach=tag.kind==='house'?.48:.19;
  let best=reach*reach,owner;
  const q=V();
  for(const rig of tag.rigs)for(const part of rig.group){
    if(part.bounds.distanceToPoint(local)>reach)continue;
    if(part.cuts.some(c=>c.distance(local.x,local.y,local.z)<-.018))continue;
    for(const id of part.ids){
      const d=q.fromArray(part.form.xyz,id*3).distanceToSquared(local);
      if(d<best){best=d;owner=rig}
    }
  }
  if(!owner)return null;
  return owner.fixed?{point}:{local,rig:owner};
}

function projection(axis,v){
  let best=Infinity,s=0;
  const line=new T.Line3(),p=V();
  for(let i=0;i<axis.length-1;i++){
    line.set(axis[i],axis[i+1]);
    const t=line.closestPointToPointParameter(v,true);
    const d=line.at(t,p).distanceToSquared(v);
    if(d<best){s=i+t;best=d}
  }
  return s;
}
function at(axis,s){
  const j=Math.min(axis.length-2,Math.floor(s));
  return V().lerpVectors(axis[j],axis[j+1],s-j);
}
// Earlier sweeps were measured from the whole block, not a pole. Re-seat
// an old contact only when it misses the current cable by clear daylight.
// The saved event and the coordinates of new bites remain untouched.
export function restoreWireContact(cord,point,normal){
  const axis=cord.axis.map(p=>V(...p)),center=at(axis,projection(axis,point));
  const gap=point.distanceTo(center);
  if(gap<cord.radius+.025||gap>2.6)return;
  // The cross streets moved in height and Z. Their X stations survived.
  for(let i=1;i<axis.length;i++){
    const a=axis[i-1],b=axis[i];
    if(a.x===b.x)continue;
    const t=(point.x-a.x)/(b.x-a.x);
    if(t>=0&&t<=1){center.lerpVectors(a,b,t);break}
  }
  point.copy(center).addScaledVector(V(...normal).normalize(),cord.radius*.91);
}
function chain(part,line,old,ground){
  const {tag}=part,{axis}=line,last=axis.length-1;
  const root=new T.Group(),skin=new T.Group(),meshes=[];
  root.add(part.root);skin.name='Loose utility line';
  const rig={tag,group:[part],root,skin,fixed:true,aim,attach,snapshot,step,draw};
  part.skin=skin;part.rig=rig;
  const p=V(),q=V(),v=V();
  let lo=last,hi=0;
  for(const original of part.root.children){
    const mesh=original.clone(false);
    mesh.portion=part;
    mesh.geometry=original.geometry.clone();
    const src=original.geometry.attributes,dst=mesh.geometry.attributes;
    dst.position.setUsage(T.DynamicDrawUsage);dst.normal.setUsage(T.DynamicDrawUsage);
    const refs=[];
    for(let j=0;j<src.position.count;j++){
      const s=projection(axis,p.fromBufferAttribute(src.position,j));
      refs.push({s,offset:p.clone().sub(at(axis,s))});
      lo=Math.min(lo,s);hi=Math.max(hi,s);
    }
    meshes.push({mesh,src,dst,refs});skin.add(mesh);
  }
  // Preserve the two torn ends and all uncut ring positions between.
  const start=lo<.0001,end=hi>last-.0001;
  if(start)lo=0;if(end)hi=last;
  const marks=[lo];
  for(let i=Math.floor(lo)+1;i<hi-.0001;i++)if(i-lo>.0001)marks.push(i);
  marks.push(hi);
  const rest=marks.map(s=>at(axis,s));
  const n=marks.length-1;
  const here=rest.map(x=>x.clone().applyMatrix4(tag.frame));
  const prev=here.map(x=>x.clone());
  if(old){
    for(let i=0;i<=n;i++){
      let j=0;
      while(j+2<old.marks.length&&old.marks[j+1]<marks[i])j++;
      const f=clamp((marks[i]-old.marks[j])/Math.max(1e-8,old.marks[j+1]-old.marks[j]),0,1);
      here[i].lerpVectors(old.here[j],old.here[j+1],f);
      prev[i].lerpVectors(old.prev[j],old.prev[j+1],f);
    }
  }
  const links=rest.slice(1).map((b,j)=>{
    const dir=b.clone().sub(rest[j]);
    return {dir:dir.clone().normalize(),len:dir.length(),turn:new T.Quaternion()};
  });
  const length=links.reduce((sum,l)=>sum+l.len,0);
  for(const {refs} of meshes)for(const r of refs){
    let j=0;
    while(j+1<n&&marks[j+1]<r.s)j++;
    r.j=j;r.t=(r.s-marks[j])/Math.max(1e-8,marks[j+1]-marks[j]);
  }
  function snapshot(){
    return {part,marks,here:here.map(p=>p.clone()),prev:prev.map(p=>p.clone()),released:[...released]};
  }
  let a,b,contact=0,fraction=0,still=0;
  const released=old?.released?.slice()||[false,false];
  function attach(){
    a=start&&!released[0]&&anchor(line.ends[0]);
    b=end&&!released[1]&&anchor(line.ends[1]);still=0;
  }
  function pin(i,anchor){
    if(!anchor)return;
    if(anchor.rig)here[i].copy(anchor.local).applyMatrix4(anchor.rig.root.matrixWorld);
    else here[i].copy(anchor.point);
  }
  function step(){
    if(a?.rig&&!a.rig.tag.rigs?.has(a.rig)||b?.rig&&!b.rig.tag.rigs?.has(b.rig))attach();
    if(still>40&&(!a?.rig||a.rig.body.isSleeping())&&(!b?.rig||b.rig.body.isSleeping()))return false;
    let speed=0;
    for(let i=0;i<=n;i++){
      const h=here[i];
      v.subVectors(h,prev[i]);prev[i].copy(h);
      if(i===0&&a||i===n&&b)continue;
      h.addScaledVector(v,.993);h.y-=9.81*dt*dt;
      speed=Math.max(speed,v.lengthSq());
    }
    pin(0,a);pin(n,b);
    // A wire that runs out of slack pulls free of the falling crossarm.
    if(a&&b&&here[0].distanceTo(here[n])>length*1.026){
      if(a.rig){a=null;released[0]=true}
      else if(b.rig){b=null;released[1]=true}
    }
    for(let k=0;k<12;k++){
      for(let j=0;j<n;j++){
        const i=k%2?n-j-1:j,h=here[i],g=here[i+1];
        v.subVectors(g,h);
        const d=v.length(),x=i||!a?1:0,y=i+1<n||!b?1:0;
        // A loose span can pull, never push. Enforcing length under
        // compression makes the resting cable buckle up off the turf.
        if(d<=links[i].len||!(x+y))continue;
        v.multiplyScalar((d-links[i].len)/((x+y)*d));
        if(x)h.add(v);if(y)g.sub(v);
      }
    }
    for(let i=0;i<=n;i++){
      const h=here[i],s=prev[i];
      if(i===0&&a||i===n&&b){speed=Math.max(speed,h.distanceToSquared(s));continue}
      const floor=ground(h.x,h.z)+tag.cord.radius;
      if(h.y<=floor){h.y=floor;s.lerp(h,.47);s.y=floor}
    }
    still=speed<1e-7?still+1:0;
    return true;
  }
  // Expose the local frame of the ring under the tool. The saved stroke
  // stays in the original span's coordinates, independent of frame rate.
  function pose(){
    root.quaternion.copy(links[contact].turn);
    root.position.lerpVectors(here[contact],here[contact+1],fraction)
      .sub(p.lerpVectors(rest[contact],rest[contact+1],fraction).applyQuaternion(root.quaternion));
    root.updateMatrixWorld(true);
  }
  function aim(point){
    const s=projection(here,point);
    contact=Math.min(n-1,Math.floor(s));fraction=s-contact;pose();
  }
  function draw(){
    for(let i=0;i<n;i++){
      const l=links[i];
      l.turn.setFromUnitVectors(l.dir,p.subVectors(here[i+1],here[i]).normalize());
    }
    pose();
    for(const {mesh,src,dst,refs} of meshes){
      for(let i=0;i<refs.length;i++){
        const {j,t,offset}=refs[i],rot=links[j].turn;
        p.lerpVectors(here[j],here[j+1],t).add(q.copy(offset).applyQuaternion(rot));
        dst.position.setXYZ(i,p.x,p.y,p.z);
        q.fromBufferAttribute(src.normal,i).applyQuaternion(rot);
        dst.normal.setXYZ(i,q.x,q.y,q.z);
      }
      dst.position.needsUpdate=dst.normal.needsUpdate=true;
      mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
    }
  }
  attach();draw();
  return rig;
}

export function powerLines(scene,tags,rigs,map){
  const supports=tags.filter(t=>t.kind==='pole'||t.kind==='house');
  const lookup=new Map(),network=new Map(),active=new Set(),touched=new Set();
  for(const tag of tags)if(tag.cord){
    const axis=tag.cord.axis.map(v=>V(...v)),line={tag,axis};
    network.set(tag,line);
    line.ends=[axis[0],axis.at(-1)].map(v=>{
      const point=v.clone().applyMatrix4(tag.frame);
      let target,best=Infinity;
      for(const pole of supports){
        const p=pole.frame.elements,d=Math.hypot(p[12]-point.x,p[14]-point.z);
        if(d<best&&d<(pole.kind==='pole'?1.5:9)){target=pole;best=d}
      }
      if(!target)return {};
      if(!lookup.has(target))lookup.set(target,new Set());
      lookup.get(target).add(line);
      return {tag:target,point,local:point.clone().applyMatrix4(target.frame.clone().invert())};
    });
  }
  const ground=(x,z)=>map.outskirtsGrade&&Math.abs(x)>map.halfX?map.outskirtsGrade(x,z):map.floor(x,z);
  function add(part,old){
    const tag=part.tag;
    if(!tag.rigs){touched.add(tag);tag.rigs=new Set();hideSource(tag,true)}
    const rig=chain(part,network.get(tag),old,ground);
    tag.rigs.add(rig);rigs.add(rig);active.add(rig);scene.add(rig.skin);
  }
  function remove(rig){
    active.delete(rig);rigs.delete(rig);rig.tag.rigs.delete(rig);
    rig.skin.removeFromParent();
    for(const m of rig.skin.children)releaseCut(m);
    const part=rig.group[0];
    part.root.removeFromParent();part.rig=null;part.skin=null;
  }
  function resetTag(tag){
    for(const r of [...tag.rigs])remove(r);
    tag.rigs=null;hideSource(tag,false);touched.delete(tag);
  }
  function remember(tag){
    const saved=tag.rigs&&[...tag.rigs].map(r=>r.snapshot());
    return ()=>{
      if(!saved){resetTag(tag);return}
      for(const r of [...tag.rigs])remove(r);
      for(const s of saved)add(s.part,s);
    };
  }
  function follow(support){
    const undo=[];
    for(const line of lookup.get(support)||[]){
      const tag=line.tag;
      if(tag.largeCut)continue;
      if(!tag.rigs){
        if(line.ends.every(e=>anchor(e)?.point))continue;
        undo.push(remember(tag));
        carve(tag,true);add(tag.parts[0]);
      }else{
        undo.push(remember(tag));
        for(const r of tag.rigs)r.attach();
      }
    }
    return ()=>{for(const restore of undo)restore()};
  }
  function cut(source,result){
    const {bit,parts,loose}=result,tag=source.tag,old=source.rig;
    const matrix=old?.root.matrixWorld||tag.frame;
    const state={position:V(),rotation:new T.Quaternion(),scale:V()};
    matrix.decompose(state.position,state.rotation,state.scale);
    const center=bit.center.clone().applyMatrix4(matrix);
    const restore=remember(tag),snapshot=old?.snapshot();
    if(old)remove(old);
    else{tag.rigs=new Set();touched.add(tag);hideSource(tag,true)}
    for(const part of parts){
      add(part,snapshot);
      // Only the flexible clone is drawn. Retire any staged rigid copy.
      for(const mesh of part.root.children)releaseCut(mesh);
    }
    // The rigid rim brush cannot follow a flexible span. Let the cream
    // sample the matching vertices of each live skin during the pull.
    return {bit,loose,center,state,edges:[],wireEnds:parts,release:()=>disposePayload(bit),undo:restore};
  }
  function freeze(rig){
    const s=rig.snapshot();remove(rig);return ()=>add(s.part,s);
  }
  function excavate(tool){
    const restore=[];
    for(const tag of lookup.keys()){
      if(!tag.largeCut&&!tag.rigs)continue;
      const {min,max}=tool.box,[x,,z]=tag.frame.elements.slice(12);
      const pad=tag.kind==='pole'?1.5:12;
      if(x<min.x-pad||x>max.x+pad||z<min.z-pad||z>max.z+pad)continue;
      restore.push(follow(tag));
    }
    return ()=>{for(const f of restore.reverse())f()};
  }
  let time=0;
  function update(elapsed){
    if(!active.size)return;
    time+=Math.min(.09,elapsed);
    const n=Math.floor(time/dt);time-=dt*n;
    if(!n)return;
    for(const r of active){
      let changed=false;
      for(let i=0;i<n;i++)changed=r.step()||changed;
      if(changed)r.draw();
    }
  }
  function reset(){for(const t of touched)resetTag(t);time=0}
  return {follow,cut,freeze,excavate,update,reset};
}
