import * as T from 'three/webgpu';
import {gatheredRadius,gatherScale,fitCradle,pinContact} from './cradle.js';
import {whiskTurn} from './whisk.js';
import {timings} from './gesture.js';
import {V,clamp,fade} from './lib.js';
import {bending,referenceSlopes} from './impression.js';
import {leafMask,onLeaf} from './leaf-cut.js';
import {spongeOf} from './portions.js';
import {predictPrint,samplePrint,resolvePrint} from './pressure.js';

// A wheel can catch three rails and miss the fourth. Testing that last
// rail used to walk every triangle of every old cavity at release. Bound
// consecutive faces together in the worker, in the piece's local frame.
const span=96*3,blocks=new WeakMap();
function contactBoxes(g){
  const a=g.attributes.position.array,ix=g.index.array;
  const boxes=new Float32Array(Math.ceil(ix.length/span)*6);
  for(let first=0,k=0;first<ix.length;first+=span,k+=6){
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
    const end=Math.min(ix.length,first+span);
    for(let j=first;j<end;j++){
      const i=ix[j]*3,x=a[i],y=a[i+1],z=a[i+2];
      x0=Math.min(x0,x);x1=Math.max(x1,x);
      y0=Math.min(y0,y);y1=Math.max(y1,y);
      z0=Math.min(z0,z);z1=Math.max(z1,z);
    }
    boxes[k]=x0;boxes[k+1]=y0;boxes[k+2]=z0;
    boxes[k+3]=x1;boxes[k+4]=y1;boxes[k+5]=z1;
  }
  return boxes;
}
// Only attach to the exact buffers this grip arrived with. A new pose
// uses a new query box. A vertex or index edit uses the full scan.
export function indexPurchase(piece,grip){
  if(!grip)return;
  for(const [i,mesh] of piece.root.children.entries()){
    const bounds=grip.data[i]?.bounds;
    if(!bounds)continue;
    const g=mesh.geometry,p=g.attributes.position,ix=g.index;
    blocks.set(g,{bounds,p,ix,pv:p.version,iv:ix.version});
  }
}

// Test the sampled curve of each metal prong against the separated
// triangles in their original frame. Each engaged tine pins its own patch
// of sponge. This also handles mirrored models and thin, off-centre bites.
export function findPurchase(piece,seat,rotation,scale,prongs,hints,contacts){
  const inverse=new T.Matrix4().compose(V(),rotation,scale).invert();
  const a=V(),b=V(),c=V(),hit=V(),weights=V();
  const rays=[],area=new T.Box3();
  for(let i=0;i<prongs.length;i++){
    const points=prongs[i].map(p=>p.clone().applyMatrix4(inverse).add(seat));
    for(const p of points)area.expandByPoint(p);
    for(let j=1;j<points.length;j++){
      const v=points[j].clone().sub(points[j-1]),len=v.length();
      const bounds=new T.Box3().setFromPoints([points[j-1],points[j]]).expandByScalar(1e-7);
      rays.push({i,id:rays.length,ray:new T.Ray(points[j-1],v.normalize()),length2:len*len,bounds});
    }
  }
  const locked=prongs.map(()=>false),{min,max}=area.expandByScalar(1e-7);
  let engaged=0;
  function touches({i,id,ray,length2},meshIndex,ix,j,mask,uv){
    if(!ray.intersectTriangle(a,b,c,false,hit)||hit.distanceToSquared(ray.origin)>length2)return;
    // The same atlas holes let the aim ray, the cut and the prongs
    // through. A false pin on a clear texel twists the whole bite.
    if(mask){
      if(!T.Triangle.getBarycoord(hit,a,b,c,weights))return;
      const s=ix[j],t=ix[j+1],u=ix[j+2];
      if(!onLeaf(mask,weights.x*uv.getX(s)+weights.y*uv.getX(t)+weights.z*uv.getX(u),
                      weights.x*uv.getY(s)+weights.y*uv.getY(t)+weights.z*uv.getY(u)))return;
    }
    locked[i]=true;engaged++;
    if(!contacts)pinContact(locked,i,hit.clone().sub(seat).multiply(scale).applyQuaternion(rotation));
    if(contacts)contacts[i]=[meshIndex,j,id];
  }
  // A worker can point us straight to the triangle each rail pierced.
  // Retest in the actual pose. Misses and embedded tines still take
  // the complete path, even if the predicted pose matched exactly.
  const meshes=piece.root.children;
  if(hints){
    for(let i=0;i<prongs.length;i++)if(hints[i]){
      const [m,j,id]=hints[i],mesh=meshes[m],segment=rays[id];
      if(!mesh||segment?.i!==i)continue;
      const g=mesh.geometry,pos=g.attributes.position,ix=g.index.array,uv=g.attributes.uv;
      if(j+2>=ix.length)continue;
      a.fromBufferAttribute(pos,ix[j]);b.fromBufferAttribute(pos,ix[j+1]);c.fromBufferAttribute(pos,ix[j+2]);
      touches(segment,m,ix,j,uv&&mesh.material&&leafMask(mesh.material),uv);
    }
    if(engaged===prongs.length)return locked;
    if(engaged){
      area.makeEmpty();
      for(const segment of rays)if(!locked[segment.i])area.union(segment.bounds);
    }
  }
  for(let m=0;m<meshes.length;m++){
    const mesh=meshes[m];
    const geo=mesh.geometry,pos=geo.attributes.position,ix=geo.index.array;
    const uv=geo.attributes.uv,mask=uv&&mesh.material&&leafMask(mesh.material);
    const set=blocks.get(geo);
    const boxes=set&&set.p===pos&&set.ix===geo.index&&set.pv===pos.version&&set.iv===geo.index.version?set.bounds:null;
    const batch=boxes?span:ix.length;
    for(let first=0,k=0;first<ix.length;first+=batch,k+=6){
      if(boxes&&(boxes[k]>max.x||boxes[k+1]>max.y||boxes[k+2]>max.z||
        boxes[k+3]<min.x||boxes[k+4]<min.y||boxes[k+5]<min.z))continue;
      const end=Math.min(ix.length,first+batch);
      for(let j=first;j<end;j+=3){
        a.fromBufferAttribute(pos,ix[j]);b.fromBufferAttribute(pos,ix[j+1]);c.fromBufferAttribute(pos,ix[j+2]);
        if(a.x<min.x&&b.x<min.x&&c.x<min.x||a.x>max.x&&b.x>max.x&&c.x>max.x||
           a.y<min.y&&b.y<min.y&&c.y<min.y||a.y>max.y&&b.y>max.y&&c.y>max.y||
           a.z<min.z&&b.z<min.z&&c.z<min.z||a.z>max.z&&b.z>max.z&&c.z>max.z)continue;
        // A broad server has many short rails. Most miss this triangle
        // even when the blade as a whole passes through the slice.
        const x0=Math.min(a.x,b.x,c.x),x1=Math.max(a.x,b.x,c.x);
        const y0=Math.min(a.y,b.y,c.y),y1=Math.max(a.y,b.y,c.y);
        const z0=Math.min(a.z,b.z,c.z),z1=Math.max(a.z,b.z,c.z);
        for(const segment of rays){
          const {i,bounds}=segment;
          if(locked[i]||x1<bounds.min.x||x0>bounds.max.x||y1<bounds.min.y||y0>bounds.max.y||
             z1<bounds.min.z||z0>bounds.max.z)continue;
          touches(segment,m,ix,j,mask,uv);
        }
        if(engaged===prongs.length)return locked;
      }
    }
  }
  // A tine can be entirely *inside* a deep, closed bite. Its tip need
  // not cross a second surface to make contact. Test a short run down
  // each embedded tine using odd/even intersections on the same solid.
  if(engaged<prongs.length&&piece.root.children.length===1){
    const g=piece.root.children[0].geometry;
    if(g.attributes.glaze){
      const v=g.attributes.position,index=g.index.array;
      const ray=new T.Ray(V(),V(.12617,.9331,.3484).normalize());
      for(let i=0;i<prongs.length;i++)if(!locked[i]){
        const path=prongs[i];
        ray.origin.copy(path[path.length>>1]).applyMatrix4(inverse).add(seat);
        let count=0;
        for(let j=0;j<index.length;j+=3){
          a.fromBufferAttribute(v,index[j]);b.fromBufferAttribute(v,index[j+1]);c.fromBufferAttribute(v,index[j+2]);
          if(ray.intersectTriangle(a,b,c,false,hit))count++;
        }
        locked[i]=(count&1)===1;
        if(locked[i]&&!contacts)pinContact(locked,i,path[path.length>>1].clone());
      }
    }
  }
  return locked;
}

// Prepare material weights on the same worker as the cut. Inputs are
// object-local or tool-local, so neither the camera nor a renderer is needed.
function bindings(piece,seat,rotation,scale,prongs,locked){
  const sticky={velvet:1.1,berry:1.19,caramel:1.24,roll:.78,cocoa:.83}[spongeOf(piece.key)]||.93;
  const {n,r,h,w,o,seed}=piece.tool;
  const localToTool=new T.Matrix4().compose(V(),rotation,scale);
  const toolToLocal=localToTool.clone().invert();
  const pos=V(),v=V(),normal=V(),uv=V();
  const buffers=[],nearest=V();
  // Reject outside the rail's 12 mm crease. Bowls, fluted rims and
  // hinged jaws can turn in all three axes, including back in z.
  const paths=[];
  for(let i=0;i<prongs.length;i++)if(locked[i]){
    const line=prongs[i],segments=[];
    for(let j=1;j<line.length;j++){
      const a=line[j-1],d=line[j].clone().sub(a);
      segments.push({a,d,inv:1/Math.max(1e-12,d.lengthSq())});
    }
    paths.push({bounds:new T.Box3().setFromPoints(line).expandByScalar(.012),segments});
  }
  function prongDistance2(v){
    let d2=.000144;
    nearest.copy(v);
    for(const path of paths){
      if(!path.bounds.containsPoint(v))continue;
      for(const {a,d,inv} of path.segments){
        const x=v.x-a.x,y=v.y-a.y,z=v.z-a.z;
        const t=clamp((x*d.x+y*d.y+z*d.z)*inv,0,1);
        const dd=(x-t*d.x)**2+(y-t*d.y)**2+(z-t*d.z)**2;
        if(dd>=d2)continue;
        d2=dd;nearest.copy(a).addScaledVector(d,t);
      }
    }
    return d2;
  }
  const side=(seed&2)?.36:-.36;
  // Whichever way the player tilts the wrist, material nearest the
  // leading edge parts first. Cream stretches further than the crumb.
  // Evaluate the band in undeformed material space on both sides of
  // every seam, including the painted pieces of shell above the filling.
  const edge=piece.tool.params?.[7]?.edge;
  const sweep=edge?Math.hypot(edge[0],edge[1]):0;
  const drive=edge?fade(.003,.023,sweep):0;
  const sx=drive?edge[0]/sweep*drive:0,sy=drive?1-drive+edge[1]/sweep*drive:1;
  const pitch=piece.key==='roll'||!piece.step?0:1/piece.step;
  const bias=piece.tag?.kind==='ground' ? .31 : 0;
  for(const mesh of piece.root.children){
    const attribute=mesh.geometry.attributes.position,base=attribute.array;
    const weights=new Float32Array(attribute.count),indent=new Float32Array(base.length);
    const delay=new Float32Array(attribute.count),bond=new Float32Array(attribute.count);
    for(let i=0;i<base.length;i+=3){
      pos.fromArray(base,i).sub(seat);
      v.copy(pos).applyMatrix4(localToTool);
      const d2=prongDistance2(v);
      const d=Math.sqrt(d2);
      const free=fade(.00062,.009,d);
      const rim=fade(.003,.031,v.length());
      weights[i/3]=free*(.134+.866*rim);
      uv.fromArray(base,i).sub(o).multiplyScalar(1/r);
      const depth=-uv.dot(n),across=uv.dot(w),along=uv.dot(h);
      // Progressive separation varies with the direction of the rip,
      // depth and filling. The two sides of a material seam always use
      // identical coordinates, so icing and crust don't split apart.
      const trail=clamp(.5-.408*(sy*along+sx*across)+side*(across*sy-along*sx)+.157*depth,0,1);
      const distance=Math.sqrt(across*across+along*along+depth*depth);
      const grain=.035*Math.sin(across*17+depth*6)*Math.cos(13*along+2*depth);
      const layer=base[i+1]*pitch+bias+.06;
      const seam=pitch?1-fade(.041,.181,Math.abs(layer-Math.round(layer))):.2;
      delay[i/3]=(.047+.061*trail+.13*grain)*sticky*(.87+.44*seam);
      bond[i/3]=free*fade(.222,.675,distance)*(.812+.188*trail);
      const dent=d2<.000144?Math.exp(-d2/.0000077):0;
      normal.subVectors(v,nearest).multiplyScalar(dent*.61);
      normal.y-=v.y*.031;
      normal.applyMatrix4(toolToLocal);
      normal.addScaledVector(n,(-.192*pos.dot(n)-.061*r)*(.32+.68*free));
      indent[i]=normal.x;indent[i+1]=normal.y;indent[i+2]=normal.z;
    }
    buffers.push({weights,indent,bond,delay});
  }
  return buffers;
}
export function prefit(piece,frame,plate){
  const seat=V().fromArray(frame.seat),scale=V().fromArray(frame.scale);
  const rotation=new T.Quaternion().fromArray(frame.rotation);
  const prongs=frame.prongs.map(tine=>tine.map(p=>V().fromArray(p)));
  const contacts=[];
  let locked=findPurchase(piece,seat,rotation,scale,prongs,null,contacts);
  for(const point of frame.retry||[]){
    if(locked.some(Boolean))break;
    seat.fromArray(point);
    locked=findPurchase(piece,seat,rotation,scale,prongs,null,contacts);
  }
  if(!locked.some(Boolean))return null;
  const tray=plate?fitCradle(frame.id,piece,frame.radius,V().fromArray(frame.face),seat,rotation,scale,prongs,plate):undefined;
  const data=bindings(piece,seat,rotation,scale,prongs,locked);
  // Prepare the original surface normals of many lifted cavities on
  // the cutter. These typed arrays travel with the other grip data.
  if(data.length>16)for(let i=0;i<data.length;i++){
    const g=piece.root.children[i].geometry,n=g.attributes.position.count;
    if(n>=1024&&n<16000&&g.index&&g.attributes.normal)Object.assign(data[i],referenceSlopes(g));
    if(n>=1024&&g.index&&g.attributes.position.array instanceof Float32Array&&!locked.every(Boolean))data[i].bounds=contactBoxes(g);
  }
  const predicted=seat.equals(V().fromArray(frame.seat))&&predictPrint(frame,prongs);
  if(predicted)for(let i=0;i<data.length;i++){
    const {position,cakeRest}=piece.root.children[i].geometry.attributes;
    data[i].print=samplePrint((cakeRest||position).array,seat,predicted.frame,predicted.field,null,true);
  }
  return {seat:seat.toArray(),scale:frame.scale,rotation:frame.rotation,locked,tray,contacts,data};
}

// Keep the actual intersection test at the moment of contact. Motion of
// the target, wrist steering and walking during the reach can all invalidate
// the estimate. Reuse weights only for a matching pose and engaged prongs.
export function matches(cache,seat,rotation,scale,locked){
  if(!cache||!cache.locked.every((yes,i)=>yes===locked[i]))return false;
  if(V().fromArray(cache.seat).sub(seat).multiply(scale).lengthSq()>1e-10)return false;
  if(V().fromArray(cache.scale).distanceToSquared(scale)>1e-12)return false;
  return new T.Quaternion().fromArray(cache.rotation).angleTo(rotation)<.00026;
}

// Once a piece has torn free of the surface, the dent, rim springs
// and tray may all be inactive. A large cut can carry dozens of earlier
// cavities. Keep the same flex and jaw solve without streaming the old
// pressure, bond and damage arrays through the CPU for every vertex.
function carry(base,weights,arr,seat,local,torque,gather,meal,out){
  const sx=seat.x,sy=seat.y,sz=seat.z;
  const dx=local.x,dy=local.y,dz=local.z,rx=torque.x,ry=torque.y,rz=torque.z;
  for(let i=0,j=0;i<base.length;i+=3,j++){
    const x=base[i]-sx,y=base[i+1]-sy,z=base[i+2]-sz,f=weights[j];
    let a=base[i]+f*(dx+ry*z-rz*y);
    let b=base[i+1]+f*(dy+rz*x-rx*z);
    let c=base[i+2]+f*(dz+rx*y-ry*x);
    if(gather<1){
      a=sx+(a-sx)*gather;
      b=sy+(b-sy)*gather;
      c=sz+(c-sz)*gather;
    }
    if(meal){
      const q=meal.press(a,b,c,out);
      a=q.x;b=q.y;c=q.z;
    }
    arr[i]=a;arr[i+1]=b;arr[i+2]=c;
  }
}

// The surface can compress just under the rolled lip. Keep that
// contact as the impression relaxes, both on the first split frame
// and during the movement before the spoon turns right side up.
function lipContact(d){return d>0&&d<.008?fade(.008,.004,d):0}

// The free part of the bite is carried by pins on the bent tines.
// Near a pin it follows rigidly. Material at the outer rim can remain
// attached to the original surface while the fork peels the bite away.
export function sponge(piece,seat,rotation,scale,still,prongs,locked,state,cache,footing,press=null){
  const soft={velvet:.995,berry:1.12,matcha:1.035,roll:.8,caramel:.74,cocoa:.81}[spongeOf(piece.key)]||.92;
  const {r}=piece.tool;
  const mass=clamp(.41+.61*piece.amount,.46,1.26);
  const toMetal=new T.Matrix4().compose(V(),rotation,scale);
  const toolToLocal=toMetal.clone().invert();
  const original=new T.Matrix4().compose(state.position,state.rotation,state.scale);
  const normal=V();
  const values=cache?.data||bindings(piece,seat,rotation,scale,prongs,locked);
  const buffers=piece.root.children.map((mesh,i)=>{
    const attribute=mesh.geometry.attributes.position;
    const turn=press?.lighting?.get(mesh)?.(mesh.geometry)??null;
    attribute.setUsage(T.StreamDrawUsage);
    // The unstrained positions are also the crumb's texture coordinates.
    const base=mesh.geometry.attributes.cakeRest?.array||attribute.array.slice();
    // Carry the actual depressions made during entry. The split shell
    // can have a different tessellation from the panel it came from.
    // Resample the field at the exact positions on the parted surfaces.
    const {print,weights,indent,bond,delay}=values[i];
    const imprint=press?resolvePrint(base,seat,press.frame,press.field,null,press.printed&&print):new Float32Array(base.length);
    const damage=new Float32Array(attribute.count);
    // Set usage before the first upload. The first lighting pass may
    // be several physics steps later when running on a slower device.
    if(attribute.count<16000)mesh.geometry.attributes.normal.setUsage(T.StreamDrawUsage);
    const top=press?.top,back=toolToLocal.elements;
    const arr=attribute.array;
    for(let i=0;i<base.length;i+=3){
      arr[i]=base[i]+imprint[i];arr[i+1]=base[i+1]+imprint[i+1];arr[i+2]=base[i+2]+imprint[i+2];
      if(top){
        normal.fromArray(arr,i).sub(seat).applyMatrix4(toMetal);
        const d=top(normal.x,normal.y)-normal.z;
        const lift=d*lipContact(d);
        if(lift){arr[i]+=back[8]*lift;arr[i+1]+=back[9]*lift;arr[i+2]+=back[10]*lift}
      }
    }
    attribute.needsUpdate=true;
    return {weights,indent,bond,delay,base,attribute,damage,imprint,geometry:mesh.geometry,turn};
  });
  const displacement=V(),velocity=V(),prevVelocity=V(),prevPoint=V();
  const speed=V(),load=V(),target=V(),local=V(),point=V();
  const twist=V(),rate=V(),torque=V(),lastSpin=V(),spin=V();
  const inverse=new T.Quaternion(),q=new T.Quaternion(),last=new T.Quaternion(),delta=new T.Quaternion();
  const viewToWorld=new T.Matrix4(),fixed=new T.Matrix4(),src=V();
  const toTray=new T.Matrix4(),fromTray=new T.Matrix4();
  const eaten=V();
  let ready=false;
  function spring(position,velocity,target,h,k,loss){
    velocity.addScaledVector(target,h*k).addScaledVector(position,-h*k);
    velocity.multiplyScalar(Math.exp(-loss*h));
    position.addScaledVector(velocity,h);
  }
  let shade=1;
  function advance(dt,bite,tool,worldToView){
    if(dt<=0||!piece.root.children.length)return;
    const t=bite.age-bite.sliceTime;
    viewToWorld.copy(worldToView).invert();
    point.copy(tool.position).applyMatrix4(viewToWorld);
    q.setFromRotationMatrix(fixed.extractRotation(viewToWorld)).multiply(tool.quaternion);
    if(!ready){ready=true;prevPoint.copy(point);last.copy(q)}
    // Work in world space so turning with a loaded fork has inertia too.
    speed.subVectors(point,prevPoint).divideScalar(dt);
    load.copy(speed).sub(prevVelocity).divideScalar(dt).clampLength(0,33);
    prevVelocity.copy(speed);prevPoint.copy(point);
    if(footing)target.copy(footing.up).multiplyScalar(-9.81);
    else target.set(0,-9.81,0);
    target.sub(load).applyQuaternion(inverse.copy(q).invert())
      .multiplyScalar(.000264*soft*mass).clampLength(0,.00624);
    delta.copy(last).invert().multiply(q);last.copy(q);
    spin.set(delta.x,delta.y,delta.z).multiplyScalar((delta.w<0?-2:2)/dt);
    torque.subVectors(lastSpin,spin).multiplyScalar(.00142*soft*mass/dt).clampLength(0,.082);
    lastSpin.copy(spin);
    // Keep the step small even on slower phones. The soft edge yields
    // to acceleration and then recoils when the last bond gives way.
    for(let left=Math.min(dt,.085);left>0;){
      const step=Math.min(left,1/180);
      spring(displacement,velocity,target,step,1540,30);
      spring(twist,rate,torque,step,1260,28);
      left-=step;
    }
    const release=fade(.049,.164,t);
    const springForce=still?0:release*(1-fade(.255,.369,bite.chew));
    local.copy(displacement).multiplyScalar(springForce).applyMatrix4(toolToLocal);
    // Express small angular deflection in the object's own coordinates.
    torque.copy(twist).multiplyScalar(springForce).applyQuaternion(inverse.copy(rotation).invert());
    if(scale.x*scale.y*scale.z<0)torque.multiplyScalar(-1);
    torque.x*=Math.sign(scale.x);torque.y*=Math.sign(scale.y);torque.z*=Math.sign(scale.z);
    // Local compression is limited by tine length. A planet-sized
    // piece can still be gathering while the heel starts to rise.
    const span=bite.radius;
    const armScale=Math.min(1,.066/span);
    const squeeze=fade(0,.058,t)*(1-fade(.049,.173,t))*soft*armScale;
    const recover=1-fade(.008,.119*soft,t);
    const feeding=bite.meal.begin(tool);
    // A continental cut can span both shoulders. Draw the soft outer
    // sponge in toward the embedded tines while the rim lets go. The
    // material uses rest coordinates and stays pinned once lifted.
    const held=gatheredRadius(span,bite.reaction.id||bite.cradle?.id);
    const gather=gatherScale(held/span,t);
    const top=bite.cradle?.top;
    // Keep the serving surface solid during the entire approach to the
    // mouth. Release the load only while the wrist slides the tool out.
    // At release the imprint can compress the sponge just below a
    // rolled lip. Catch the skin on that lip until the bowl turns up.
    const rim=top?1-fade(.06,.14,t):0;
    const bearing=top?fade(.097,.249,t)*(1-fade(timings.lip,timings.bite,bite.chew)):0;
    const whisk=bite.reaction.id==='whisk';
    const folds=whisk&&bite.cradle?.folds;
    const mix=folds?fade(.054,.30,t):0;
    const vortex=!still&&whisk?whiskTurn(t):0;
    const turnC=Math.cos(vortex),turnS=Math.sin(vortex);
    const ball=bite.cradle?.ball,melon=bite.reaction.id==='melon';
    const curl=ball?fade(.134,.421,t):0;
    const angle=still?0:curl*(melon?1.44:3.53);
    const cos=Math.cos(angle),sin=Math.sin(angle);
    if(rim||bearing||vortex||curl){
      const lift=piece.root.parent;
      toTray.compose(lift.position,lift.quaternion,lift.scale);
      fromTray.copy(toTray).invert();
    }
    // A soft rim droops past the blade as it takes the weight. Blend
    // this only after seating so the real imprint determines separation.
    const droop=bearing*.0068*soft*mass*fade(.165,.315,t);
    const m=toTray.elements,back=fromTray.elements;
    // A skewed cut must wind around the cage axle even as the
    // centre of the sponge moves away from the original grip.
    const axis=vortex&&bite.cradle?.axis;
    const ax=axis?axis.x-m[12]:0,az=axis?axis.z-m[14]:0;
    // A turn increases the strain on the remaining bonds directly.
    // Even the very first mouse movement must let them tear naturally.
    const stickyNow=t<.236&&!bite.chew;
    if(stickyNow){
      piece.root.updateWorldMatrix(true,false);
      fixed.copy(piece.root.matrixWorld).invert().multiply(worldToView).multiply(original);
      // A falling remnant retains the velocity it had at separation.
      if(state.linear){
        const distance=src.copy(state.linear).multiplyScalar(t).clampLength(0,.014);
        normal.copy(state.position).add(distance);
        fixed.copy(piece.root.matrixWorld).invert().multiply(worldToView)
          .multiply(original.setPosition(normal));
      }
    }
    // The cohesive part of the edge is a ring of breakable springs.
    // Relative displacement drives failure, not a fixed time since
    // extraction. A torn spring cannot re-attach on the recoil.
    const failure=1/Math.max(r*armScale,1e-9);
    const loose=1-fade(.171,.235,t);
    const free=!stickyNow&&!recover&&!squeeze&&!bearing&&!vortex&&!curl&&(!folds||mix===1);
    let longest=0,attached=0,possible=0,tension=0,clearance=Infinity;
    for(let k=0;k<buffers.length;k++){
      const {base,weights,indent,attribute,bond,delay,damage,imprint}=buffers[k];
      const contact=bite.cradle?.seating[k],drape=bite.cradle?.drape[k];
      const arr=attribute.array;
      const folded=folds&&folds[k];
      if(free){
        carry(folded||base,weights,arr,seat,local,torque,gather,feeding?bite.meal:null,eaten);
        attribute.needsUpdate=true;
        continue;
      }
      for(let i=0;i<base.length;i+=3){
        const j=i/3,f=weights[j]*(contact?1-contact[j]*bearing:1);
        const x=base[i]-seat.x,y=base[i+1]-seat.y,z=base[i+2]-seat.z;
        let a=base[i]+imprint[i]*recover+indent[i]*squeeze+f*(local.x+torque.y*z-torque.z*y);
        let b=base[i+1]+imprint[i+1]*recover+indent[i+1]*squeeze+f*(local.y+torque.z*x-torque.x*z);
        let c=base[i+2]+imprint[i+2]*recover+indent[i+2]*squeeze+f*(local.z+torque.x*y-torque.y*x);
        if(mix){
          a+=(folded[i]-base[i])*mix;
          b+=(folded[i+1]-base[i+1])*mix;
          c+=(folded[i+2]-base[i+2])*mix;
        }
        if(gather<1){
          a=seat.x+(a-seat.x)*gather;
          b=seat.y+(b-seat.y)*gather;
          c=seat.z+(c-seat.z)*gather;
        }
        if(stickyNow&&bond[j]>0){
          // The attached rim recovers from the same dimple as the
          // source. Pinning to uncompressed coordinates for even one
          // frame opens a bright crack around a newly cut mouthful.
          src.set(base[i]+imprint[i]*recover,base[i+1]+imprint[i+1]*recover,
            base[i+2]+imprint[i+2]*recover).applyMatrix4(fixed);
          const u=src.x-a,v=src.y-b,w=src.z-c;
          const stretch=Math.sqrt(u*u+v*v+w*w)*failure;
          const limit=.092+delay[j]*4.15;
          const ratio=stretch/limit;
          const tear=damage[j]=Math.max(damage[j],fade(.39,1.19,ratio));
          const hold=bond[j]*(1-tear)*loose;
          a+=hold*u;b+=hold*v;c+=hold*w;
          possible+=bond[j];attached+=hold;
          tension+=hold*Math.min(1.29,ratio*2.31);
          longest=Math.max(longest,stretch*hold);
        }
        if(vortex||curl){
          // Wind the freshly detached layers in the same frame as the
          // moving steel. Adjacent pieces share one pivot and twist.
          const px=a-seat.x,py=b-seat.y,pz=c-seat.z;
          let u=px*m[0]+py*m[4]+pz*m[8],v=px*m[1]+py*m[5]+pz*m[9],w=px*m[2]+py*m[6]+pz*m[10];
          if(vortex){
            u-=ax;w-=az;
            const x=u*turnC+w*turnS;
            w=w*turnC-u*turnS+az;u=x+ax;
          }else{
            const x=u-ball[0],y=v-ball[1],z=w-ball[2];
            const radial=ball[3]/Math.sqrt(x*x+y*y+z*z+1e-10);
            const r=1+curl*(melon?.98:.72)*(clamp(radial,.48,1.95)-1);
            u=ball[0]+x*r;
            v=ball[1]+(y*cos-z*sin)*r;
            w=ball[2]+(z*cos+y*sin)*r;
          }
          a=seat.x+back[0]*u+back[4]*v+back[8]*w;
          b=seat.y+back[1]*u+back[5]*v+back[9]*w;
          c=seat.z+back[2]*u+back[6]*v+back[10]*w;
        }
        if(rim||bearing){
          // Resolve contact in the current utensil frame, after the soft
          // part has flexed. Original material coordinates never change.
          const px=a-seat.x,py=b-seat.y,pz=c-seat.z;
          const u=px*m[0]+py*m[4]+pz*m[8]+m[12],v=px*m[1]+py*m[5]+pz*m[9]+m[13];
          const d=top(u,v)-(px*m[2]+py*m[6]+pz*m[10]+m[14]);
          const hold=rim?rim*lipContact(d):0;
          const yieldBy=d>0?d*Math.max(bearing,hold):Math.max(d,-droop*drape[j]);
          // Turning a scoop changes its lowest point. Measure the
          // current clearance only over real metal, excluding skirts.
          const gap=-(d+yieldBy);
          if(gap<clearance&&clearance>0&&top(u,v,true)>-.5)clearance=gap;
          if(yieldBy){
            a+=back[8]*yieldBy;b+=back[9]*yieldBy;c+=back[10]*yieldBy;
          }
        }
        if(feeding){
          const q=bite.meal.press(a,b,c,eaten);
          a=q.x;b=q.y;c=q.z;
        }
        arr[i]=a;arr[i+1]=b;arr[i+2]=c;
      }
      attribute.needsUpdate=true;
    }
    // Drop the whole serving into contact without flattening the
    // upper layers. The next frame starts at the original tray pose.
    if(clearance>0&&clearance<.06&&!feeding)piece.root.parent.position.z-=clearance*bearing;
    shade=1-fade(.109,.193,t)+fade(.149,.244,bite.chew)*(1-fade(.348,.407,bite.chew));
    if(vortex||curl||mix)shade=1;
    if(feeding)bite.meal.end();
    const reaction=bite.reaction;
    reaction.traction=possible>0?tension/possible:0;
    reaction.torn=possible>0?clamp(1-attached/possible,0,1):1;
    if(!reaction.broken&&reaction.torn>=.69){
      reaction.broken=true;reaction.tearAge=t;
    }
    bite.strain=longest;
    bite.sag=local.length();
  }
  // One update per displayed frame, shared by the world, close pass
  // and shadow. The physics always uses the displaced vertices.
  advance.shade=()=>{
    if(shade===null)return;
    for(const b of buffers){
      if(shade&&b.attribute.count<16000)b.turn??=bending(b.geometry,b.base);
      b.turn?.(shade);
    }
    shade=null;
  };
  return advance;
}
