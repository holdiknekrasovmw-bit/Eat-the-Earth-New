// A reverse shot on the same table. The guest, the loose fork and the
// party streamers all rise in the same light column at different speeds.
import * as T from 'three/webgpu';
import {uv,vec3} from 'three/tsl';
import {V,group,TAU,fade,mix,rng} from './lib.js';
import {reaction,liftoff,aboard} from './film-timing.js';
import {utensil} from './flatware.js';
import {mannequinHand} from './figure-hands.js';
import {neighborFor} from './neighbors.js';
import {track} from './neighbor-motion.js';

export function dessertFork(kit,environment){
  const fork=utensil();
  fork.setReflections(environment);
  for(const part of fork.children){kit.own(part.geometry);kit.own(part.material)}
  return fork;
}
// An open hand reaches for the table, closes on air, and tries again.
// The shoulder trails the camera, the two elbows extend at different times.
// The hands use the selected character's skin and the guests' finger rig.
function scrambling(root,kit,character){
  const c=neighborFor(character),body=group(root,0,0,0,0,'Reaching for the table');
  const hands=[1,-1].map(side=>{
    const arm=group(body),wrist=group(arm);
    arm.scale.x=side;
    wrist.scale.setScalar(.00102);
    const hand=mannequinHand(wrist,c,false,true);
    const skin=kit.mat(c.skin,.69);
    const fore=kit.spin(arm,skin,[[.026,-.017],[.029,0],[.029,.028],[.036,.127],[.042,.202],[.039,.25],[.03,.274]],32);
    const cuff=kit.spin(fore,kit.mat(c.shirt),[[.047,.163],[.052,.168],[.052,.187],[.054,.24],[.067,.42]],32);
    kit.spin(cuff,kit.mat(c.trim),[[.052,.169],[.0527,.174],[.0525,.179]],32);
    arm.traverse(o=>{
      if(!o.isMesh)return;
      kit.own(o.geometry);kit.own(o.material);
      o.castShadow=o.receiveShadow=false;
    });
    return {wrist,hand,fore};
  });
  const aim=V(),n=V(),axis=V(),basis=new T.Matrix4(),up=V(0,1,0);
  const reach=track([[0,0],[.21,.14],[.47,.89],[.62,1],[.93,.57],[1.3,.92],[1.79,.64],[2.18,.09]]);
  return (t,camera,tall)=>{
    body.position.copy(camera.position);body.quaternion.copy(camera.quaternion);
    for(const [i,{wrist,hand,fore}] of hands.entries()){
      const a=t-liftoff-.255*i,r=reach(a),fold=fade(.54,.85,a)*fade(1.35,1.04,a);
      const lag=Math.sin(5.62*a-.8);
      wrist.position.set((-.277+.119*r+.045*lag)*(1-.41*tall),
        -.382+.291*r-.044*i-.072*tall,-.236-.196*r+.042*fold);
      // In the left palm frame, local -Y follows the fingers and +Z
      // leads to the thumb. Mirror the complete limb for the other side.
      aim.set(-.36+.23*r-.181*lag,-.64-.32*r+.32*fold,.67+.21*fold).normalize();
      n.set(-.33-.24*lag,0,1).projectOnPlane(aim).normalize();
      axis.crossVectors(n,aim);
      wrist.quaternion.setFromRotationMatrix(basis.makeBasis(n,aim,axis));
      hand.flex(null,.083-.923*fold-.32*fade(1.61,2.14,a));
      fore.position.copy(wrist.position);
      axis.set(-.109-.054*lag,-.192-.042*r,.155+.082*r).normalize();
      fore.quaternion.setFromUnitVectors(up,axis);
    }
  };
}

export function tractor(parent,kit,environment,paint,hat,character){
  const {mesh,ball,cylinder,ring,repeat}=kit;
  const {black,navy,silver,enamel,coral,white}=paint;
  const root=group(parent,0,0,0,0,'Close encounter');
  // Shoot the same striped cone from below on the reverse angle.
  // Share its geometry and materials, but leave the hair anchor in place.
  const cap=hat.clone();
  cap.scale.setScalar(.00112);
  root.add(cap);
  const disk=group(root,0,0,0,0,'Saucer');
  const trim=group(disk);
  // Armored concentric shells. Keep the lip nearly edge-on on approach,
  // then roll the entire hull over to expose the intake above the table.
  ball(disk,navy,0,.18,0,3.63,.54,3.63,96);
  ball(disk,silver,0,.288,0,3.56,.518,3.56,96);
  ball(disk,enamel,0,.541,0,1.78,.843,1.78,64);
  cylinder(disk,black,0,.016,0,3.57,.19,96,3.64);
  ring(disk,coral,0,.052,0,3.622,.021);
  ring(disk,silver,0,-.098,0,3.538,.043);
  cylinder(disk,navy,0,-.218,0,2.67,.266,96,3.46);
  cylinder(disk,black,0,-.372,0,2.14,.13,96,2.74);
  ring(disk,silver,0,-.359,0,2.713,.032);
  ring(disk,coral,0,-.447,0,2.174,.027);
  cylinder(disk,silver,0,-.49,0,1.82,.132,80,2.147);
  cylinder(disk,black,0,-.588,0,1.61,.173,80,1.88);
  ring(disk,coral,0,-.636,0,1.675,.019);
  ring(disk,enamel,0,-.679,0,1.507,.092);
  // Wedge fairings, intake vanes, recessed running lights.
  repeat(trim,new T.BoxGeometry(.29,.12,.818),enamel,48,(p,i,a)=>{
    p.position.set(3.051*Math.sin(a),-.237,3.051*Math.cos(a));
    p.rotation.set(-.316,a,0,'YXZ');
    if(i%4===0)p.scale.set(.58,.76,.83);
  });
  repeat(trim,new T.BoxGeometry(.085,.064,.557),coral,12,(p,i,a)=>{
    p.position.set(3.058*Math.sin(a),-.315,3.058*Math.cos(a));
    p.rotation.set(-.316,a,0,'YXZ');
  });
  repeat(trim,new T.BoxGeometry(.035,.098,.409),silver,96,(p,i,a)=>{
    p.position.set(2.446*Math.sin(a),-.396,2.446*Math.cos(a));
    p.rotation.set(-.124,a+.37,0,'YXZ');
  });
  repeat(disk,new T.BoxGeometry(.34,.033,.134),white,16,(p,i,a)=>{
    p.position.set(3.614*Math.sin(a),-.021,3.614*Math.cos(a));
    p.rotation.y=a;
  });
  // A mechanical iris retracts into the rim. Use a single instanced
  // draw for its blades and keep the hat on the viewer's side of them.
  const blades=repeat(disk,new T.BoxGeometry(.384,.09,1.302),enamel,24,()=>{});
  blades.frustumCulled=false;
  const iris=group(disk,0,-.708,0);
  cylinder(iris,coral,0,-.003,0,1.284,.036,72);
  ring(iris,white,0,-.021,0,1.177,.028);
  cylinder(iris,black,0,-.061,0,1.086,.09,72);
  ring(iris,coral,0,-.092,0,.731,.097);
  ring(iris,white,0,-.181,0,.731,.019);
  // Keep the glow inside the lens. A transparent quad in the separate
  // street pass would occlude the sky around the disk.
  const heat=kit.own(new T.MeshBasicNodeMaterial({toneMapped:false}));
  const radius=uv().sub(.5).length().mul(2);
  heat.colorNode=vec3(.003,.001,.002)
    .add(vec3(1,.032,.003).mul(radius.mul(-4.21).exp().mul(3)))
    .add(vec3(1,.052,.009).mul(radius.sub(.702).abs().mul(-12).exp()))
    .add(vec3(1,.77,.47).mul(radius.smoothstep(.16,.361).oneMinus()));
  const lens=mesh(iris,new T.CircleGeometry(1.071,80),heat,0,-.108,0,false);
  lens.rotation.x=Math.PI/2;lens.receiveShadow=false;
  const motes=group(root),r=rng(9234);
  const stream=repeat(motes,new T.BoxGeometry(.009,.021,.002),kit.mat(0xfffdf1),94,(p,i)=>{
    p.rotation.set(r()*6,r()*6,r()*6);
    return [0xff5254,0xffd750,0x72fff8,0xffefff][i%4];
  });
  const confetti=Array.from({length:stream.count},()=>[r()*TAU,r.range(.38,1.11),r.range(.01,.33),r.range(.73,1.26)]);
  const fork=dessertFork(kit,environment),reach=scrambling(motes,kit,character);
  // Short tug, momentary resistance, then the beam really takes hold.
  const climb=track([[0,0],[.198,.028],[.38,.021],[.685,.13],[1.14,.355],
    [1.31,.401],[1.68,.584],[2.22,1]]);
  motes.add(fork);
  const p=new T.Object3D(),aim=V();
  function pose(t,m,aspect,camera,still){
    const tall=fade(1.29,.51,aspect);
    const fly=fade(reaction-.06,liftoff+.37,t),pull=fade(liftoff-.12,aboard-.14,t);
    disk.position.set(1.43*(fly-1),6.51-.57*fly+.13*Math.sin(7*fly),-7.08+7.17*fly);
    disk.rotation.z=.35*(fly-1);
    disk.rotation.x=.15*(1-fly);
    trim.rotation.y=(t-reaction)*.59;
    const lock=fade(liftoff-.84,liftoff-.18,t);
    const open=fade(reaction+.135,liftoff-.35,t);
    iris.scale.setScalar(.208+.792*open);
    iris.position.y=-.71-.075*lock;
    if(t<liftoff){
      const distance=.73+.833*open;
      p.scale.setScalar(1);
      for(let j=0;j<blades.count;j++){
        const a=TAU*j/blades.count-.72*open;
        p.position.set(distance*Math.sin(a),-.696,distance*Math.cos(a));
        p.rotation.set(.088,a+.34,.139,'YXZ');
        p.updateMatrix();blades.setMatrixAt(j,p.matrix);
      }
      blades.instanceMatrix.needsUpdate=true;
    }
    const catchUp=fade(reaction-.032,liftoff-.045,t);
    cap.visible=catchUp<1;
    if(cap.visible){
      const u=catchUp;
      // Stay in front of the bunting until the cone clears the banner.
      const d=.152+.848*u*u,arc=(1-u)*(1-u);
      cap.position.set(.04,.48,.69).lerp(disk.position,d);
      cap.position.x+=(-.21*arc+.196*Math.sin(u*5.2)*(1-u))*(1-.33*tall);
      cap.position.y-=.79*arc+.92*d;
      cap.rotation.set(-.18-u*2.36,u*3.21,.28+u*5);
    }
    disk.visible=t<liftoff;
    motes.visible=t>=liftoff;
    if(!motes.visible){
      const pan=still?1:fade(reaction-.02,reaction+.46,m);
      camera.position.set(.04,.48,.69);
      aim.set(still?-.24:disk.position.x*.79,mix(3.95,still?6.22:disk.position.y-.42,pan),still?-2.56:disk.position.z-.45);
      camera.fov=mix(51+18*fade(reaction-.06,liftoff+.37,m),82,tall);
    }else{
      const u=climb(m-liftoff);
      const high=.838+4.18*u;
      const margin=tall*fade(.74,.41,aspect)*(1-fade(.17,.773,u));
      camera.position.set(.058+.18*u+.055*Math.sin(7*u),high+.18*margin,.57-.3*u+1.83*margin);
      aim.set(.046*Math.sin(7.8*u),.258,-1.06+.64*u);
      camera.fov=mix(56+7*fade(.066,.62,u),82,tall);
      const rise=still?.49:pull;
      fork.position.set(-.337-.604*rise,high-.377-.75*rise,-.24+.29*rise);
      fork.scale.setScalar(.00114+.00139*rise);
      fork.rotation.set(-.9+.5*rise,.15+rise,1.12+rise*1.36);
      confetti.forEach(([a,d,h,s],i)=>{
        const v=rise*s;
        p.position.set(Math.cos(a+v*4)*d,h+v*4.9,Math.sin(a+v*4)*d-.31);
        p.rotation.set(a+v*19,v*10,a+v*7);
        p.scale.setScalar(1+1.74*rise);
        p.updateMatrix();stream.setMatrixAt(i,p.matrix);
      });
      stream.instanceMatrix.needsUpdate=true;stream.frustumCulled=false;
    }
    camera.aspect=aspect;camera.lookAt(aim);
    if(motes.visible){
      if(!still)camera.rotateZ(.085*Math.sin(pull*Math.PI*1.57));
      reach(t,camera,tall);
    }
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    // The reaching fingers and the receding crowd share this wide shot.
    return 0;
  }
  return {root,pose};
}
