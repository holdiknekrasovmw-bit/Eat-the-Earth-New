import {releaseCut} from './cut-lifetime.js';
import * as T from 'three/webgpu';
import {V,clamp,fade} from './lib.js';
import {nearTriangles} from './ray-sections.js';
import {bindCrumb} from './recipes.js';
import {restoredIndex} from './serving.js';
import {printSize,samplePrint,resolvePrint} from './pressure.js';

const indexBudget=48500,minBudget=2100,patchLimit=7,reboundLimit=.154;
// A single impression can try three resolutions before it fits. Reuse the
// scratch vertices and indices across those attempts and subsequent bites.
// refine() is synchronous. Only the final attributes and masks escape it.
// Leave room for one sibling triangle per level when recursion unwinds.
const maxDepth=30,capacity=indexBudget+3*(maxDepth+1);
const vertices=[],indices=new Uint16Array(capacity);
const sourceIndices=new Uint32Array(indexBudget+2),sourceOffsets=new Uint32Array(Math.ceil(indexBudget/3));
const sourceVertices=new Uint16Array(65536);
function pointAt(i){return vertices[i]??={p:V(),i:-1,a:0,b:0}}

// A painted panel may be only two triangles across. Refine just the faces
// under the tool, including shared edges, so they can compress before the
// break. No replacement texture or screen projection is involved.
function refine(g,ball,first,last,budget){
  const pos=g.attributes.position,ix=g.index.array;
  // Most panels have 16-bit source indices. Reuse a dense lookup for
  // those and keep a sparse map for much larger terrain batches.
  const edges=new Map(),roots=pos.count>sourceVertices.length?new Map():null;
  let vertexCount=0,indexCount=0,sourceCount=0;
  const triangle=new T.Triangle(),point=V();
  const {center}=ball;
  let radius=ball.radius,radius2=radius*radius,limit;
  function node(i){
    const seen=roots?roots.get(i):sourceVertices[i];
    if(seen)return seen-1;
    const v=vertexCount++;
    const entry=pointAt(v);
    entry.i=i;entry.p.fromBufferAttribute(pos,i);
    if(roots)roots.set(i,v+1);else sourceVertices[i]=v+1;
    return v;
  }
  function mid(i,j){
    const key=i<j?i*65536+j:j*65536+i;
    let v=edges.get(key);
    if(v!==undefined)return v;
    v=vertexCount++;
    const entry=pointAt(v);
    entry.i=-1;entry.a=i;entry.b=j;entry.p.copy(vertices[i].p).lerp(vertices[j].p,.5);
    edges.set(key,v);
    return v;
  }
  // Split the longest edge. The footprint shrinks with a small nibble.
  function split(i,j,k,depth){
    if(depth<maxDepth&&indexCount<budget){
      const a=vertices[i].p,b=vertices[j].p,c=vertices[k].p;
      const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ca=c.distanceToSquared(a);
      const d2=Math.max(ab,bc,ca);
      if(d2>limit*limit){
        if(a.distanceToSquared(center)<radius2||b.distanceToSquared(center)<radius2||
           c.distanceToSquared(center)<radius2||
           triangle.set(a,b,c).closestPointToPoint(center,point).distanceToSquared(center)<radius2){
          let u=i,v=j,w=k;
          if(bc>ab&&bc>=ca){u=j;v=k;w=i}
          else if(ca>ab&&ca>bc){u=k;v=i;w=j}
          const h=mid(u,v);
          split(u,h,w,depth+1);split(h,v,w,depth+1);return;
        }
      }
    }
    indices[indexCount++]=i;indices[indexCount++]=j;indices[indexCount++]=k;
  }
  function collect(lo,hi){
    if(sourceCount>=budget)return;
    for(let i=lo;i<hi;i+=3){
      const a=ix[i],b=ix[i+1],c=ix[i+2];
      if(a===b||a===c||b===c)continue;
      // One vertex inside the pressure sphere proves intersection.
      // Still test the full face when all three lie outside.
      if(triangle.a.fromBufferAttribute(pos,a).distanceToSquared(center)>radius2&&
         triangle.b.fromBufferAttribute(pos,b).distanceToSquared(center)>radius2&&
         triangle.c.fromBufferAttribute(pos,c).distanceToSquared(center)>radius2&&
         triangle.closestPointToPoint(center,point).distanceToSquared(center)>radius2)continue;
      sourceOffsets[sourceCount/3]=i;
      sourceIndices[sourceCount++]=a;sourceIndices[sourceCount++]=b;sourceIndices[sourceCount++]=c;
      if(sourceCount>=budget)break;
    }
  }
  // Keep every triangle that meets the pressure field. When the bare
  // hillside already has more faces than we can bend, concentrate on
  // the steel and feather the edge of the smaller patch into the rest.
  for(let i=0;i<5;i++){
    sourceCount=0;
    nearTriangles(g,i?new T.Sphere(center,radius):ball,first,last,collect);
    if(sourceCount<budget)break;
    radius*=.57;radius2=radius*radius;
  }
  if(!sourceCount||sourceCount>=budget)return null;
  // Only the successful query needs an independent undo mask.
  const offsets=sourceOffsets.slice(0,sourceCount/3),original=sourceIndices.slice(0,sourceCount);
  // Planks have long bevels and a second face close behind the first.
  // If subdivision gets too expensive, lower the sampling rate for
  // the entire patch so the shared edges on either side still agree.
  for(const resolution of [13,7,0]){
    if(!roots)sourceVertices.fill(0,0,pos.count);
    limit=resolution?radius/resolution:Infinity;
    for(let i=0;i<original.length;i+=3){
      split(node(original[i]),node(original[i+1]),node(original[i+2]),0);
      // Remaining faces need at least their original three indices.
      if(indexCount+original.length-i-3>=budget){indexCount=budget;break}
    }
    if(indexCount<budget)break;
    indexCount=vertexCount=0;
    edges.clear();roots?.clear();
  }
  const taper=radius===ball.radius?null:new Float32Array(vertexCount);
  if(taper)for(let i=0;i<vertexCount;i++){
    taper[i]=1-fade(.48,.99,vertices[i].p.distanceToSquared(center)/(radius*radius));
  }
  const patch=new T.BufferGeometry();
  patch.setIndex(new T.BufferAttribute(indices.slice(0,indexCount),1));
  for(const [name,attr] of Object.entries(g.attributes)){
    const n=attr.itemSize;
    const a=new attr.array.constructor(vertexCount*n);
    for(let i=0;i<vertexCount;i++){
      const v=vertices[i];
      if(v.i>=0){
        for(let j=0;j<n;j++)a[i*n+j]=attr.array[v.i*n+j];
      }else{
        for(let j=0;j<n;j++)a[i*n+j]=.5*(a[v.a*n+j]+a[v.b*n+j]);
      }
    }
    patch.setAttribute(name,new T.BufferAttribute(a,n,attr.normalized));
  }
  // Only merge adjacent mask spans. Whole terrain batches can be several
  // million indices long and must not be re-uploaded to make one dent.
  const runs=[];
  for(const i of offsets){
    const prev=runs.at(-1);
    if(prev&&i<prev.end+80)prev.end=i+3;
    else runs.push({start:i,end:i+3});
  }
  let maskedAt;
  function mask(hidden){
    if(hidden)maskedAt=g.index.version;
    for(let i=0;i<offsets.length;i++){
      const j=offsets[i];
      ix[j]=hidden?0:original[3*i];
      ix[j+1]=hidden?0:original[3*i+1];
      ix[j+2]=hidden?0:original[3*i+2];
    }
    for(const {start,end} of runs)g.index.addUpdateRange(start,end-start);
    g.index.needsUpdate=true;
    if(!hidden)restoredIndex(g,maskedAt);
  }
  return {patch,mask,taper,count:indexCount};
}

// Reorient the authored normals by the local *change* in slope. Replacing
// all of them with averaged face normals would flatten bevels and turn
// soft icing into facets as soon as the first tine touches it.
function slopes(arr,source,index,rest){
  let ix=index;
  arr.fill(0);
  for(let i=0;i<ix.length;i+=3){
    const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
    const u=source[b]-source[a],v=source[b+1]-source[a+1],w=source[b+2]-source[a+2];
    const r=source[c]-source[a],s=source[c+1]-source[a+1],t=source[c+2]-source[a+2];
    let x=v*t-w*s,y=w*r-u*t,z=u*s-v*r;
    if(rest){
      // A folded leaf draws the same vertices in opposite directions.
      // Subtracting the two areas then normalizing the rounding error
      // makes tiny motions flip the light. Orient both contributions
      // once in the rest pose, without touching the draw indices.
      const dot=x*(rest[a]+rest[b]+rest[c])+y*(rest[a+1]+rest[b+1]+rest[c+1])+
        z*(rest[a+2]+rest[b+2]+rest[c+2]);
      if((dot||x||y||z)<0){
        if(ix===index)ix=ix.slice();
        const j=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=j;
        x=-x;y=-y;z=-z;
      }
    }
    arr[a]+=x;arr[a+1]+=y;arr[a+2]+=z;
    arr[b]+=x;arr[b+1]+=y;arr[b+2]+=z;
    arr[c]+=x;arr[c+1]+=y;arr[c+2]+=z;
  }
  for(let i=0;i<arr.length;i+=3){
    const x=arr[i],y=arr[i+1],z=arr[i+2],inv=1/(Math.sqrt(x*x+y*y+z*z)||1);
    arr[i]=x*inv;arr[i+1]=y*inv;arr[i+2]=z*inv;
  }
  return ix;
}
// Only the undeformed slopes and the orientation of double-sided faces
// are shared across threads. Don't copy indices unless a face flips.
export function referenceSlopes(g,original=g.attributes.position.array){
  const normal=g.attributes.normal.array,index=g.index.array;
  const flat=new Float32Array(normal.length);
  const ix=slopes(flat,original,index,normal);
  return ix===index?{flat}:{flat,oriented:ix};
}
export function bending(g,original=g.attributes.position.array,prepared=null){
  const p=g.attributes.position,n=g.attributes.normal;
  const rest=n.array.slice(),delta=new Float32Array(rest.length);
  const {flat,oriented}=prepared||referenceSlopes(g,original),ix=oriented||g.index.array;
  n.setUsage(T.StreamDrawUsage);
  let last=0;
  return (strength=1)=>{
    if(!strength&&!last)return;
    if(strength){
      slopes(delta,p.array,ix);
      const normals=n.array;
      for(let i=0;i<flat.length;i+=3){
        let x=rest[i],y=rest[i+1],z=rest[i+2];
        const a=flat[i],b=flat[i+1],c=flat[i+2],u=delta[i],v=delta[i+1],w=delta[i+2];
        if((a||b||c)&&(u||v||w)){
          const k=x*a+y*b+z*c<0?-strength:strength;
          x+=(u-a)*k;y+=(v-b)*k;z+=(w-c)*k;
        }
        const inv=1/(Math.sqrt(x*x+y*y+z*z)||1);
        normals[i]=x*inv;normals[i+1]=y*inv;normals[i+2]=z*inv;
      }
    }else n.array.set(rest);
    n.needsUpdate=true;last=strength;
  };
}

const xyz=new T.Matrix3(),frame=new T.Matrix4(),inverse=new T.Matrix4();
const s=V(),v=V(),disp=V(),eye=V(),outer=V();

// Sample the future cut in the coordinates in which it was made. As
// the points seat, the icing creases along short stretches of this edge.
// A neighbouring bite, a shallow scrape and a deep pull all have their
// own outlines. Pending work never stalls contact or invents a stand-in.
function creaseFrame(mesh,b){
  const matrix=mesh.matrixWorld.clone();
  if(!b.cell){
    const source=b.bit.rig?.root.matrixWorld||b.bit.tag.frame;
    matrix.premultiply(inverse.copy(source).invert());
  }
  return matrix;
}
function crease(matrix,rest,tool){
  const cracks=new Float32Array(rest.length/3);
  const inv=1/tool.r;
  for(let i=0;i<rest.length;i+=3){
    s.fromArray(rest,i).applyMatrix4(matrix);
    const d=tool.distance(s.x,s.y,s.z)*inv;
    if(Math.abs(d)>.127)continue;
    s.sub(tool.o).multiplyScalar(inv);
    const x=s.dot(tool.w),y=s.dot(tool.h),z=s.dot(tool.n);
    // The coating folds along the edge leading the cut. Keep this
    // broken and directional so it never traces a full circular stamp.
    const pull=fade(-.72,.056,z)*fade(-.72,.61,y-.44*x);
    const edge=.59+.23*Math.sin(9*x+4*y)+.18*Math.cos(11*y+7*z);
    cracks[i/3]=pull*edge*(1-fade(.014,.127,Math.abs(d)));
  }
  return cracks;
}
// This part depends only on the shape of the split, including the
// little variations along the crack. The hand can keep moving.
function rimWeights(brush,rest){
  const rim=new Float32Array(rest.length/3);
  const {o,n,w,h,r}=brush;
  for(let i=0;i<rest.length;i+=3){
    s.fromArray(rest,i);
    const d=Math.abs(brush.distance(s.x,s.y,s.z))/r;
    if(d>.34)continue;
    v.copy(s).sub(o).divideScalar(r);
    const across=v.dot(w),along=v.dot(h),z=v.dot(n);
    const radius=v.lengthSq();
    const grain=.89-.13*along+.098*Math.sin(11*along-3*across)+.051*Math.cos(12*across);
    rim[i/3]=grain*(1-fade(.033,.34,d))*(1-fade(.12,.98,Math.abs(z)))*(1-fade(1.17,1.94,radius));
  }
  return rim;
}
// The outer coating around the cut has a small spring.
// Tension vanishes as the last bonds tear, leaving only the rebound.
export function rimTravel(b){
  const j=b.reaction,age=b.age-b.sliceTime;
  const pull=.666*j.offset+.0022*j.traction;
  return clamp(pull,-.0022,.0074)*(1-fade(.142,.221,age));
}

// The same strain that resists the wrist pulls the other side of the
// seam. Use the contact frame at separation, so a player looking away
// cannot drag the torn edge around. The rings follow the actual solid,
// even on vertical faces and trims. All distances below are local.
function yieldingEdge(b,rest,field,rim=rimWeights(b.bit.tool,rest),taper=null,prepared){
  const {pin,frame}=b.aim;
  const {n,w,h}=b.bit.tool;
  const imprint=resolvePrint(rest,pin,frame,field,taper,b.aim.printed&&prepared);
  if(taper)for(let i=0;i<rim.length;i++)rim[i]*=taper[i];
  const axis=n.clone().addScaledVector(h,.31+.17*b.rockY).addScaledVector(w,.16*b.rockX-.061).normalize();
  const units=1/v.copy(n).applyMatrix3(new T.Matrix3().setFromMatrix4(frame)).length();
  return position=>{
    const elapsed=b.age-b.sliceTime,j=b.reaction;
    const pull=rimTravel(b);
    const recover=1-fade(.008,.119*j.soft,elapsed);
    const {x,y,z}=axis;
    for(let i=0;i<rest.length;i+=3){
      const drag=units*pull*rim[i/3];
      position[i]=rest[i]+imprint[i]*recover+x*drag;
      position[i+1]=rest[i+1]+imprint[i+1]*recover+y*drag;
      position[i+2]=rest[i+2]+imprint[i+2]*recover+z*drag;
    }
    b.rimTravel=pull;
  };
}
function deformable(mesh){
  const g=mesh.geometry;
  // Only the outer shell dents. The exposed filling is the permanent cut
  // surface, including when it is also the target of the next bite.
  return mesh.visible&&!mesh.material.filling&&g.index?.count&&g.attributes.normal&&!mesh.isInstancedMesh&&!mesh.isSkinnedMesh&&
    !g.groups.length&&!Array.isArray(mesh.material)&&!Object.values(g.attributes).some(a=>a.isInterleavedBufferAttribute);
}
// The plan must spend the same index budget in the same order as the
// live pass. On larger cuts the crater already spans the whole view.
function rimRadius(size,b){return Math.max(size*1.154,b.radius*1.46)}
function* panels(b,rim=false){
  const owner=b.bit;
  if(rim){
    if(b.cell){
      for(const mesh of b.paving.prepared.rimPanels)yield {mesh};
    }else for(const p of b.result.parts)for(const mesh of p.root.children)yield {mesh};
  }else if(owner?.rig){
    yield {mesh:b.skin};
    for(const mesh of owner.root.children)if(mesh!==b.skin)yield {mesh};
  }else if(owner?.tag?.regions){
    for(const matched of [true,false])for(const r of owner.tag.regions){
      if(r.slot===owner.slot&&(r.mesh===b.skin)===matched)yield r;
    }
  }else yield {mesh:b.skin};
}

// Spread subdivision and the reference normals over the reach. The new
// rim is in object space even while the worker result is staged offscreen.
// Nothing is mounted or masked until the final contact has been checked.
function* planPatches(b,rim,items,rack){
  const size=printSize(b.radius);
  let ball;
  if(rim&&b.cell){
    ball=new T.Sphere(b.point.clone(),rimRadius(size,b)*b.body);
  }else if(rim){
    const pose=b.bit.rig?.root.matrixWorld||b.bit.tag.frame;
    const radius=rimRadius(size,b)*b.body*inverse.copy(pose).invert().getMaxScaleOnAxis();
    ball=new T.Sphere(b.contact.clone(),radius);
  }
  let budget=indexBudget,count=0;
  for(const {mesh:m,start=0,end=Infinity} of panels(b,rim)){
    if(!deformable(m))continue;
    const g=m.geometry;
    if(!rim){
      inverse.copy(m.matrixWorld).invert();
      ball=new T.Sphere(b.point.clone().applyMatrix4(inverse),size*1.154*b.body*inverse.getMaxScaleOnAxis());
    }
    if(g.boundingBox&&!ball.intersectsBox(g.boundingBox))continue;
    const item=refine(g,ball,start,end,budget);
    const attributes=Object.entries(g.attributes).map(([key,a])=>[key,a,a.version]);
    items.set(m,{g,ball,budget,item,start,end,attributes,index:g.index,version:g.index.version,
      from:g.drawRange.start,range:g.drawRange.count});
    if(item){
      if(rim)item.rim=rimWeights(b.cell?b.paving.tool:b.result.bit.tool,item.patch.attributes.position.array);
      item.turn=bending(item.patch);
      if(rack){
        // Submit this exact surface once during the reach. Never hide
        // a real triangle until the final contact check in piece().
        item.preview=patchMesh(m,item.patch);
        item.source=m.material;
        rack.add(item.preview);
      }
      budget-=item.count;
      if(++count>=patchLimit||budget<minBudget){yield;return}
    }
    if(item||g.index.count>18000)yield;
  }
}
function patchMesh(mesh,patch){
  const o=new T.Mesh(patch,mesh.material);
  o.name='Icing under pressure';o.frustumCulled=false;
  o.layers.mask=mesh.layers.mask;o.receiveShadow=mesh.receiveShadow;o.castShadow=mesh.castShadow;
  bindCrumb(o);
  patch.attributes.position.setUsage(T.StreamDrawUsage);
  patch.attributes.color?.setUsage(T.StreamDrawUsage);
  return o;
}
function piece(mesh,field,center,body,first,last,budget,peel,planned){
  const g=mesh.geometry;
  if(!deformable(mesh))return null;
  inverse.copy(mesh.matrixWorld).invert();
  const local=center.clone().applyMatrix4(inverse);
  const radius=peel?rimRadius(field.size,peel):field.size*1.154;
  const sphere=new T.Sphere(local,radius*body*inverse.getMaxScaleOnAxis());
  if(g.boundingBox&&!sphere.intersectsBox(g.boundingBox))return null;
  // A moving object can change its transform during the press. Keep
  // the final contact authoritative, including for mirrored meshes.
  const match=planned&&planned.g===g&&planned.budget===budget&&planned.index===g.index&&planned.version===g.index.version&&
    planned.start===first&&planned.end===last&&planned.from===g.drawRange.start&&planned.range===g.drawRange.count&&
    planned.attributes.length===Object.keys(g.attributes).length&&
    planned.attributes.every(([key,a,version])=>g.attributes[key]===a&&a.version===version)&&
    Math.abs(planned.ball.radius-sphere.radius)<1e-10&&planned.ball.center.distanceToSquared(local)<1e-20;
  const item=match?planned.item:refine(g,sphere,first,last,budget);
  if(!item)return null;
  if(match&&peel)peel.preparedFaces=(peel.preparedFaces||0)+item.count/3;
  const {patch,mask,count,taper}=item;
  const o=item.preview&&mesh.material===item.source?item.preview:patchMesh(mesh,patch);
  if(item.preview){
    // A paint change needs a fresh mesh, but the patch stays in use.
    if(item.preview!==o)releaseCut(item.preview,true);
    item.preview=null;
  }
  o.layers.mask=mesh.layers.mask;o.receiveShadow=mesh.receiveShadow;o.castShadow=mesh.castShadow;
  o.renderOrder=mesh.renderOrder;
  const p=patch.attributes.position,rest=p.array.slice(),turn=item.turn||bending(patch);
  const yieldRim=peel?yieldingEdge(peel,rest,field,item.rim,taper,item.print):null;
  const c=patch.attributes.color;
  const unpainted=!c||!mesh.material.vertexColors||c.itemSize!==3||c.normalized;
  const base=unpainted||peel?null:c.array.slice();
  let mounted=false,scored=null,cracks=null;
  function press(b,camera){
    const tool=b.result?.bit?.tool||b.paving?.tool;
    if(tool&&tool!==scored&&b.radius<.125){
      const matrix=creaseFrame(mesh,b);
      cracks=item.scored===tool&&matrix.equals(item.matrix)?item.cracks:crease(matrix,rest,tool);
      scored=tool;
    }
    frame.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
    eye.copy(b.point).applyMatrix4(camera.matrixWorldInverse);
    frame.setPosition(outer.setFromMatrixPosition(frame).sub(eye));
    xyz.setFromMatrix4(frame).invert();
    const shading=clamp(field.dent/.0065,0,1);
    const score=fade(.21,.942,b.travel);
    const position=p.array;
    for(let i=0;i<rest.length;i+=3){
      v.fromArray(rest,i).applyMatrix4(frame).multiplyScalar(1/b.body);
      const depth=field.offset(v,disp);
      const seam=cracks?Math.max(0,cracks[i/3]-.54*(1-score))*score*(1-fade(.85,1.134,v.length()/field.size)):0;
      if(seam)disp.addScaledVector(field.normal,-seam*field.dent*.384);
      const weight=taper?taper[i/3]:1;
      disp.multiplyScalar(b.body*weight).applyMatrix3(xyz);
      position[i]=rest[i]+disp.x;position[i+1]=rest[i+1]+disp.y;position[i+2]=rest[i+2]+disp.z;
      if(!unpainted){
        const factor=clamp(1-.409*shading*depth*weight-.46*seam*weight,.28,1.13);
        c.array[i]=base[i]*factor;c.array[i+1]=base[i+1]*factor;c.array[i+2]=base[i+2]*factor;
      }
    }
    if(!unpainted)c.needsUpdate=true;
  }
  return {count,show(b,camera){
    if(mesh.geometry!==g||!mesh.visible)return;
    if(yieldRim)yieldRim(p.array);
    else press(b,camera);
    p.needsUpdate=true;turn(.9);
    // The rim waits on a rack far below the world. The cut ground doesn't
    // work out its places again in every frame, so place the rim here.
    mesh.add(o);o.updateWorldMatrix(false,true);
    mask(true);mounted=true;
  },hide(){
    if(!mounted)return;
    o.removeFromParent();mask(false);mounted=false;
  },dispose(){releaseCut(o)}};
}

// Only replace geometry during the render itself. Hit testing, workers,
// collision, save replay and undo always see the original solid, even if
// a frame is interrupted while the user is pushing on a moving target.
export function impression(camera,field,scene=null){
  const list=[],rack=scene&&new T.Group();
  if(rack){
    rack.position.y=-1e8;
    rack.name='Preparing the rim';
    scene.add(rack);
  }
  let current=null,after=false,plan=null,approach=null;
  function restore(){
    rack?.clear();
    for(const p of list)p.hide();
  }
  function retire(steps){
    if(!steps)return;
    for(const {item} of steps.items.values())if(item?.preview)releaseCut(item.preview);
  }
  function clear(keepPlan=false){
    restore();
    for(const p of list)p.dispose();
    if(!keepPlan){retire(plan);plan=null}
    list.length=0;current=approach=null;
  }
  function prepareRim(b){
    const result=b.cell?b.paving?.prepared:b.result;
    if(b.radius>reboundLimit||!(b.cell?result?.rimPanels?.length:result?.bit&&b.contact))return true;
    if(plan?.result!==result){
      const items=new Map();
      retire(plan);
      plan={result,items,steps:planPatches(b,true,items,rack)};
    }
    return plan.steps.next().done;
  }
  function preparePressure(b){
    // Give subdivision and its upload their own frame. Spend spare
    // frames on pressure, one surface at a time, largest first.
    const forecast=b.predictedPrint;
    if(forecast&&plan&&plan.result===(b.cell?b.paving?.prepared:b.result)){
      let next;
      for(const {item} of plan.items.values()){
        if(item&&!item.print&&(!next||item.count>next.count))next=item;
      }
      if(next){
        next.print=samplePrint(next.patch.attributes.position.array,forecast.pin,forecast.frame,forecast.field,next.taper,true);
      }
    }
  }
  function prepareCrease(b){
    const tool=b.result?.bit?.tool||b.paving?.tool;
    if(!tool||b.radius>=.125)return;
    for(const [mesh,{item}] of approach.items){
      if(!item||item.scored===tool)continue;
      item.matrix=creaseFrame(mesh,b);
      item.cracks=crease(item.matrix,item.patch.attributes.position.array,tool);
      item.scored=tool;
      return true;
    }
  }
  const rendered={restore};
  function show(b){
    const open=!!b?.aim;
    if(!open&&b?.skin&&(!b.touched||!field.dent)){
      if(approach?.bite!==b){
        clear();
        const items=new Map();
        approach={bite:b,items,steps:planPatches(b,false,items)};
      }
      if(approach.steps.next().done&&prepareRim(b)&&!prepareCrease(b))preparePressure(b);
      return rack?.children.length?rendered:null;
    }
    if(!b?.touched||!field.dent||(open?(!b.edges||b.radius>reboundLimit||b.age-b.sliceTime>=.221||b.paid):!b.skin)){
      clear();return null;
    }
    if(current!==b||open!==after){
      const ready=plan?.result===(b.cell?b.paving?.prepared:b.result)?plan:null;
      const planned=open?ready?.items:approach?.bite===b?approach.items:null;
      clear(!!ready);current=b;after=open;
      let remaining=indexBudget;
      function add(mesh,start=0,end=Infinity){
        if(list.length>=patchLimit||remaining<minBudget)return;
        const patch=piece(mesh,field,b.point,b.body,start,end,remaining,open?b:null,planned?.get(mesh));
        if(!patch)return;
        remaining-=patch.count;list.push(patch);
      }
      if(open){
        for(const root of b.edges){
          root.updateWorldMatrix(true,true);
          for(const mesh of root.children)if(mesh.isMesh)add(mesh);
        }
        retire(plan);plan=null;
      }else for(const {mesh,start,end} of panels(b))add(mesh,start,end);
      b[open?'rimFaces':'pressedFaces']=list.reduce((sum,p)=>sum+p.count/3,0);
    }else if(!open&&prepareRim(b))preparePressure(b);
    try{for(const p of list)p.show(b,camera)}
    catch(error){restore();throw error}
    return rendered;
  }
  return {show,clear};
}
