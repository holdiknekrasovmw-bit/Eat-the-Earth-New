import {releaseCut} from './cut-lifetime.js';
import * as T from 'three/webgpu';
import R from '@dimforge/rapier3d-compat';
import {V,clamp,half} from './lib.js';
import {carve,hideSource,disposeCuts} from './carve.js';
import {disposePayload} from './scoop.js';
import {walkingSurfaces} from './walk-surface.js';
import {fitBranches} from './branches.js';
import {powerLines} from './power-lines.js';

export const rapierReady=R.init();
// Rapier 0.21 looks through every collider and rigid body after each
// step to find pieces that tore off a soft body. Our cutter explicitly
// creates and removes rigid pieces, which already updates their handles.
// Keep Rapier's normal synchronization if a soft body is ever added.
class CakeWorld extends R.World{
  mapNewSoftBodies(){
    if(this.softBodies.len())super.mapNewSoftBodies();
  }
}

const qx=new T.Quaternion().setFromAxisAngle(V(0,0,1),half);
const copy=v=>V(v.x,v.y,v.z);
const pose=root=>({position:root.position.clone(),rotation:root.quaternion.clone(),scale:root.scale.clone()});
// Separate assemblies retain their bond only while their mounting points
// exist. The cross-section inside a slot is sampled after every scoop.
function component(parts){
  if(parts.length<2)return parts.map(p=>[p]);
  const t=parts[0].tag;
  if(!['car','bike'].includes(t.kind))return parts.map(p=>[p]);
  const available=new Set(parts);
  const main=parts.filter(p=>p.slot===0).sort((a,b)=>b.ids.length-a.ids.length);
  const groups=[];
  for(const frame of main){
    const together=[frame];available.delete(frame);
    for(const p of available){
      if(!p.slot||!p.attached)continue;
      const hub=t.parts[p.slot].center.clone();
      if(p.wheel&&t.kind==='car')hub.x*=.80;
      const okay=(part,v,range)=>{
        const a=part.form.xyz;
        for(const k of part.ids)if((a[3*k]-v.x)**2+(a[3*k+1]-v.y)**2+(a[3*k+2]-v.z)**2<range*range)return true;
        return false;
      };
      if(okay(p,hub,p.wheel?.234:.32)&&okay(frame,hub,t.kind==='car'?.24:.32)){
        available.delete(p);together.push(p);
      }
    }
    groups.push(together);
  }
  for(const p of available)groups.push([p]);
  return groups;
}
function motion(rig){
  return {...pose(rig.root),linear:copy(rig.body.linvel()),angular:copy(rig.body.angvel()),com:copy(rig.body.worldCom()),sleep:rig.body.isSleeping()};
}
function initial(tag){
  const position=V(),rotation=new T.Quaternion(),scale=V();
  tag.frame.decompose(position,rotation,scale);
  return {position,rotation,scale};
}

export function gravity({scene,lights,map,tags,audio}){
  const {halfX,halfZ}=map;
  const valley=map.place.id==='valley';
  // A long street run can revisit the same pavement hundreds of times.
  // Keep the cut field authoritative and build Rapier supports only for
  // tiles that a moving prop can actually reach. The swept bounds below
  // include its travel to the next physics step, even on the first fall.
  const localSupports=valley||map.place.id==='planet';
  const w=new CakeWorld({x:0,y:-9.81,z:0}),rigs=new Set(),touched=new Set();
  const lines=powerLines(scene,tags,rigs,map);
  w.timestep=1/90;w.numSolverIterations=7;
  const solid=(x,y,z,l,h,d)=>w.createCollider(R.ColliderDesc.cuboid(l/2,h/2,d/2).setTranslation(x,y,z).setFriction(.78));
  const base=map.groundBottom??-5.9;
  solid(0,base-.66,0,220,1.2,240);
  for(const sign of [-1,1]){
    if(map.outskirtsGrade){
      // The continuation of the verge is sloped. A flat slab here
      // would catch the fallen post in midair near the west apiary.
      const v=[],tri=[];
      for(let j=-halfZ;j<=halfZ;j+=7.5)for(let i=0;i<=7;i++){
        const step=sign>0?i:7-i;
        const x=sign*(halfX+Math.min(step*7.5,48)),k=v.length/3;
        v.push(x,map.outskirtsGrade(x,j),j);
        if(i&&j>-halfZ)tri.push(k-9,k-1,k-8,k-1,k,k-8);
      }
      w.createCollider(R.ColliderDesc.trimesh(new Float32Array(v),new Uint32Array(tri)).setFriction(.78));
    }else solid(sign*(halfX+24),-.36,0,48,1,halfZ*2);
    solid(0,-.36,sign*(halfZ+15),halfX*2,1,30);
  }
  // Rebuild only the patches underneath a bite. Heights are sampled
  // from the same cut field used by the feet and the falling crumbs.
  const tiles=new Map(),reshaped=new Map();
  // The street ends at -90 m, halfway through a four-metre tile.
  // Look up, build and invalidate the same grid cell even there. Using
  // the boundary as the key would recreate the floor for every collider
  // in a fallen tree every frame, continually waking the tree back up.
  const cellStart=x=>Math.floor(x/4)*4;
  const minX=cellStart(-halfX),minZ=cellStart(-halfZ);
  const tileKey=(x,z)=>x+512*z;
  function patch(tx,tz,detail=0,activate=false){
    const x=cellStart(tx),z=cellStart(tz),id=tileKey(x,z);
    if(detail&&!activate)reshaped.set(id,[x,z,detail]);
    // Most of the valley is far from any moving object. Remember the
    // sampling density there and read the current excavation on demand.
    if(localSupports&&!activate&&!tiles.has(id))return;
    if(tiles.has(id))for(const old of tiles.get(id))w.removeCollider(old,true);
    const cs=[];
    // Rapier voxel bodies collide with solids. Merge adjacent columns
    // at the same elevation into one box and only refine the cut patches.
    // A single full-width column works under a level street, but could
    // hold a fallen sail above a slope. Sample uncut hillsides too.
    const pavement=Math.abs(x)<=8||Math.abs(z+2)>39&&Math.abs(z+2)<54;
    const n=detail?clamp(Math.round(24/Math.max(.1,detail)),valley?12:5,64):valley?12:pavement?8:1,dc=4/n;
    const a=new Int16Array(n*n);
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const u=x+(i+.5)*dc,v=z+(j+.5)*dc;
      a[i+j*n]=Math.round(100*Math.max(base+.03,map.base(u,v)-map.drop(u,v)));
    }
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const value=a[i+j*n];
      if(value===32767)continue;
      let width=1,depth=1;
      while(i+width<n&&a[i+width+j*n]===value)width++;
      extend:while(j+depth<n){
        for(let f=0;f<width;f++)if(a[i+f+(j+depth)*n]!==value)break extend;
        depth++;
      }
      for(let k=j;k<j+depth;k++)a.fill(32767,k*n+i,k*n+i+width);
      const y=value/100;
      cs.push(solid(x+(i+width*.5)*dc,(y+base)/2,z+(j+depth*.5)*dc,width*dc,y-base,depth*dc));
    }
    tiles.set(id,cs);
  }
  if(!localSupports)for(let x=minX;x<halfX;x+=4)for(let z=minZ;z<halfZ;z+=4)patch(x,z);
  function supports({min,max},pad,create){
    if(max.x+pad<=-halfX||max.z+pad<=-halfZ)return true;
    const x0=Math.max(minX,cellStart(min.x-pad));
    const z0=Math.max(minZ,cellStart(min.z-pad));
    const x1=Math.min(halfX,max.x+pad),z1=Math.min(halfZ,max.z+pad);
    for(let x=x0;x<x1;x+=4)for(let z=z0;z<z1;z+=4){
      const id=tileKey(x,z);
      if(tiles.has(id))continue;
      if(!create)return false;
      patch(x,z,reshaped.get(id)?.[2],true);
    }
    return true;
  }
  const footprint=new T.Box3();
  function supportMovingPieces(dt){
    let moving=false;
    for(const rig of rigs){
      if(rig.fixed||rig.body.isSleeping())continue;
      moving=true;
      // Pad the swept area for tumbling and the next step of gravity.
      const v=rig.body.linvel(),pad=.8+Math.hypot(v.x,v.z)*dt;
      // A post can have hundreds of individual colliders over one
      // pavement tile. If their enclosing box already has a floor,
      // no per-collider transforms or tile lookups are needed. Only
      // the exact swept shapes can request a new patch.
      const matrix=rig.root.matrixWorld;
      if(rig.envelope&&supports(footprint.copy(rig.envelope).applyMatrix4(matrix),pad,false))continue;
      for(const s of rig.shapes)supports(s.world||footprint.copy(s.bounds).applyMatrix4(matrix),pad,true);
    }
    return moving;
  }
  const shadow=(trees=false)=>{
    lights.sun.shadow.needsUpdate=true;
    if(trees)for(const l of lights.moving?.samples||[])l.shadow.needsUpdate=true;
  };
  function still(tag){
    const h={landmark:tag.h,car:1.33,house:3.48,tree:2.64,tower:3.7,mailbox:1.04,hydrant:.76,pole:7,
      fence:tag.length>10?1.72:.93,sign:2.94,bike:.96,bush:tag.h,detail:tag.solidHeight}[tag.kind];
    if(!h)return;
    tag.colliders=[];
    for(const arr of tag.blocks){
      if(arr.length>4)continue;
      const [x,z,X,Z]=arr;
      const ground=tag.kind==='pole'?tag.frame.elements[13]:map.floor(x,z),y=ground+h/2;
      const c=arr.length===3?w.createCollider(R.ColliderDesc.cylinder(h/2,X).setTranslation(x,y,z)):
          solid((x+X)*.5,y,(z+Z)*.5,X-x,h,Z-z);
      tag.colliders.push(c);
    }
  }
  // Only small ground cuts can uproot individual props. Index their
  // original footprints in bite order, padded by the largest possible
  // reach of such a cut, including the wider test around round posts.
  const foundations=new Map(),smallCut=.94;
  for(const tag of tags){
    still(tag);
    if(!['landmark','car','bike','tree','pole','sign','mailbox','hydrant','bush'].includes(tag.kind))continue;
    for(const [a,b,c,d] of tag.blocks){
      const pad=d==null?smallCut*1.18:smallCut;
      const x1=(d==null?a:c)+pad,z1=(d??b)+pad;
      for(let x=cellStart(a-pad);x<=x1;x+=4)for(let z=cellStart(b-pad);z<=z1;z+=4){
        const id=tileKey(x,z);
        let nearby=foundations.get(id);
        if(!nearby)foundations.set(id,nearby=[]);
        if(nearby.at(-1)!==tag)nearby.push(tag);
      }
    }
  }

  // Fit independent sections to the actual remaining matter. Tall
  // objects must be able to pivot and fall past their severed foot. These
  // small solid colliders also give the walker clearance under a canopy.
  function fit(rig,p){
    const {body,root}=rig,f=p.form,s=root.scale;
    function add(shape,bounds){
      w.createCollider(shape.setEnabled(body.isEnabled()),body);
      rig.shapes.push({bounds,part:p});
    }
    if(p.tag.arbor&&fitBranches(p,R,s,add))return;
    const small=['mailbox','sign','pole','hydrant','bike','fence'].includes(p.tag.kind);
    const large=p.tag.kind==='tree'||p.tag.kind==='tower';
    const dx=large?11:small?6:5,dy=large?8:small?4:5;
    const bins=new Map(),v=V();
    for(const id of p.ids){
      // Resolve the narrow support, stump and splinters separately.
      const stem=large&&f.xyz[3*id+1]<p.tag.h*.335;
      const sx=f.member?32:stem?2:dx,sy=f.member?12:stem?2:dy;
      const x=Math.floor(id%f.nx/sx),y=Math.floor(Math.floor(id/f.nx)%f.ny/sy),z=Math.floor(id/(f.nx*f.ny*sx));
      const key=x+1024*y+1048576*z+(stem?1073741824:0)+(f.member?f.member[id]*2147483648:0);
      let bin=bins.get(key);
      if(!bin){bin={bounds:new T.Box3(),amount:0};bins.set(key,bin)}
      bin.bounds.expandByPoint(v.fromArray(f.xyz,3*id));bin.amount++;
    }
    for(const {bounds,amount} of bins.values()){
      bounds.expandByVector(f.edge.clone().multiplyScalar(f.member?.4:.49));
      const size=bounds.getSize(V()),center=bounds.getCenter(V()).multiply(s);
      const volume=amount*f.edge.x*f.edge.y*f.edge.z;
      const den=volume/(size.x*size.y*size.z);
      const radial=Math.hypot(center.x,center.z);
      if(large&&center.y>p.tag.h*.435&&(den<.13||radial>p.tag.h*.257))continue;
      const dims=size.multiply(s);
      const shape=R.ColliderDesc.cuboid(Math.abs(dims.x)*.5,dims.y*.5,dims.z*.5);
      const foliage=p.tag.kind==='tree'&&center.y>p.tag.h*.41;
      const wood=foliage?(radial<p.tag.h*.099?.056:.007):p.tag.kind==='tree'?1.67:1;
      shape.setTranslation(center.x,center.y,center.z).setDensity(Math.min(1,den)*wood);
      shape.setRestitution(foliage?.04:.129).setFriction(.632);
      add(shape,bounds);
    }
  }
  function emptyRig(group,state,enabled){
    const tag=group[0].tag,root=new T.Group(),fixed=group.some(p=>p.fixed&&!tag.uprooted);
    root.name=tag.name+' remainder';
    root.position.copy(state.position);root.scale.copy(state.scale);root.quaternion.copy(state.rotation);
    const pos=state.position;
    const desc=(fixed?R.RigidBodyDesc.fixed():R.RigidBodyDesc.dynamic())
      .setTranslation(pos.x,pos.y,pos.z).setRotation(root.quaternion).setEnabled(enabled);
    if(!fixed)desc.setLinearDamping(.18).setAngularDamping(.48);
    const body=w.createRigidBody(desc);
    return {root,group,tag,body,fixed,shapes:[],speed:0,lastBang:-1,time:0,built:0};
  }
  function voxels(p,scale){
    const f=p.form;
    const origin=f.min.clone().multiply(scale);
    const size=f.edge.clone().multiply(scale);
    const data=new Int32Array(3*p.ids.length);
    const bounds=new T.Box3();
    const pt=V(),negative=size.x<0;
    let j=0;
    for(const i of p.ids){
      const x=i%f.nx,y=Math.floor(i/f.nx)%f.ny,z=Math.floor(i/(f.nx*f.ny));
      data[j++]=negative?-1-x:x;data[j++]=y;data[j++]=z;
      bounds.expandByPoint(pt.fromArray(f.xyz,3*i));
    }
    size.x=Math.abs(size.x);bounds.expandByVector(f.edge.clone().multiplyScalar(.5));
    const shape=R.ColliderDesc.voxels(data,size);
    shape.setTranslation(origin.x,origin.y,origin.z).setFriction(p.wheel?.88:.73).setDensity(p.wheel?1.26:1).setRestitution(.089);
    return {shape,bounds};
  }
  function addShape(rig,spread=false){
    const p=rig.group[rig.built],kind=rig.tag.kind;
    if(kind==='planet'){rig.built++;return}
    if(kind==='car'||kind==='house'||kind==='tower'||kind==='landmark'||kind==='detail'&&p.ids.length>20000){
      if(!rig.voxels){
        rig.voxels=voxels(p,rig.root.scale);
        if(spread&&p.ids.length>5000)return;
      }
      const {shape,bounds}=rig.voxels;
      w.createCollider(shape.setEnabled(rig.body.isEnabled()),rig.body);
      rig.shapes.push({bounds,part:p});
      rig.voxels=null;
    }else fit(rig,p);
    rig.built++;
  }
  function hasContacts(collider){
    let contact=false;
    w.contactPairsWith(collider,()=>{contact=true});
    return contact;
  }
  // A roof nibble usually changes only one or two cells of a house.
  // Keep the exact same local grid as voxels(), including a reflected
  // house's negative x indices. Plan edits without touching the live body.
  function roofEdits(source,parts){
    const old=source.rig,p=parts[0],f=source.form;
    if(source.tag.kind!=='house'||!old?.fixed||old.group.length!==1||
       parts.length!==1||!p.fixed||p.form!==f||old.shapes.length!==1||
       old.body.numColliders()!==1||source.ids.length-p.ids.length>1024)return;
    const collider=old.body.collider(0);
    if(collider.shapeType()!==R.ShapeType.Voxels||hasContacts(collider))return;
    const live=new Uint8Array(f.count),removed=[];
    for(let i=0;i<p.ids.length;i++)live[p.ids[i]]=1;
    for(let i=0;i<source.ids.length;i++)if(!live[source.ids[i]])removed.push(source.ids[i]);
    if(removed.length+p.ids.length!==source.ids.length)return;
    if(!removed.length)return {collider,removed,bounds:old.shapes[0].bounds};
    const bounds=new T.Box3(),{min,max}=bounds,a=f.xyz;
    for(let i=0;i<p.ids.length;i++){
      const j=p.ids[i]*3,x=a[j],y=a[j+1],z=a[j+2];
      if(x<min.x)min.x=x;if(y<min.y)min.y=y;if(z<min.z)min.z=z;
      if(x>max.x)max.x=x;if(y>max.y)max.y=y;if(z>max.z)max.z=z;
    }
    bounds.expandByVector(f.edge.clone().multiplyScalar(.5));
    return {collider,removed,bounds};
  }
  function updateRoof(old,edit,group){
    const {collider,removed,bounds}=edit;
    // Rebuilding a support also wakes objects resting on it. Preserve
    // that behavior if a piece landed here during the approach.
    if(hasContacts(collider))return;
    const part=group[0],{nx,ny}=part.form,negative=old.root.scale.x<0;
    for(const id of removed){
      const x=id%nx;
      collider.setVoxel(negative?-1-x:x,Math.floor(id/nx)%ny,Math.floor(id/(nx*ny)),false);
    }
    return {...old,group,shapes:[{part,bounds}]};
  }
  // A worker result can arrive well before the steel is fully seated.
  // Only prepare disabled bodies here. The original parts, contacts,
  // walker obstacles and visible scene remain untouched until detach().
  let pending=null;
  function discard(){
    if(!pending)return;
    for(const rig of pending.prepared)w.removeRigidBody(rig.body);
    pending=null;
  }
  function prepare(b){
    const cut=b?.result;
    if(pending&&pending.cut!==cut)discard();
    if(!cut?.bit||b.aim||b.bit?.tag?.cord)return;
    if(!pending){
      const source=b.bit,old=source.rig,tag=source.tag;
      const previous=old?old.group:tag.parts.filter(p=>!p.empty);
      const groups=component(previous.filter(p=>p!==source).concat(cut.parts));
      pending={source,old,cut,groups,prepared:[],index:0,edits:roofEdits(source,cut.parts),
        state:old?pose(old.root):initial(tag)};
      return;
    }
    const {groups,prepared,index,state}=pending;
    if(pending.edits||index>=groups.length)return;
    // Spread large chassis and wheel colliders over the approach.
    const rig=prepared[index]??=emptyRig(groups[index],state,false);
    addShape(rig,true);
    if(rig.built===rig.group.length)pending.index++;
  }
  function makeRig(group,state,impulse,prepared){
    const rig=prepared||emptyRig(group,state,true);
    const {root,body,fixed,tag}=rig;
    while(rig.built<group.length)addShape(rig);
    if(prepared){
      // Apply the latest transform, even for a moving target.
      root.position.copy(state.position);root.quaternion.copy(state.rotation);
      body.setTranslation(state.position,false);body.setRotation(state.rotation,false);
      // Colliders added on later frames must also stay explicitly
      // disabled. The parent can already have gone through a world step.
      body.setEnabled(true);
      for(let i=0;i<body.numColliders();i++)body.collider(i).setEnabled(true);
      if(!fixed)body.recomputeMassPropertiesFromColliders();
    }
    for(const p of group){p.rig=rig;root.add(p.root)}
    if(!fixed){
      const com=copy(body.worldCom());
      const v=state.linear?.clone()||V(),spin=state.angular?.clone()||V();
      if(state.com)v.add(V().crossVectors(spin,com.clone().sub(state.com)));
      // Retain the velocity at the fragment's centre of mass. The fork
      // gives a small kick at separation. All subsequent motion is gravity,
      // friction and contacts, including the rocking of an uneven chassis.
      if(impulse){
        const {dir,bit}=impulse,whole=tag.kind==='car'&&group.some(p=>p.slot===0);
        const torque=V(dir.z,0,-dir.x),load=clamp(bit.amount||1,.18,1.22);
        if(whole){
          v.y-=.003*load;
          if(bit.wheel){
            const offset=bit.center.clone().multiply(state.scale).applyQuaternion(state.rotation);
            spin.add(V(offset.z,0,-offset.x).normalize().multiplyScalar(.012*load));
          }else spin.addScaledVector(torque,.004*load);
        }else if(['tree','sign','pole'].includes(tag.kind)&&group[0].ids.length>86){
          // The actual impulse is applied below, at the torn end of the
          // trunk. Lighter twigs get carried away with the small debris.
        }else if(tag.kind==='tower'&&impulse.wasFixed&&group[0].size.y>12){
          // Rotate around the failed footing. A spin about the tank's
          // centre alone drives the legs backwards into their stumps.
          const tip=.49;
          spin.addScaledVector(torque,tip);
          v.addScaledVector(dir,tip*(com.y-state.position.y));
        }else if(tag.kind==='fence'){
          // Let the torn plank follow the tool out of its narrow slot.
          v.addScaledVector(dir,-.44*Math.max(.84,load));
          spin.addScaledVector(torque,-.76*Math.max(.84,load));
        }else if(bit.wheel&&group[0].wheel){
          spin.addScaledVector(torque,.159*load);
        }else{
          const tall=tag.kind==='tree'||tag.kind==='pole'||tag.kind==='sign';
          spin.addScaledVector(torque,(tall?.247:.63)*load);
          spin.y+=.096*load;
          v.addScaledVector(dir,(tall?.283:.197)*load);
          v.y+=.008*load;
        }
      }
      body.setLinvel(v,true);body.setAngvel(spin,true);
      if(impulse&&['tree','sign','pole'].includes(tag.kind)&&group[0].ids.length>86&&!state.angular?.lengthSq()){
        const {dir,bit}=impulse;
        const point=bit.center.clone().multiply(state.scale).applyQuaternion(state.rotation).add(state.position);
        if(point.y<com.y){
          const speed=tag.kind==='sign'?.49:.22;
          const pull=dir.clone().multiplyScalar(-speed*clamp(bit.amount||1,.73,1.19)*body.mass());
          body.applyImpulseAtPoint(pull,point,true);
          // Tip a tall crown across the rim of its stump. A horizontal
          // limb already has leverage from the weight of its leaves.
          if(tag.arbor&&impulse.wasFixed&&group[0].size.y>.58*tag.h&&com.y-point.y>1.45){
            const tip=.21;
            body.setAngvel(copy(body.angvel()).addScaledVector(V(dir.z,0,-dir.x),tip),true);
            body.setLinvel(copy(body.linvel()).addScaledVector(dir,tip*(com.y-point.y)),true);
          }
          // A tall, cylindrical post needs to clear its narrow stump.
          // Give only a fully severed shaft a small roll with the pull.
          if(tag.kind==='pole'&&com.y-point.y>1){
            body.setAngvel(copy(body.angvel()).addScaledVector(V(dir.z,0,-dir.x),.2),true);
          }
        }
      }
      if(!impulse&&state.sleep)body.sleep();
    }
    scene.add(root);root.updateMatrixWorld(true);
    rigs.add(rig);tag.rigs.add(rig);
    if(!fixed&&rig.shapes.length>1){
      rig.envelope=new T.Box3();
      for(const s of rig.shapes)rig.envelope.union(s.bounds);
    }
    return rig;
  }
  function remove(rig,keepBody=false){
    if(!keepBody)w.removeRigidBody(rig.body);
    rig.root.removeFromParent();
    rigs.delete(rig);rig.tag.rigs.delete(rig);
  }
  map.obstacles=walkingSurfaces(map,tags,rigs);
  // Keep the expensive street shadow refresh off the contact frame.
  // The dedicated fork map already updates continuously during the pull.
  let dirty=false,foliage=false,localChange=null;
  // Keep the previous patch in place until stamp has checked every
  // changed ray fits. Two changes before the next step need a full pass.
  function localShadow(center,radius,step){
    if(dirty||localChange||!lights.moving?.local||!(radius>0))return false;
    localChange={center,radius,step};
    return true;
  }
  function refresh(tag){
    dirty=true;foliage||=tag.kind==='tree'||tag.kind==='bush';
  }
  function detach(source,camera,cut){
    const tag=source.tag,old=source.rig;
    if(old)old.root.updateMatrixWorld();
    const matrix=(old?.root.matrixWorld||tag.frame);
    const {bit,parts}=cut;
    if(!bit){discard();return null}
    if(tag.cord){discard();return lines.cut(source,cut)}
    if(pending&&(pending.cut!==cut||pending.old!==old||pending.source!==source))discard();
    const plan=pending;pending=null;
    const state=old?motion(old):initial(tag);
    const previous=old?old.group:tag.parts.filter(p=>!p.empty);
    const snapshot=tag.rigs?[...tag.rigs].map(r=>({state:motion(r),group:r.group})):null;
    const groups=plan?.groups||component(previous.filter(p=>p!==source).concat(parts));
    const edits=plan?plan.edits:roofEdits(source,parts);
    const updated=edits&&updateRoof(old,edits,groups[0]);
    if(old)remove(old,!!updated);
    else{
      touched.add(tag);tag.rigs=new Set();hideSource(tag,true);
      for(const c of tag.colliders||[])w.removeCollider(c,true);
      tag.colliders=[];
    }
    source.rig=null;source.root.removeFromParent();
    // An undo snapshot keeps the CPU arrays. Return inactive GPU buffers
    // immediately, while letting unchanged trim share its geometry.
    const reused=new Set(parts.flatMap(p=>p.root.children.map(m=>m.geometry)));
    for(const m of source.root.children)releaseCut(m,reused.has(m.geometry));
    const center=bit.center.clone().applyMatrix4(matrix);
    const dir=center.clone().sub(camera.position).setY(0).normalize();
    // The camera can be on the other side of town when a save reloads.
    // Use the recorded cut direction to tip the same pole the same way.
    if((tag.kind==='pole'||tag.kind==='tower')&&cut.tool?.params?.[1]){
      dir.fromArray(cut.tool.params[1]).transformDirection(matrix).setY(0).normalize().negate();
      if(!dir.lengthSq())dir.set(.6,0,.8);
    }
    // The fork pulls sideways as it rolls over. A severed trunk carries
    // this lateral velocity into its first contacts.
    if(tag.kind==='tree')dir.applyAxisAngle(V(0,1,0),.197);
    for(const [i,group] of groups.entries())makeRig(group,state,{dir,bit,wasFixed:!old||old.fixed},updated||plan?.prepared[i]);
    const restoreLines=lines.follow(tag);
    // A fixed structure with no severed pieces changes only the rays
    // through the bite. Trees, overhead wires and moving props can
    // change well outside the cutter, so keep their full refresh.
    const stationary=['house','fence','mailbox','hydrant','sign','tower'].includes(tag.kind)&&
      !tag.live&&!tag.uprooted&&(!old||old.fixed)&&groups.length===1&&
      parts.length===1&&parts[0].fixed&&!cut.crumbs&&!cut.loose?.length&&bit.tool;
    const radius=stationary?Math.max(3*bit.tool.r,(bit.tool.max||0)+(bit.tool.o?.distanceTo(bit.center)||0),
      bit.size?bit.size.length()*.5:0)*matrix.getMaxScaleOnAxis()+.08:0;
    if(!stationary||!localShadow(center,radius,tag.kind!=='house'))refresh(tag);
    function undo(){
      for(const r of [...tag.rigs])remove(r);
      const back=new Set(source.root?.children.map(m=>m.geometry));
      for(const p of parts)for(const m of p.root.children)releaseCut(m,back.has(m.geometry));
      if(snapshot){
        for(const {state,group} of snapshot)makeRig(group,state);
      }else{
        for(const part of tag.parts){part.rig=null;part.root?.removeFromParent()}
        tag.rigs=null;touched.delete(tag);hideSource(tag,false);still(tag);
      }
      restoreLines();refresh(tag);
    }
    return {bit,state,center,loose:cut.loose,edges:parts.map(p=>p.root),undo,release:()=>disposePayload(bit)};
  }
  function freeze(rig){
    if(rig.tag.cord)return lines.freeze(rig);
    const state=motion(rig),{group,tag}=rig;
    remove(rig);refresh(tag);
    return ()=>{makeRig(group,state);refresh(tag)};
  }
  function undermine(x,z,tool){
    if(tool.r>smallCut||tool.box.max.y<-.6||tool.box.min.y>.44||
       Math.abs(x)>halfX+tool.max||Math.abs(z)>halfZ+tool.max){
      dirty=true;
      const restoreLines=tool.r>smallCut?lines.excavate(tool):null;
      foliage||=tool.r>smallCut;return ()=>{restoreLines?.();shadow(true)};
    }
    const restoreGround=()=>{
      const a=tool.box.min,b=tool.box.max;
      for(let u=Math.max(minX,cellStart(a.x));u<Math.min(b.x,halfX);u+=4)
        for(let v=Math.max(minZ,cellStart(a.z));v<Math.min(b.z,halfZ);v+=4)
          if(Math.hypot(clamp(x,u,u+4)-x,clamp(z,v,v+4)-z)<tool.max)patch(u,v,tool.r);
    };
    restoreGround();
    const restoreLines=[],restores=[];
    for(const tag of foundations.get(tileKey(cellStart(x),cellStart(z)))||[]){
      const under=tag.blocks.some(([a,b,c,d])=>d==null?
        Math.hypot(a-x,b-z)<tool.r*1.18&&map.drop(a,b)>.067:
        Math.hypot(clamp(x,a,c)-x,clamp(z,b,d)-z)<tool.r);
      if(!under||tag.parts.every(p=>p.empty))continue;
      const was=tag.uprooted;
      if(tag.rigs){
        const groups=[...tag.rigs].map(r=>({state:motion(r),group:r.group}));
        restores.push(()=>{
          for(const r of [...tag.rigs])remove(r);
          tag.uprooted=was;
          for(const {state,group} of groups)makeRig(group,state);
          refresh(tag);
        });
        if(!tag.uprooted){
          tag.uprooted=true;
          for(const r of [...tag.rigs])if(r.fixed){
            const state=motion(r);
            remove(r);makeRig(r.group,state);
          }
        }
        for(const r of tag.rigs)r.body.wakeUp();
      }else{
        carve(tag);
        tag.uprooted=true;tag.rigs=new Set();touched.add(tag);
        hideSource(tag,true);
        for(const c of tag.colliders||[])w.removeCollider(c,true);
        tag.colliders=[];
        makeRig(tag.parts.filter(p=>!p.empty),initial(tag));
        restores.push(()=>{
          for(const r of [...tag.rigs])remove(r);
          for(const p of tag.parts){p.rig=null;p.root?.removeFromParent()}
          tag.uprooted=was;tag.rigs=null;touched.delete(tag);hideSource(tag,false);still(tag);
        });
      }
      restoreLines.push(lines.follow(tag));refresh(tag);
    }
    // The wider valley materials use only the main sun. Keep the
    // entire cutter and a margin for torn edges within the street.
    const radius=Math.max(3*tool.r,tool.max)+.35;
    if(!localSupports||!tool.o||Math.abs(tool.o.x)+radius>halfX||Math.abs(tool.o.z)+radius>halfZ||
       !localShadow(tool.o,radius,true))dirty=true;
    return ()=>{restoreGround();for(const f of restores)f();for(const f of restoreLines.reverse())f();shadow()};
  }
  let accumulated=0,shadowWait=0,motionShadow=false,fullMotion=false;
  const swept=new T.Box3(),pieceBounds=new T.Box3(),span=new T.Sphere();
  function clearMotion(){
    swept.makeEmpty();motionShadow=fullMotion=false;
  }
  // Cover both poses, including any intermediate positions between shadow
  // samples. The collision proxy can omit trim or leaves, so use the actual
  // visible pieces in world space. Unknown or flexible shapes keep the sun.
  function sweepShadow(rig){
    motionShadow=true;
    if(fullMotion)return;
    if(!localSupports||!lights.moving?.local||rig.tag.live||rig.tag.cord){
      fullMotion=true;return;
    }
    for(const p of rig.group){
      if(!p.bounds||p.bounds.isEmpty()){fullMotion=true;return}
      swept.union(pieceBounds.copy(p.bounds).applyMatrix4(p.root.matrixWorld));
    }
  }
  function drawMotion(){
    if(!motionShadow)return;
    // The valley shader uses only the full map. At street angles each
    // metre of drop adds at most one metre on either horizontal axis.
    // Include the projected shadow all the way to the bottom of the cut.
    const {center,radius}=swept.getBoundingSphere(span);
    const reach=Math.max(0,center.y-base)+2*radius+.3;
    if(!fullMotion)for(const rig of rigs)if(rig.tag.cord){fullMotion=true;break}
    const local=lights.moving?.local;
    const inside=Math.abs(center.x)+reach<halfX&&Math.abs(center.z)+reach<halfZ;
    if(fullMotion||swept.isEmpty()||(!(inside&&local?.stamp(center,radius+.1))&&!local?.sweep?.(swept)))shadow();
    clearMotion();
  }
  // Save files contain cuts, not trajectories. Let released props land
  // during loading and the opening menu, using the same contacts and
  // timestep as play. Keep the menu silent and never bank missed time.
  // A later trip back to the title must leave live objects paused.
  let remaining;
  function settle(seconds){
    // Joining or leaving co-op can replay cuts over several menu frames.
    // Only the explicit call at the end of a restore may start the clock.
    if(remaining==null){
      if(seconds==null)return false;
      remaining=8;
    }
    if(remaining<=0)return false;
    const until=performance.now()+(seconds==null?2:12);
    const step=w.timestep;
    let n=Math.max(1,Math.round((seconds??.09)/step));
    do{
      remaining-=step;
      if(!advance(step,true)){remaining=0;break}
    }while(--n>0&&remaining>0&&performance.now()<until);
    return remaining>0;
  }
  function update(dt){
    if(dt>0)remaining=0;
    advance(dt,false);
  }
  function advance(dt,silent){
    const step=localChange?.step;
    if(localChange){
      // Draw the small patch on the following frame, after the new
      // meshes have been uploaded. A second change needs a full pass.
      if(!dirty&&!lights.moving?.local?.stamp(localChange.center,localChange.radius))dirty=true;
      localChange=null;
    }
    const changed=dirty||step;
    if(dirty){shadow(foliage);dirty=foliage=false;clearMotion()}
    if(!rigs.size||map.place.id==='earth')return false;
    if(localSupports&&!supportMovingPieces(dt)&&!changed){
      drawMotion();
      lines.update(dt);
      // A wire can keep swinging after the post has stopped.
      if(silent)for(const rig of rigs)if(rig.tag.cord)return true;
      return false;
    }
    accumulated+=Math.min(.089,dt);
    while(accumulated>=w.timestep){
      w.step();accumulated-=w.timestep;
      for(const rig of rigs){
        if(rig.fixed||rig.body.isSleeping())continue;
        const velocity=rig.body.linvel(),impact=velocity.y-rig.speed;
        rig.speed=velocity.y;rig.time+=w.timestep;
        if(!silent&&impact>1.08&&rig.time-rig.lastBang>.17){
          rig.lastBang=rig.time;audio?.impact(rig.tag.kind,impact,rig.body.worldCom());
        }
      }
    }
    for(const rig of rigs){
      if(rig.fixed)continue;
      const pos=rig.body.translation(),q=rig.body.rotation(),root=rig.root;
      const a=root.quaternion;
      const d=(a.x-q.x)**2+(a.y-q.y)**2+(a.z-q.z)**2+(a.w-q.w)**2;
      const delta=root.position.distanceToSquared(pos)+d;
      if(!(delta>.000000012))continue;
      sweepShadow(rig);
      root.position.copy(pos);root.quaternion.set(q.x,q.y,q.z,q.w).normalize();root.updateMatrixWorld(true);
      sweepShadow(rig);
    }
    lines.update(dt);
    shadowWait+=dt;
    if(motionShadow&&shadowWait>.044){
      drawMotion();shadowWait=0;
    }
    return true;
  }
  function reset(){
    discard();lines.reset();
    for(const rig of [...rigs]){
      remove(rig);
      for(const p of rig.group){
        p.rig=null;p.root.removeFromParent();
        for(const o of p.root.children)releaseCut(o);
      }
    }
    for(const tag of touched){
      for(const p of tag.parts){p.rig=null;p.root?.removeFromParent()}
      tag.rigs=null;tag.uprooted=false;hideSource(tag,false);still(tag);
    }
    touched.clear();localChange=null;dirty=foliage=false;clearMotion();accumulated=shadowWait=0;
    remaining=undefined;
    if(localSupports){
      for(const columns of tiles.values())for(const c of columns)w.removeCollider(c,true);
      tiles.clear();
    }else for(const [x,z] of reshaped.values())patch(x,z);
    reshaped.clear();shadow(true);
  }
  function prime(){
    // Restored bodies already exercise the solver. Stepping them here
    // would bypass swept supports, wire attachments and pose updates.
    if(rigs.size)return;
    const dummy=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(-1,.034,2.11));
    const grid=new Int32Array(8*8*3*3);
    for(let j=0;j<192;j++){grid[j*3]=j%8;grid[j*3+1]=Math.floor(j/64);grid[j*3+2]=(j>>3)%8}
    w.createCollider(R.ColliderDesc.voxels(grid,V(.05,.053,.05)),dummy);
    for(let i=0;i<15;i++)w.step();
    w.removeRigidBody(dummy);
  }
  function support(tag,h){tag.solidHeight=h;still(tag)}
  return {detach,freeze,undermine,update,settle,w,rigs,touched,prime,reset,prepare,discard,support};
}
