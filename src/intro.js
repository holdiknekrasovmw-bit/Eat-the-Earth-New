import * as T from 'three/webgpu';
import {dressSurfaces} from './surfaces.js';
import {V,clamp,fade,mix,rng} from './lib.js';
import {utensil,bend} from './flatware.js';
import {poseFor} from './arm.js';
import {glide} from './gesture.js';
import {cherry,chantilly} from './cherry.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {pastry} from './recipes.js';
import {directBirthdayParts} from './birthday-film.js';
import {atOnce,inTurns} from './short-turns.js';
import {neighborFor} from './neighbors.js';
import {filmLength as duration,aboard,back,letterbox,framedLens} from './film-timing.js';
import {storyTrack} from './story.js';

// The same cut-through sponge and streak of cream as the first car.
// A tapered, irregular edge keeps the little forkful from looking moulded.
function velvet(){
  const cake=new RoundedBoxGeometry(.037,.021,.028,14,.0028);
  const {position:p,uv}=cake.attributes;
  const colors=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const d=.000483*Math.sin(x*561+z*404)*Math.cos(y*533-z*337)+
      .000205*Math.sin(x*1171+y*1149+z*1371);
    p.setXYZ(i,x+d+.066*y,y-.846*d,z*(1+.065*Math.sin(x*157)+.091*Math.sin(y*189))+d-.164*x);
    const occlusion=fade(.002,.01,y)*fade(.015,.007,Math.hypot(x,z));
    colors.fill(1-.44*occlusion,3*i,3*i+3);
    uv.setXY(i,48,-.06);
  }
  // Keep the continuous edge normals of the rolled corner.
  cake.setAttribute('color',new T.BufferAttribute(colors,3));
  const piece=new T.Mesh(cake,pastry('velvet'));
  piece.name='Red velvet';
  piece.position.y=-.0254;
  piece.rotation.y=.072;
  piece.castShadow=piece.receiveShadow=true;
  // A scraped top, a few clinging crumbs and the impression of the swirl.
  const top=new RoundedBoxGeometry(.0365,.0034,.0285,9,.00118);
  const t=top.attributes.position,tint=new Float32Array(t.count*3);
  const point=V();
  function crest(x,y,z){
    const wave=.00028*Math.sin(467*x+364*z)+.000312*Math.cos(359*x-149*z);
    return point.set(x+wave*.46,y+wave-.00063*fade(.015,.01,Math.hypot(x,z)),
      z*(1.044+.056*Math.sin(x*157))+wave-.164*x);
  }
  for(let i=0;i<t.count;i++){
    const v=crest(t.getX(i),t.getY(i),t.getZ(i));
    t.setXYZ(i,v.x,v.y,v.z);
    const shade=fade(.0157,.008,Math.hypot(v.x,v.z));
    tint[3*i]=1-.38*shade;tint[3*i+1]=1-.49*shade;tint[3*i+2]=1-.59*shade;
  }
  top.setAttribute('color',new T.BufferAttribute(tint,3));
  const icing=new T.Mesh(top,new T.MeshStandardMaterial({color:0xffefd3,roughness:.58,vertexColors:true}));
  icing.position.y=.01086;
  icing.castShadow=icing.receiveShadow=true;
  const chips=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({color:0x841d24,roughness:.88}),26);
  const r=rng(523),crumb=new T.Object3D();
  for(let i=0;i<chips.count;i++){
    const x=(i&1?1:-1)*r.range(.0124,.017),z=r.range(-.011,.011);
    crumb.rotation.set(r()*3,r()*3,r()*3);
    crumb.position.copy(crest(x,.00168,z)).add(icing.position);
    crumb.scale.set(1,.72,1.13).multiplyScalar(r.range(.00034,.000887));
    crumb.updateMatrix();chips.setMatrixAt(i,crumb.matrix);
  }
  piece.add(icing,chips);
  return piece;
}

// A single continuous title shot. The fork stays in the player's
// close-focus pass. Its glint and the cherry both reflect the street.
function titleFork(map){
  const serving=new T.Group();
  serving.name='First taste';
  const fork=utensil();
  fork.scale.set(.000394,.00057,.000443);
  fork.setReflections(map);
  // The sponge sits on the curve of the steel, midway along the tines.
  const saddle=V(0,-40.5,bend(-9.5,-40.5)).multiply(fork.scale);
  fork.quaternion.copy(poseFor(V(-.967,-.102,-.21).normalize(),V(0,1,0),.111));
  fork.position.copy(saddle).applyQuaternion(fork.quaternion).negate();
  const fruit=cherry(),cream=chantilly();
  const radius=.0118;
  fruit.scale.set(-radius,radius,radius);fruit.rotation.z=.125;
  cream.scale.setScalar(radius);
  fork.position.y-=.03605;
  serving.add(fork,velvet(),cream,fruit);
  serving.visible=false;
  return serving;
}

// The near camera and the street share one physical transform at the
// picnic. Both see the same parked car on the street. The hand,
// place setting and candle use a much smaller shadow frustum than town.
const leave=13.85;
const tableAt=V(-.36,.735,13.59);
const turn=new T.Quaternion().setFromAxisAngle(V(0,1,0),-.315);
const inverseTurn=turn.clone().invert();
export function startIntro(level,q){
  const {camera,options,world,route,game}=level;
  const {hand,still,limited}=options,close=hand.camera;
  const street=limited?level.pipeline.main:null;
  const rack=level.pipeline.params.introFocus;
  let hero=titleFork(hand.scene.environment),table=null,story=null,seated;
  dressSurfaces(hero);
  hand.scene.add(hero);
  const lights=hand.scene.children.filter(o=>o.isLight);
  const prior=lights.map(()=>false);
  const feet=world.shoes.body;
  const eye=V(),direction=new T.Quaternion(),focus=V();
  const wrist=V(),tilt=new T.Quaternion(),nearEye=V(),nearTurn=new T.Quaternion();
  let live=true,posed=false,playing=false,time=0,idle=0,lit=false;
  let fov,lens,shown,standing,ratio,far;
  const fresh=()=>!options.skipOpening&&!q.has('still')&&!q.has('tour')&&!route.score.bites&&
    route.here.size===1&&!route.here.view;
  function* prepareParts(){
    // The loading pass may have seated the cast before the player chose
    // a character. Re-seat only once on Play, never while browsing.
    const character=neighborFor(route.here.character).id;
    if(table&&seated===character)return;
    table?.dispose();table=null;
    // Hold on to the set only once it is complete.
    const set=yield* directBirthdayParts({environment:hand.scene.environment,character:route.here.character,
      lite:options.lite,limited},world.filmMaps);
    yield;
    dressSurfaces(set.root);
    hand.scene.add(set.root);
    set.root.visible=false;
    table=set;seated=character;
  }
  const prepare=()=>atOnce(prepareParts());
  function title(aspect){
    const tall=aspect<=1;
    // Keep this pose exclusive to the menu. Play cuts directly to
    // the opening wide shot, even on the very first frame.
    const float=still?0:Math.sin(idle*1.46);
    const span=tall?Math.max(.176,.076/aspect):Math.max(.117,.131/aspect);
    close.fov=2*Math.atan(span/(2*.196))*180/Math.PI;
    hero.position.set(span*aspect*(tall?-.009:.193),span*((tall?.004:.066)+.011*float),-.196);
    hero.rotation.set(.143,.053*float,-.086+.023*float,'YXZ');
    hero.visible=true;
    if(route.here.size===1&&!route.score.bites){
      const wide=clamp(aspect-1.6,-.54,1.68);
      const x=tall?.424-1.792*aspect:-.357-1.509*wide;
      const z=tall?14.94:14.32-.665*wide;
      camera.position.set(x,1.436+float*.004,z);
      camera.lookAt(focus.set(x+(tall?1.014:-.235),2.185,z-8.674));
      camera.fov=tall?70:46;
    }
  }
  function picnic(aspect){
    const inset=letterbox(time,aspect,still);
    const at=table.run(time,aspect/(1-2*inset),still,level.pipeline.params,inset);
    story?.frame(inset);
    // The cabin's opaque sky encloses the near camera. There is no
    // street to see through it, even through the moving shutters.
    if(street)street.coveredByCabin=playing&&time>=aboard&&time<back;
    // The candle remains lit throughout the abduction. The small-device
    // warmup only needs the flame, never the smoke from blowing it out.
    if(!limited&&!playing&&table.candle.root.visible)table.candle.update(time,.18);
    const view=table.camera;
    camera.position.copy(view.position).applyQuaternion(turn).add(tableAt);
    camera.quaternion.copy(turn).multiply(view.quaternion);
    camera.fov=framedLens(view.fov,inset);
    if(at>=leave&&!still){
      const u=glide(leave,15.96,at,.32,.41);
      // Two steps round the table. Stay in the same street until the
      // seated eye and the original centre ray coincide at the headlight.
      const stride=Math.sin(Math.PI*u);
      camera.position.lerp(eye,u);
      camera.position.x+=.126*stride;
      camera.position.y+=stride*(.135+.019*Math.sin(4*Math.PI*u));
      camera.quaternion.slerp(direction,u*u*(1.49-.49*u));
      camera.fov=mix(camera.fov,fov,u);
    }
    if(at<15.11||still){
      lit=true;
      for(let i=0;i<lights.length;i++){
        prior[i]=lights[i].visible;
        lights[i].visible=false;
      }
      table.root.visible=true;
      close.position.copy(camera.position).sub(tableAt).applyQuaternion(inverseTurn);
      close.quaternion.copy(inverseTurn).multiply(camera.quaternion);
      close.far=24;close.fov=camera.fov;
    }else{
      const lift=glide(15.11,16,at,.418,.468);
      hand.handle.visible=shown;
      hand.handle.position.y-=.226*(1-lift);
      hand.handle.position.x+=.067*(1-lift);
      hand.handle.rotateX(.521*(1-lift));
    }
  }

  // Pose only for this draw. Gameplay input, the growth clock and the
  // checkpoint always retain the real eye and wrist, including on skip.
  function pose(){
    if(!live||posed)return;
    posed=true;
    fov=camera.fov;lens=close.fov;ratio=close.aspect;far=close.far;
    nearEye.copy(close.position);nearTurn.copy(close.quaternion);
    eye.copy(camera.position);direction.copy(camera.quaternion);
    wrist.copy(hand.handle.position);tilt.copy(hand.handle.quaternion);
    shown=hand.handle.visible;hand.handle.visible=false;
    standing=feet.visible;feet.visible=false;
    close.aspect=camera.aspect;
    if(!playing&&time===0)title(camera.aspect);
    else if(still&&time>=duration-.36)hand.handle.visible=shown;
    else picnic(camera.aspect);
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    close.updateProjectionMatrix();close.updateMatrixWorld(true);
  }
  function restore(){
    if(!posed)return;
    posed=false;hero.visible=false;
    if(street)street.coveredByCabin=false;
    if(rack)rack.value=0;
    level.pipeline.params.filmLens?.value.set(0,0,0,0);
    if(lit){
      lit=false;table.root.visible=false;
      for(let i=0;i<lights.length;i++)lights[i].visible=prior[i];
    }
    hand.handle.visible=shown;
    hand.handle.position.copy(wrist);hand.handle.quaternion.copy(tilt);
    hand.handle.updateWorldMatrix(true,true);
    feet.visible=standing;
    camera.position.copy(eye);camera.quaternion.copy(direction);
    camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    close.position.copy(nearEye);close.quaternion.copy(nearTurn);
    close.aspect=ratio;close.fov=lens;close.far=far;
    close.updateProjectionMatrix();close.updateMatrixWorld(true);
  }
  function stop(){
    if(!live)return;
    restore();
    live=false;
    story?.stop();story=null;
    document.body.classList.remove('cakeIntro');
    table?.dispose();table=null;
    hero.removeFromParent();
    const resources=new Set();
    hero.traverse(o=>{
      if(o.isInstancedMesh)resources.add(o);
      if(o.isMesh){resources.add(o.geometry);if(!o.material.filling)resources.add(o.material)}
    });
    for(const r of resources)r.dispose();
    hero=null;
  }
  // Prepare one view from each part of the film. Between views the real
  // title pose is current, so a live frame can never show one of them.
  // Returns the opening view, so that Play can wait for just that one.
  async function prime(draw,hidden,progress){
    if(!live||playing||!fresh())return null;
    const start=performance.now();
    await inTurns(prepareParts());
    progress?.(.3);
    const view=at=>()=>{
      if(!live)return;
      time=at;
      try{draw()}finally{restore();time=0}
    };
    // A wide shot during the confetti burst covers both the toast and
    // the reverse close-up. Warm the officer after the hat lands so its
    // double-sided material is inside the frustum on the first upload.
    const shots=limited?[1.22,8.53,12.62,14.52,17.18,21.4,31.12]:
      [.49,1.83,8.53,10.48,12.62,14.52,16.64,21.4,31.12];
    // The opening view is completed by the caller. The other shots
    // are speculative, so stop preparing them if the phone is slow.
    const enough=limited?{now:()=>performance.now()-start>2600}:null;
    for(let i=0;i<shots.length;i++){
      if(enough?.now())break;
      await hidden(view(shots[i]),{enough});
      progress?.(.3+.7*(i+1)/shots.length);
    }
    return view(.49);
  }
  function play(){
    if(!live||playing)return false;
    if(!fresh()){stop();return false}
    prepare();playing=true;
    document.body.classList.add('cakeIntro');
    story=storyTrack('opening',game.sound);
    story.step(0);
    return true;
  }
  function step(dt){
    if(!live)return;
    idle+=dt;
    if(!playing)return;
    const previous=time,next=time+dt;
    time=next>=duration-1e-8?duration:next;
    story.step(time);
    if(dt<.2&&previous<duration-.26&&time>=duration-.26)game.sound.intro('settle');
    if(time>=duration)stop();
  }
  return {step,pose,restore,play,prime,stop,dispose:stop,
    get time(){return time},get active(){return live},get playing(){return live&&playing}};
}
