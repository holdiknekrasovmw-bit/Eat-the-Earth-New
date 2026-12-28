// The automatic finale. Distances here are in cherry radii, with
// the same hand, steel, deflection and crumb material as the street.
import * as T from 'three/webgpu';
import {V,group,fade,mix,rng} from './lib.js';
import {track} from './neighbor-motion.js';
import {utensil,bend} from './flatware.js';
import {tools} from './cutlery.js';
import {gripModel,gripScale} from './grip.js';
import {poseFor} from './arm.js';
import {neighborFor} from './neighbors.js';
import {pastry} from './recipes.js';
import {splitCherry,chantilly} from './cherry.js';
import {birthdayCandle} from './candle.js';
import {birthdayView} from './birthday-cameras.js';

export const runtime=19.52;
export const blow=11.48,home=12.36,receipt=18.91;
const breakTime=2.04,liftTime=5.31;
const secondSeat=V(.217,-.217,-.201);
const seated=V(.278,-.054,.564);
const up=V(0,1,0);
const makerScale=27.4;
const candleScale=23,baseY=-.79;
const forkX=track([[.88,8.77],[1.22,2.17],[1.51,.944],[1.65,.628],[1.74,.54],[1.91,.288],
  [breakTime,seated.x],[2.126,.367],[2.266,.689],[2.62,1.31],[2.883,1.414],[3.124,1.354],
  [3.453,.78],[3.91,.235],[4.144,.548],[4.455,2.421],[4.592,2.606],[4.779,1.877],[5.006,1.009],
  [5.214,.355],[liftTime,secondSeat.x],[5.469,.464],[5.72,.895],[5.859,.887],
  [6.16,.405],[6.41,.234],[6.7,2.78],[6.981,8.94]]);
const forkY=track([[.88,.112],[1.22,.35],[1.523,.137],[1.714,-.079],[1.94,-.076],
  [breakTime,seated.y],[2.142,-.011],[2.463,.26],[2.828,.446],[3.119,.391],
  [3.46,.005],[3.864,-.663],[4.19,-.458],[4.564,-.186],[4.956,-.359],[5.222,-.251],
  [liftTime,secondSeat.y],[5.586,.443],[5.717,.536],[5.914,.102],[6.165,-1.861],
  [6.367,-3.121],[6.491,-2.45],[6.647,-.672],[7.012,-.73]]);
const forkZ=track([[.88,2.29],[1.22,1.56],[1.491,1.216],[1.66,.893],[1.737,.803],
  [1.938,.554],[breakTime,seated.z],[2.183,1.02],[2.6,1.583],[3.025,1.89],
  [3.365,3.19],[3.885,6.8],[4.184,3.871],[4.524,1.937],[4.801,.336],[5.033,-.054],
  [5.22,-.176],[liftTime,secondSeat.z],[5.671,1.009],[5.86,1.648],[6.134,4.834],[6.375,6.881],
  [6.566,4.14],[6.75,2.401],[7.012,1.971]]);
const yaw=track([[.89,.707],[1.36,.96],[1.685,.815],[breakTime,.784],[2.251,.85],
  [2.828,1.75],[3.099,1.804],[3.6,1.16],[3.98,1.008],[4.526,1.057],[4.995,1.33],[liftTime,1.406],
  [5.757,1.249],[6.208,1.123],[6.44,1.117],[6.948,.864]]);
const pitch=track([[.89,.165],[1.45,-.158],[1.785,-.056],[breakTime,.133],
  [2.348,.229],[2.898,.15],[3.39,.18],[3.859,.04],[4.485,.208],[4.92,-.013],[liftTime,.053],
  [5.764,.125],[6.278,-.31],[6.734,.216]]);
const roll=track([[.967,-.271],[1.641,-.584],[breakTime,-.265],[2.418,-.376],
  [2.891,-.604],[3.42,-.363],[4.535,-.482],[4.98,-.197],[liftTime,-.125],
  [5.758,-.278],[6.234,-.859],[6.89,-.323]]);
const orientation=time=>{
  const y=yaw(time),p=pitch(time),s=Math.cos(p);
  return poseFor(V(-Math.sin(y)*s,Math.sin(p),-Math.cos(y)*s),up,roll(time));
};
const gripAtBreak=orientation(breakTime).invert();
const gripAtLift=orientation(liftTime).invert();
const restingTilt=new T.Quaternion().setFromAxisAngle(up,-.086);

function instrument(scene){
  const handle=group(scene),fork=utensil();
  handle.add(fork);fork.fit(tools[0]);
  fork.scale.set(.000394,.00057,.000443).multiplyScalar(makerScale);
  fork.position.set(0,0,-bend(-9.5,0)).multiply(fork.scale);
  for(const material of new Set(fork.children.map(o=>o.material))){
    material.metalness*=.70;
    material.roughness+=.036;
  }
  const palm=group(handle);
  palm.scale.setScalar(gripScale*.001*makerScale);
  palm.position.set(0,-21.6,bend(-9.5,-21.6)).multiply(fork.scale).add(fork.position)
    .addScaledVector(V(.001,.0345,-.00555),makerScale);
  const fore=V(-8,-723,-94),arm=V(-195,-1080,-274),toward=V(0,-1141,186);
  const force=V(.14,0,-.87),coverage=[.84,1,.96,.79];
  let previous,grip;
  function wear(id){
    grip??=gripModel(palm);
    grip.wear(neighborFor(id));previous=undefined;
  }
  function move(time,load){
    handle.visible=time>.887&&time<6.981;
    handle.position.set(forkX(time),forkY(time),forkZ(time));
    handle.quaternion.copy(orientation(time));
    if(previous!==load){
      grip?.update(fore,arm,toward,.12+load*.8);
      fork.deflect(.79*load,force,coverage);
      previous=load;
    }
  }
  return {handle,fork,move,wear};
}

// Pin a crease to each of the actual four rails, in the piece's frame.
// The icing dimples as the tines enter and eases off just after release.
function indent(surface,fork,second=false){
  const geometry=surface.geometry,{position:p,normal:n}=geometry.attributes;
  const near=second?secondSeat:seated,grip=second?gripAtLift:gripAtBreak;
  const touch=second?[5.030,5.027,5.038,5.065]:[1.865,1.758,1.723,1.704];
  const smooth=n.array.slice(),bent=smooth.slice(),coords=p.array.slice();
  const normal=V(),v=V(),press=[];
  const axis=V(0,1,0).applyQuaternion(grip.clone().invert());
  if(second)axis.applyQuaternion(restingTilt.clone().invert());
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    if(second)v.applyQuaternion(restingTilt);
    v.sub(near).applyQuaternion(grip).sub(fork.position).divide(fork.scale);
    let distance=Infinity,tine=0;
    for(let k=0;k<fork.rails.length;k++){
      const x=fork.rails[k][0].x;
      const d=Math.hypot((x-v.x)/7,(v.z-bend(x,v.y))/10);
      if(d<distance){tine=k;distance=d}
    }
    const w=fade(2.86,.17,distance)*fade(-90,-47,v.y)*fade(5,-13,v.y);
    if(!w)continue;
    const depth=w*(second?.047:.066);
    press.push([i,depth,touch[tine]]);
    v.fromArray(coords,i*3).addScaledVector(axis,depth);
    p.setXYZ(i,v.x,v.y,v.z);
  }
  // Find the change in specular normals at full compression once.
  // Animate only the contact area, preserving the matched rim normals.
  geometry.computeVertexNormals();
  for(const [i,depth] of press){
    v.fromArray(smooth,i*3).lerp(normal.fromBufferAttribute(n,i),Math.min(1,78*depth)).normalize();
    v.toArray(bent,i*3);
  }
  p.array.set(coords);n.array.set(smooth);
  let previous=0;
  return (time,load)=>{
    if(!load&&!previous)return;
    previous=load;
    for(const [i,depth,start] of press){
      const w=load*fade(start,start+.072,time);
      v.fromArray(coords,i*3).addScaledVector(axis,depth*w);
      p.setXYZ(i,v.x,v.y,v.z);
      v.fromArray(smooth,i*3);
      if(w)v.lerp(normal.fromArray(bent,i*3),w).normalize();
      n.setXYZ(i,v.x,v.y,v.z);
    }
    p.needsUpdate=true;n.needsUpdate=true;
  };
}

function scatter(scene){
  const count=34,rand=rng(40212),specs=[];
  const crumbs=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:.87}),count);
  const seat=new T.Object3D();
  crumbs.name='Velvet crumbs';crumbs.frustumCulled=false;scene.add(crumbs);
  for(let i=0;i<count;i++){
    const a=rand()*Math.PI*2;
    specs.push([a,rand()*.095,rand()*.019+.009,rand()*1.85,rand()*.678]);
    crumbs.setColorAt(i,new T.Color([0xba3243,0x821323,0xffe8c2,0xa81727][i%4]));
  }
  return t=>{
    const age=t-breakTime;
    crumbs.visible=age>0&&age<1.5;
    if(!crumbs.visible)return;
    for(const [i,[a,delay,r,speed,rise]] of specs.entries()){
      const u=age-delay,d=.52+u*speed;
      seat.position.set(.32+Math.cos(a)*d+u*.77,Math.sin(a)*d+rise*u-.71*u*u,.79+u*(1.3+rise));
      seat.rotation.set(a+12*u,i-6.29*u,-3.12*u);
      seat.scale.setScalar(Math.max(.00001,r*fade(0,.039,u)*fade(1.4,.55,u)));
      seat.scale.y*=1.265;
      seat.updateMatrix();crumbs.setMatrixAt(i,seat.matrix);
    }
    crumbs.instanceMatrix.needsUpdate=true;
  };
}

// A little of the cream follows the cherry as it lifts away. Draw
// the centre into a peak, leaving the foot of the rosette undisturbed.
function releaseCream(cream){
  const top=cream.getObjectByName('Piped cream'),g=top.geometry;
  const posed=g.clone(),p=posed.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const r=Math.hypot(x+.043,z-.072);
    const pull=fade(.741,.077,r)*fade(-1.01,-.79,y);
    if(pull)p.setXYZ(i,x+.208*pull,y+.198*pull*pull,z+.129*pull);
  }
  posed.computeVertexNormals();
  for(const key of ['position','normal'])g.morphAttributes[key]=[posed.attributes[key]];
  top.updateMorphTargets();
  const drag=track([[liftTime,0],[5.489,.51],[5.621,1],[5.748,.142],[5.872,.215],[6.618,0]]);
  return t=>{top.morphTargetInfluences[0]=drag(t)};
}

// The second candle was planted under the cherry. It rises out of
// the piped rosette and settles before the player makes a wish.
function spare(scene){
  const candle=birthdayCandle({spare:true}),{root}=candle;
  scene.add(root);
  const rise=track([[6.772,.038],[6.881,.167],[7.161,.968],[7.24,1.027],[7.389,.991],[7.568,1]]);
  const tilt=track([[6.779,-.116],[7.136,-.051],[7.311,.031],[7.528,-.009],[7.736,0]]);
  root.scale.setScalar(candleScale);
  return t=>{
    root.visible=t>6.772&&t<home;
    if(!root.visible)return;
    // Slide the full-height candle through the cream. Keep the striped
    // wax, wick and drips in model space as they emerge.
    const buried=.091*(1-rise(t)),depth=candleScale*buried,angle=tilt(t);
    root.position.set(depth*Math.sin(angle),baseY-depth*Math.cos(angle),0);
    root.rotation.z=angle;
    candle.update(t,t-blow,t-7.35,Math.min(.084,Math.max(0,buried)));
    candle.light.distance*=2.04; // cast a little light back onto the cream
  };
}

export function lastBite(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.056,85);
  const sun=new T.DirectionalLight(0xffe9d2,2.691);
  sun.position.set(-3.63,5.42,4.39);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-2.8,right:3.1,top:3.2,bottom:-2.24,near:1.6,far:13});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.setScalar(1280);
  sun.shadow.bias=-.00014;sun.shadow.normalBias=.0063;sun.shadow.radius=1.63;
  const rim=new T.DirectionalLight(0xffccd7,3.28);rim.position.set(2.93,4.47,-3.46);
  const edge=new T.DirectionalLight(0xabcafa,1.59);edge.position.set(-1.546,1.80,-3.21);
  const sky=new T.HemisphereLight(0xf7f8ff,0xffbeaa,1.688);
  scene.add(sun,sun.target,rim,edge,sky);
  const candle=spare(scene);
  const {fruit,piece,patch,shell,separate,stem}=splitCherry(pastry('velvet',true));
  const plate=group(scene),cream=chantilly(),release=releaseCream(cream);
  plate.add(fruit);scene.add(piece,cream);
  const {handle,fork,move,wear}=instrument(scene);
  const dent=indent(patch,fork),lift=indent(shell,fork,true),dust=scatter(scene);
  const delta=V(),spin=new T.Quaternion();
  function compose(t,frame){
    const {w,h,left,top,width,height}=frame;
    const card=t>=receipt;
    const settle=fade(receipt-.37,runtime-.089,t);
    // Pull back a little on tall screens, keeping both halves in shot.
    const tall=fade(1.113,.648,w/h);
    const turn=tall*fade(1.927,2.702,t)*fade(3.938,3.263,t);
    const scoop=fade(4.627,5.71,t)*fade(6.895,5.931,t);
    const wish=card?0:fade(6.399,8.382,t);
    const back=card?0:fade(9.27,home,t);
    const size=mix(Math.min((.72-.119*scoop)*h,(1.06-.242*turn-.225*tall*scoop)*w),
      Math.max(1,Math.min(height,1.17*width)),settle);
    const x=mix(w*(.5-.103*turn-.096*tall*scoop),left+width*.5,settle);
    const y=mix(h*(.452+.101*scoop+.048*wish),top+height*.5,settle);
    // Interpolate the frustum's height at the wick, rather than the
    // lens angle. At the cut its silhouette, pitch and smoke coincide
    // exactly with the other candle, despite the change of scale.
    const distance=birthdayView.distance*candleScale;
    const frustum=2*distance*Math.tan(birthdayView.fov*Math.PI/360);
    const D=mix(7.735,distance,back);
    camera.position.set(0,mix(.856,baseY+birthdayView.eye*candleScale,back),D+41*(1-fade(-.027,1.314,t))**2);
    camera.lookAt(0,mix(.267,baseY+birthdayView.target*candleScale,back),0);
    candle(t);
    sun.intensity=2.691-1.296*wish;
    edge.intensity=1.59+.39*wish;
    rim.intensity=3.28-1.269*wish;
    sky.intensity=1.688-.798*wish;
    camera.fov=360/Math.PI*Math.atan(mix(3.73*h/size,frustum,back)/(2*D));
    camera.aspect=w/h;
    camera.setViewOffset(w,h,w*.5-x,h*.5-y,w,h);
    camera.updateMatrixWorld();
    const load=fade(1.711,1.893,t)*fade(2.273,1.977,t);
    const lever=fade(5.009,5.284,t)*fade(6.33,5.516,t);
    move(t,load+.87*lever);
    dent(t,load);lift(t,lever*fade(5.698,5.369,t));dust(t);
    plate.rotation.set(-.06*fade(1.37,0,t),
      .374*fade(1.601,.048,t)-.086*fade(breakTime,3.414,t),
      -.138*fade(1.644,0,t)+.044*fade(breakTime,3.169,t),'YXZ');
    plate.position.set(-.277*fade(breakTime,2.86,t)*fade(4.62,3.584,t),.055*Math.sin(2.957*t)*fade(1.53,1,t),0);
    const press=load*fade(breakTime,1.926,t)+fade(5.014,5.201,t)*fade(liftTime,5.24,t);
    plate.position.x-=.026*press;plate.position.z=-.035*press;
    const age=Math.max(0,t-breakTime);
    const recoil=Math.max(0,t-liftTime);
    stem.rotation.z=.038*press-.056*Math.exp(-4.83*age)*Math.sin(17.7*age)
      +.096*Math.exp(-3.98*recoil)*Math.sin(15.8*recoil);
    release(t);
    cream.position.copy(plate.position);cream.rotation.copy(plate.rotation);
    const compression=lever*fade(5.558,liftTime,t)+.23*fade(6.8,7.1,t)*fade(7.402,7.179,t);
    cream.scale.y=1-.083*compression;cream.position.y-=.124*compression;
    plate.visible=t<6.244||card;
    if(t>liftTime&&!card){
      // A second, lower sweep takes the remaining cherry off the rosette.
      // Bake the contact at liftTime. Keep its orientation on the tines.
      spin.copy(handle.quaternion).multiply(gripAtLift);
      plate.position.copy(handle.position).sub(delta.copy(secondSeat).applyQuaternion(spin));
      plate.quaternion.copy(spin).multiply(restingTilt);
    }
    separate(t>breakTime);
    piece.visible=t<3.897;
    if(t<=breakTime){
      piece.position.copy(plate.position);piece.quaternion.copy(plate.quaternion);
    }else if(piece.visible){
      // Invariant seat. Move the fork first, then move the exact patch
      // of cake from the fruit around the same grip and through the lens.
      piece.quaternion.copy(handle.quaternion).multiply(gripAtBreak);
      piece.position.copy(handle.position).sub(delta.copy(seated).applyQuaternion(piece.quaternion));
    }
    scene.updateMatrixWorld(true);
    return settle;
  }
  return {scene,camera,compose,wear};
}
