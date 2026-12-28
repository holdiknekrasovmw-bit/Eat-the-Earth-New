// The origin is the plate center. All distances are metres. This shot
// can be scrubbed in either direction, including through first contact.
import * as T from 'three/webgpu';
import {V,group,clamp,fade,mix,rng} from './lib.js';
import {track} from './neighbor-motion.js';
import {glide} from './gesture.js';
import {poseFor} from './arm.js';
import {upperArm,forearm} from './reach.js';
import {gripModel,gripScale,wristPoint} from './grip.js';
import {neighborFor} from './neighbors.js';
import {utensil,bend} from './flatware.js';
import {tools} from './cutlery.js';

const X=V(1,0,0),Y=V(0,1,0),contact=.68,seated=1.04,tear=1.19;
const heading=track([[0,.164],[.168,.315],[.438,1.128],[contact,1.535],[seated,1.467],
  [tear,1.481],[1.502,1.691],[1.968,1.922],[2.513,1.864],[3.23,1.778],[4.14,1.829],[4.67,1.54],[5.6,1.05]]);
const pitch=track([[0,.041],[.097,.14],[.307,.298],[.523,.901],[contact,1.027],[.79,1.013],[seated,.921],
  [tear,.861],[1.42,.267],[1.84,-.124],[2.34,-.084],[3.44,-.106],[4.14,-.08],[4.93,.046],[5.6,.197]]);
const bank=track([[0,0],[.174,-.163],[.455,-.353],[contact,-.372],[seated,-.213],
  [tear,-.266],[1.55,-.965],[1.971,-1.334],[2.32,-1.227],[3.116,-1.614],[3.674,-1.476],
  [4.14,-1.403],[4.68,-.881],[5.6,-.34]]);
function orientation(t,n){
  const a=heading(t),p=pitch(t),s=Math.cos(p),b=fade(.167,.588,t)*(1-fade(tear,1.73,t));
  return poseFor(V(-Math.sin(a)*s,-Math.sin(p),-Math.cos(a)*s),Y.clone().lerp(n,b).normalize(),bank(t));
}

// The fork is initially on the table. Open the curled fingers around
// the stem before the thumb opposes the index. The fingertips only wrap
// underneath once there is space between the handle and the table.
function grasp(palm){
  const parts=palm.children.slice(0,2).map(({geometry:g})=>{
    const {position:p,normal:n}=g.attributes;
    const base=p.array.slice(),normals=n.array.slice(),open=[],v=V();
    for(let i=0;i<p.count;i++){
      const {x,y,z}=v.fromBufferAttribute(p,i);
      const finger=fade(-324,-263,y)*fade(63,7,x);
      if(!finger)continue;
      const thumb=fade(-265,-230,y)*fade(1,13,z)*fade(-33,-4,x);
      const curl=fade(22,-13,x);
      const dx=mix(14+17*curl,7,thumb);
      const dy=mix(.12*(y+232),1,thumb);
      const dz=mix(-17-13*curl-.33*clamp(z,-20,20),8,thumb);
      open.push({i,x,y,z,dx:finger*dx,dy:finger*dy,dz:finger*dz,front:fade(-222,-195,y)});
    }
    return (front,rear)=>{
      if(!front&&!rear){p.array.set(base);n.array.set(normals)}
      else{
        for(const a of open){
          const u=mix(rear,front,a.front);
          p.setXYZ(a.i,a.x+u*a.dx,a.y+u*a.dy,a.z+u*a.dz);
        }
        g.computeVertexNormals();
      }
      p.needsUpdate=n.needsUpdate=true;
    };
  });
  let lastFront=0,lastRear=0;
  return t=>{
    const front=1-.52*glide(-.308,-.084,t)-.48*glide(.033,.157,t);
    const rear=1-glide(-.034,.197,t);
    if(front===lastFront&&rear===lastRear)return;
    for(const update of parts)update(front,rear);
    lastFront=front;lastRear=rear;
  };
}

// The palm can rotate around a resting stem. From liftoff it is fixed
// to the same collar as in play. Solve the forearm from that grip.
function handFor(handle,fork){
  const grip=group(handle),palm=group(grip);
  palm.scale.setScalar(gripScale*.001);
  palm.position.set(0,-21.6,bend(-9.5,-21.6)).multiply(fork.scale).add(V(.001,.0345,-.00555));
  const hand=gripModel(palm),spread=grasp(palm);
  const wrist=wristPoint.clone().multiply(palm.scale).add(palm.position);
  const W=V(),E=V(),S=V(.181,.186,.399),pole=V(),d=V(),o=V(),v=V();
  const q=new T.Quaternion(),inv=new T.Quaternion(),hinge=new T.Quaternion();
  const local=p=>p.sub(o).applyQuaternion(inv).sub(palm.position).divide(palm.scale);
  function update(t,force){
    grip.visible=t>-.89;
    if(!grip.visible)return;
    const reach=1-glide(-.89,-.103,t,.36,.46);
    inv.copy(handle.quaternion).invert();
    grip.position.set(.259*reach,.044*Math.sin(Math.PI*reach)+.061*reach,.187*reach)
      .applyQuaternion(inv).add(fork.position);
    const pinch=1-glide(.018,.155,t);
    hinge.setFromAxisAngle(X,-.157*pinch);
    grip.position.addScaledVector(Y,-.08).add(v.set(0,.08,0).applyQuaternion(hinge));
    grip.position.z+=.0022*pinch;
    grip.quaternion.setFromAxisAngle(Y,-1.293*(1-glide(-.031,.461,t))-.16*reach).premultiply(hinge);
    o.copy(grip.position).applyQuaternion(handle.quaternion).add(handle.position);
    q.copy(handle.quaternion).multiply(grip.quaternion);
    W.copy(wrist).applyQuaternion(q).add(o);
    d.subVectors(W,S);
    const length=d.length();
    d.normalize();
    const along=(upperArm**2-forearm**2+length**2)/(2*length);
    pole.set(.92,.156,.628).projectOnPlane(d).normalize();
    E.copy(S).addScaledVector(d,along).addScaledVector(pole,Math.sqrt(Math.max(0,upperArm**2-along**2)));
    inv.copy(q).invert();
    const brace=glide(.197,.493,t)*(.32+.611*force);
    if(t>=.197)spread(t);
    hand.update(local(E),local(v.copy(S)),V(.12,-1,.59).normalize().applyQuaternion(inv).divide(palm.scale),brace);
    if(t<.197)spread(t);
  }
  return {update,wear:id=>hand.wear(neighborFor(id))};
}

// Only the metal touches the tabletop. Calculate the resting height
// from the casting, including the underside of the raised collar.
function clearance(fork,rotation){
  const n=Y.clone().applyQuaternion(rotation.clone().invert()),p=V();
  let min=0;
  for(const mesh of fork.children)if(mesh.visible){
    const a=mesh.geometry.attributes.position;
    for(let i=0;i<a.count;i++)
      min=Math.min(min,p.fromBufferAttribute(a,i).multiply(fork.scale).add(fork.position).dot(n));
  }
  return -min;
}

// Aim the actual leading rail at the glazed rim. Insertion binds the
// piece to the fork. The following wrist turn rotates that rigid frame.
function approach(fork,plate){
  const {normal:n,point}=plate;
  const home=orientation(0,n),start=clearance(fork,home);
  const touch=orientation(contact,n),end=orientation(seated,n);
  const pointAtTip=p=>p.clone().multiply(fork.scale).add(fork.position);
  const lead=Math.max(...fork.rails.map(rail=>-pointAtTip(rail.at(-1)).applyQuaternion(touch).dot(n)));
  const impact=point.clone().addScaledVector(n,lead);
  const seat=point.clone().add(V(-.0064,-.0117,-.0031));
  const x=track([[0,.157],[.091,.162],[.223,.143],[.434,.072],[.589,.049],[contact,impact.x],
    [.781,impact.x-.0008],[.941,seat.x+.00067],[seated,seat.x],[tear,seat.x+.0014],
    [1.43,.062],[1.77,.068],[2.33,.048],[3.34,.044],[4.14,.049],[4.85,.169],[5.6,.367]]);
  const y=track([[0,start],[.048,start],[.123,.024],[.401,.131],[.514,.097],[contact,impact.y],
    [.749,impact.y-.00144],[.792,impact.y-.00182],[.959,seat.y+.00021],[seated,seat.y],
    [1.148,seat.y+.00077],[tear,seat.y+.00276],[1.26,.036],[1.456,.105],[1.898,.187],
    [2.25,.181],[3.19,.192],[4.14,.183],[4.816,.074],[5.6,.059]]);
  const z=track([[0,.014],[.094,.017],[.374,.059],[.596,.096],[contact,impact.z],
    [.815,impact.z-.00054],[seated,seat.z],[tear,seat.z+.00116],[1.553,.139],[2.011,.16],
    [2.602,.143],[3.33,.146],[4.14,.145],[4.835,.207],[5.6,.421]]);
  const bite=plate.bite,origin=bite.position.clone(),original=bite.quaternion.clone();
  const unseat=end.invert(),delta=new T.Quaternion();
  return (t,handle)=>{
    handle.position.set(x(t),y(t),z(t));
    handle.quaternion.copy(orientation(t,n));
    if(t<seated){
      bite.position.copy(origin);bite.quaternion.copy(original);
    }else{
      delta.copy(handle.quaternion).multiply(unseat);
      bite.quaternion.copy(delta).multiply(original);
      bite.position.subVectors(origin,seat).applyQuaternion(delta).add(handle.position);
    }
  };
}

// The porcelain is a thin icing shell. Sample the four curved tines
// in the plate's original frame so each leaves a dent only on contact.
function yielding(plate,handle,fork){
  const {bite,point,normal:n}=plate,coat=plate.coat||bite.getObjectByName('Glaze');
  const back=bite.getObjectByName('Red velvet'),origin=bite.position.clone();
  const surfaces=[coat,back].filter(Boolean);
  const indent=fork.rails.map(()=>({site:V(),depth:0}));
  const p=V(),q=V(),d=V(),inverse=new T.Quaternion(),axis=new T.Quaternion(),anchor=V();
  const buffers=surfaces.map(mesh=>{
    const g=mesh.geometry,{position:a,normal:b}=g.attributes;
    const base=a.array.slice(),smooth=b.array.slice(),links=[],rim=back?.geometry.attributes.position;
    a.setUsage(T.DynamicDrawUsage);b.setUsage(T.DynamicDrawUsage);
    for(let i=0;i<a.count;i++){
      p.fromBufferAttribute(a,i);
      let distance=mesh===back?0:.009**2;
      // Match both surfaces at their shared boundary. Propagate the
      // pull only a few millimetres into the unbroken icing.
      if(distance&&rim)for(let k=0;k<rim.count;k+=3){
        const x=p.x-rim.getX(k),z=p.z-rim.getZ(k);
        distance=Math.min(distance,x*x+z*z);
      }
      const weight=1-fade(.0012,.008,Math.sqrt(distance));
      const delay=.044*clamp(.5+(.4*p.z-.916*p.x)/.048,0,1);
      const shell=mesh===coat&&!weight&&p.add(origin).sub(point).dot(n)>-.006;
      if(weight||shell)links.push({i,weight,delay,shell});
    }
    return {g,a,b,base,smooth,links,baseNormals:smooth.slice()};
  });
  let applied=false;
  return t=>{
    const time=clamp(t,contact,1.405);
    if(time===applied)return;
    const reset=time===contact;
    if(reset&&applied===false){applied=time;return}
    applied=time;
    inverse.copy(bite.quaternion).invert();
    axis.copy(inverse).multiply(handle.quaternion);
    anchor.subVectors(handle.position,bite.position).applyQuaternion(inverse);
    for(const [i,path] of fork.rails.entries()){
      const mark=indent[i];
      mark.depth=0;
      let prior=0;
      for(let k=path.length-1;k>=0;k--){
        fork.railPoint(p,i,k).multiply(fork.scale).add(fork.position).applyQuaternion(axis).add(anchor);
        const depth=-d.copy(p).add(origin).sub(point).dot(n);
        if(depth<0&&prior>0){
          mark.site.lerpVectors(q,p,prior/(prior-depth));
          break;
        }
        if(depth>mark.depth){mark.depth=depth;mark.site.copy(p)}
        prior=depth;q.copy(p);
      }
    }
    for(const {g,a,b,base,smooth,links,baseNormals} of buffers){
      a.array.set(base);
      if(reset)b.array.set(smooth);
      else{
        for(const site of links){
          const {i,shell,weight,delay}=site;
          p.fromArray(base,3*i);
          let dent=0;
          if(shell)for(const mark of indent){
            if(!mark.depth)continue;
            d.subVectors(p,mark.site).projectOnPlane(n);
            const scale=fade(0,.0058,mark.depth)*(1-.52*fade(tear,1.39,time));
            dent=Math.max(dent,scale*(1-fade(.0008,.0051,d.length())));
          }
          const pull=time>seated?weight*(1-fade(tear+delay,tear+delay+.038,time)):0;
          if(pull){
            // Stretch away from the plate, then let go progressively
            // around the torn lip. Do not slide the load on the fork.
            d.copy(p).add(origin).sub(bite.position).applyQuaternion(inverse).sub(p).clampLength(0,.0047);
            p.addScaledVector(d,pull);
          }
          site.blend=Math.min(1,3*dent+pull*fade(seated,tear,time));
          a.setXYZ(i,p.x-.0029*n.x*dent,p.y-.0029*n.y*dent,p.z-.0029*n.z*dent);
        }
        g.computeVertexNormals();
        baseNormals.set(smooth);
        for(const {i,blend} of links)if(blend)
          p.fromArray(smooth,i*3).lerp(q.fromBufferAttribute(b,i),blend).normalize().toArray(baseNormals,i*3);
        b.array.set(baseNormals);
      }
      a.needsUpdate=b.needsUpdate=true;
    }
  };
}

// Crumbs break from the exposed sponge and land in the flat center
// of the plate. Evaluate the flight and a short bounce analytically.
function crumbs(root){
  const rand=rng(0xb175),count=18;
  const bits=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:.89}),count);
  root.add(bits);bits.name='Crumbs from the plate';bits.frustumCulled=false;
  const poses=[],obj=new T.Object3D(),gravity=9.81;
  for(let i=0;i<count;i++){
    const side=rand.range(-.015,.015),r=rand.range(.00046,.00161);
    const start=V(.03+.916*side,rand.range(.016,.024),.069-.4*side);
    const floor=.0123+.79*r,finish=V(rand.range(-.028,.031),floor,rand.range(-.018,.046));
    const up=rand.range(.168,.493),landing=Math.sqrt(up*up+2*gravity*(start.y-floor));
    const flight=(up+landing)/gravity,bounce=.31*landing/gravity;
    const delay=tear+.057*(.5-side/.03)+rand.range(0,.023);
    poses.push({r,start,finish,up,flight,bounce,delay});
    bits.setColorAt(i,new T.Color(rand.pick([0x922322,0xa42829,0xcd3638,0x681616,0xffe6ae])));
  }
  let still=false;
  return {bits,update(t){
    bits.visible=t>=tear;
    if(!bits.visible){still=false;return}
    if(t>1.59&&still)return;
    still=t>1.59;
    for(const [i,a] of poses.entries()){
      const u=clamp(t-a.delay,0,a.flight+a.bounce),d=u-a.flight;
      obj.position.lerpVectors(a.start,a.finish,u/(a.flight+a.bounce));
      obj.position.y=d<0?a.start.y+u*(a.up-.5*gravity*u):a.finish.y+.5*gravity*d*(a.bounce-d);
      obj.rotation.set(i+u*16,i*3-u*33,u*39);
      const size=a.r*fade(0,.011,u);
      obj.scale.set(size*.83,size,size*1.1);
      obj.updateMatrix();bits.setMatrixAt(i,obj.matrix);
    }
    bits.instanceMatrix.needsUpdate=true;
  }};
}

export function birthdayFork(root,plate,{environment,ceramic=false}={}){
  const handle=group(root,0,0,0,0,'The first forkful'),fork=utensil();
  handle.add(fork);fork.fit(tools[0]);
  fork.scale.set(.000394,.00057,.000443);
  fork.position.copy(fork.rails[1].at(-1)).lerp(fork.rails[2].at(-1),.5).multiply(fork.scale).negate();
  if(environment)fork.setReflections(environment);
  else for(const material of new Set(fork.children.map(c=>c.material)))material.metalness*=.69;
  const hand=handFor(handle,fork),motion=approach(fork,plate);
  const yieldRim=ceramic?null:yielding(plate,handle,fork),scatter=ceramic?null:crumbs(root);
  const inverse=new T.Quaternion(),normal=V();
  // The second wish puts the original glaze back. Replay the very same
  // approach up to the first point of contact, then let the two taps
  // rebound from the solid rim. Only the metal flexes on the second pass.
  const bounce=track([[0,0],[.054,.0092],[.168,.028],[.286,.021],[.415,0],
    [.455,.006],[.59,.019],[.71,.022],[.985,.054],[1.36,.089],[1.93,.079],
    [2.45,.066],[3.31,.026]]);
  function tap(t){
    const u=t-contact;
    motion(Math.min(contact,t),handle);
    let force=0;
    if(u>=0){
      const second=.415;
      const retreat=glide(.615,1.54,u);
      const rest=glide(1.8,3.31,u);
      handle.position.addScaledVector(plate.normal,Math.max(0,bounce(u)));
      handle.position.x+=.046*retreat+.131*rest;
      handle.position.z+=.021*retreat+.055*rest;
      // First rebound is small and quick. Keep the tips together on
      // both strikes, then turn the empty fork upright to inspect it.
      const recoil=.12*Math.sin(Math.PI*glide(.005,second,u));
      handle.rotateX(.09*retreat);
      handle.quaternion.slerp(orientation(1.88,plate.normal),recoil+.82*retreat);
      force=.21*(1-fade(0,.049,u))+.14*fade(second-.006,second,u)*(1-fade(second,second+.04,u));
    }
    normal.copy(plate.normal).applyQuaternion(inverse.copy(handle.quaternion).invert());
    fork.deflect(force,normal,[1,1,1,1]);
    hand.update(t,force);
  }
  function update(t){
    if(ceramic)return tap(t);
    motion(t,handle);
    const force=glide(contact,.807,t)*(1-.47*glide(.8,.892,t))+.395*glide(.891,1.16,t);
    const load=force*(1-glide(tear,1.324,t));
    normal.copy(plate.normal).applyQuaternion(inverse.copy(handle.quaternion).invert());
    fork.deflect(load,normal,[1,1,1,1]);
    hand.update(t,load);
    yieldRim(t);scatter.update(t);
  }
  function dispose(){
    const assets=new Set();
    handle.traverse(m=>{
      if(m.isMesh){
        assets.add(m.geometry);assets.add(m.material);
        if(m.material.map)assets.add(m.material.map);
      }
    });
    for(const asset of assets)asset.dispose();
    if(scatter){
      const {bits}=scatter;
      bits.material.dispose();bits.geometry.dispose();bits.dispose();bits.removeFromParent();
    }
    handle.removeFromParent();
  }
  update(-1);
  return {update,wear:hand.wear,handle,dispose};
}
