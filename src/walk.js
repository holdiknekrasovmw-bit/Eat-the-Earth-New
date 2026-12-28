import { mix, clamp, V, fade } from './lib.js';
import {walkUnit} from './dimensions.js';
import {absorbed,stride} from './growth.js';
import {relocate} from './unstuck.js';
import { compose, views, duration, tracking } from './camera.js';

const walkKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowRight','ArrowLeft','ArrowUp','ArrowDown','ShiftLeft','ShiftRight']);
export function lookAround(camera,canvas,map,q,world,route,dormant=false){
  const orbit=world.orbit,period=duration;
  const initial=route.size();
  let goal=initial,enabled=!dormant;
  let startSize=initial,absorbing=1,swallow=.4;
  camera.bodySize=map.bodySize=initial;
  function listen(target,type,fn,opts){
    target.addEventListener(type,e=>{if(enabled)fn(e)},opts);
  }

  const keys=new Set(),guide=document.getElementById('guide'),stick=document.getElementById('stick');
  const motionOK=!q.has('still')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const damp=(a,b,rate,dt)=>mix(a,b,1-Math.exp(-rate*dt));
  let lens=55,current=0,lock=false;
  let forward=0,side=0;
  let kneeling=false;
  let timer,tourTime=0,touring=false;
  let drag=null,pad=null,action=null;

  function dismiss(){
    if(!enabled)return;
    clearTimeout(timer);guide.classList.remove('show');
  }
  function hint(pin=false,brief=false){
    dismiss();guide.classList.toggle('brief',brief);guide.classList.add('show');
    if(!pin)timer=setTimeout(dismiss,6900);
  }
  function fov(degrees){
    if(Math.abs(camera.fov-degrees)<.001)return;
    camera.fov=degrees;
    camera.updateProjectionMatrix();
  }
  function place(pose,grown=false){
    orbit.pose(camera,pose,grown);
    kneeling=false;lens=pose[6]||65;fov(lens);
  }
  function resetMove(){
    stopPan();keys.clear();forward=side=0;
    if(drag)action?.up(drag.id,true);
    pad=drag=null;
    if(enabled){stick.style.display='none';canvas.classList.remove('looking')}
  }
  function manual(){
    lock=false;touring=false;
    dismiss();
  }
  function setPose(pose){
    manual();resetMove();current=0;place(pose);
  }
  function view(number){
    absorbing=1;scaleTo(goal);
    current=clamp(Math.trunc(number)||1,1,views.length);
    manual();resetMove();lock=true;
    place(compose(views[current-1],current,camera.aspect),true);
  }
  function cinematic(seconds){
    const shot=tracking(seconds);
    current=shot.number;tourTime=seconds;
    place(compose(shot.pose,current,camera.aspect),true);
  }
  function tour(run=!touring){
    manual();resetMove();
    if(run){unlock();touring=true;cinematic(0)}
  }
  function resize(){
    if(touring)cinematic(tourTime);
    else if(lock&&current&&goal===1)place(compose(views[current-1],current,camera.aspect));
    else orbit.place(camera,kneeling);
  }
  function moveLook(x,y,speed){
    if((x||y)&&action?.allowLook?.()!==false)orbit.look(x*speed,y*speed);
  }
  function crouch(){
    if(action?.blocked())return;
    manual();kneeling=!kneeling;
  }
  function jump(){
    if(!enabled||touring||action?.blocked()||route.here.ratio>=1||!orbit.jump())return false;
    manual();action?.travel?.();
    return true;
  }
  function unstuck(){
    const ratio=route.here.ratio;
    if(!enabled||action?.blocked()||ratio>=1)return false;
    if(!relocate({orbit,map,camera,ratio,kneeling}))return false;
    manual();resetMove();current=0;
    remember();
    if(route.canSave)route.save(true);
    return true;
  }
  listen(window,'keydown',e=>{
    if(e.target.tagName==='INPUT'||e.ctrlKey||e.altKey||e.metaKey||action?.blocked())return;
    if(e.code==='Space'&&e.target.tagName!=='BUTTON'&&!e.defaultPrevented){
      e.preventDefault();
      if(!e.repeat)jump();
      return;
    }
    if(q.has('frames')&&e.altKey&&/^Digit[1-9]$/.test(e.code)&&!e.repeat)view(+e.code.slice(-1));
    if(e.code==='KeyC'&&!e.repeat)crouch();
    if(e.code==='KeyH'&&!e.repeat)guide.classList.contains('show')&&!guide.classList.contains('brief')?dismiss():hint(true);
    if(q.has('frames')&&e.code==='KeyT'&&!e.repeat)tour();
    if(walkKeys.has(e.code)){
      e.preventDefault();
      if(!e.code.startsWith('Shift'))manual();
      keys.add(e.code);
    }
  });
  listen(window,'keyup',e=>keys.delete(e.code));
  listen(window,'blur',resetMove);
  listen(document,'visibilitychange',()=>{if(document.hidden)resetMove()});

  // Browsers may decline pointer lock in an embedded preview. In that
  // case retain the exact same centre ray and use relative cursor motion.
  let follow=false,requesting=false,acceptLock=false,last=null;
  let edgeX=0,edgeY=0;
  const stopPan=()=>{edgeX=edgeY=0};
  const edge=(x,size)=>clamp((x-size+26)/22,0,1)-clamp((26-x)/22,0,1);
  const locked=()=>document.pointerLockElement===canvas;
  const following=()=>locked()||follow;
  const updateFocus=()=>{
    document.body.classList.toggle('immersive',following());
    document.body.classList.toggle('unlockedLook',follow&&!locked());
  };
  function unlock(){
    requesting=follow=acceptLock=false;last=null;stopPan();
    if(locked())document.exitPointerLock();
    updateFocus();
  }
  function fallback(){
    if(!requesting)return;
    requesting=acceptLock=false;
    if(!action?.blocked()&&!touring&&!document.hidden&&document.hasFocus())follow=true;
    updateFocus();
  }
  function engage(e){
    stopPan();
    if(e.defaultPrevented||locked()||requesting||follow||document.hidden||!document.hasFocus())return;
    requesting=true;last=[e.clientX,e.clientY];
    // Captures use relative in-page movement only. Even a trusted click
    // from an automation driver must never recenter a desktop cursor.
    if(q.has('frames')||navigator.webdriver||!canvas.requestPointerLock||!e.isTrusted){
      fallback();return;
    }
    try{
      const frame=window.frameElement;
      if(frame?.hasAttribute('sandbox')&&!frame.sandbox.contains('allow-pointer-lock')){fallback();return}
      acceptLock=true;
      const result=canvas.requestPointerLock();
      result?.catch(fallback);
      setTimeout(()=>{if(requesting&&!locked())fallback()},260);
    }catch{fallback()}
  }
  listen(document,'pointerlockerror',fallback);
  // A browser may resolve a request after blur, Escape, or a return to
  // the title. Honor that cancellation even while play is suspended.
  document.addEventListener('pointerlockchange',()=>{
    if(locked()&&(!acceptLock||!enabled||action?.blocked()||touring||document.hidden||!document.hasFocus())){
      unlock();return;
    }
    // Chrome can consume Escape itself while the mouse is captured. Only
    // treat the loss of a granted lock as Escape. unlock() clears
    // acceptLock before intentional exits, including blur and menu changes.
    const escaped=!locked()&&acceptLock&&!requesting;
    if(!locked())acceptLock=false;
    if(!enabled)return;
    requesting=false;follow=false;last=null;stopPan();
    if(!locked()&&drag&&!drag.touch){
      action?.up(drag.id,true);drag=null;
    }
    updateFocus();
    if(escaped&&!document.hidden&&document.hasFocus()&&!touring&&!action?.blocked())action?.pause?.();
  });
  listen(window,'blur',unlock);
  listen(document,'visibilitychange',()=>{if(document.hidden)unlock()});
  function turn(dx,dy,touch=false){
    if(action?.blocked()||touring||!Number.isFinite(dx+dy))return;
    if(!(dx||dy))return;
    const speed=touch?clamp(2.06/Math.min(innerHeight,innerWidth),.0018,.0058):.00245;
    if(Math.abs(dx)>innerWidth*1.4||Math.abs(dy)>innerHeight*1.4)return;
    manual();
    moveLook(dx,dy,speed*camera.fov/62);
  }
  function lookBy(dx,dy){
    if(drag&&!drag.touch&&drag.button===0&&!drag.pan){
      drag.du+=dx;drag.dv+=dy;
      // During contact, motion steers the cut. Once the fork has cake,
      // only this frame's movement reaches the camera, with no catch-up.
      if(!action?.move(drag.id,.5+drag.du/innerWidth,.5+drag.dv/innerHeight,true))turn(dx,dy);
    }else turn(dx,dy);
  }
  listen(document,'mousemove',e=>{
    if(!locked()||action?.blocked())return;
    lookBy(e.movementX,e.movementY);
  });
  // The last scoop can finish with a finger still held down. Touchend
  // stays on the original canvas, but a synthetic click can hit the
  // newly visible movie or a button. Taps on the movie stay independent.
  listen(canvas,'touchend',e=>{
    if(e.cancelable&&route.here.ratio>=1)e.preventDefault();
  },{passive:false});
  listen(canvas,'contextmenu',e=>e.preventDefault());
  listen(canvas,'pointerdown',e=>{
    if((e.button!==0&&e.button!==2)||action?.blocked())return;
    const touch=e.pointerType!=='mouse';
    const x=e.clientX,y=e.clientY;
    const steer=touch&&x<innerWidth*.41;
    if(steer?pad:drag)return;
    const wasTour=touring;
    manual();
    if(touch||e.button===2){
      if(!locked())try{canvas.setPointerCapture(e.pointerId)}catch{}
    }else engage(e);
    // The joystick owns only movement. Reserve the pressure gesture for
    // the other thumb. Resolve quick left taps on release so walking
    // cannot block a scoop, or fire one while waiting to start a drag.
    if(steer){
      pad={id:e.pointerId,x,y,u:0,v:0,tap:!wasTour&&!drag&&e.button===0,at:e.timeStamp};
      stick.style.cssText='display:none;transform:translate('+(x-52)+'px,'+(y-52)+'px)';
      stick.firstElementChild.style.transform='none';
    }else{
      if(pad)pad.tap=false;
      if(!wasTour&&e.button===0)action?.down(e.pointerId,.5,.5,touch);
      drag={id:e.pointerId,x,y,du:0,dv:0,button:e.button,touch,pan:false};
      if(!touch)last=[x,y];
    }
  });
  listen(canvas,'pointermove',e=>{
    if(action?.blocked())return;
    if(e.pointerType==='mouse'){
      if(locked())return;
      const prev=last;last=[e.clientX,e.clientY];
      if(prev&&(follow||drag)&&!touring){
        lookBy(e.clientX-prev[0],e.clientY-prev[1]);
        if(follow&&!drag){
          edgeX=edge(e.clientX,innerWidth);edgeY=edge(e.clientY,innerHeight);
        }else stopPan();
      }
      return;
    }
    if(pad?.id===e.pointerId){
      const dx=e.clientX-pad.x,dy=e.clientY-pad.y;
      if(Math.hypot(dx,dy)<8){
        pad.u=pad.v=0;stick.style.display='none';return;
      }
      pad.tap=false;stick.style.display='block';
      const scale=Math.max(39,Math.hypot(dx,dy));
      pad.u=dx/scale;pad.v=dy/scale;
      stick.firstElementChild.style.transform='translate('+31*pad.u+'px,'+31*pad.v+'px)';
    }
    if(drag?.id===e.pointerId){
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      drag.x=e.clientX;drag.y=e.clientY;drag.du+=dx;drag.dv+=dy;
      if(action?.move(drag.id,.5+drag.du/innerWidth,.5+drag.dv/innerHeight))return;
      turn(dx,dy,true);
    }
  });
  listen(canvas,'pointerleave',e=>{if(!locked()&&!drag&&e.pointerType==='mouse'){last=null;stopPan()}});
  function release(e){
    if(pad?.id!==e.pointerId&&drag?.id!==e.pointerId)return;
    const cancel=e.type!=='pointerup';
    if(pad?.id===e.pointerId){
      const tap=pad.tap&&!cancel&&e.timeStamp-pad.at<350&&
        Math.hypot(e.clientX-pad.x,e.clientY-pad.y)<8;
      pad=null;stick.style.display='none';
      if(tap){action?.down(e.pointerId,.5,.5,true);action?.up(e.pointerId)}
    }else{
      drag=null;action?.up(e.pointerId,cancel);
    }
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(window,type,release);
  // A click generated by keyboards and accessibility tools has no
  // matching pointerdown. It can still use the same reticle.
  listen(canvas,'click',e=>{
    if(e.detail===0&&!action?.blocked()&&!touring){
      action?.down('click',.5,.5);action?.up('click');
    }
  });
  listen(canvas,'wheel',e=>{
    if(e.ctrlKey||e.metaKey||action?.blocked())return;
    e.preventDefault();manual();
    lens=clamp(lens+e.deltaY*(e.deltaMode===1?.85:.046),25,84);
  },{passive:false});

  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
  function scaleTo(s){
    if(camera.bodySize===s)return;
    camera.bodySize=map.bodySize=s;
    orbit.scale(s);
    if(s===goal)orbit.focus(null);
  }
  function grow(size,instant=false,point=null,tempo=1){
    orbit.focus(null);
    if(point&&!touring&&!side&&!forward&&!orbit.jumping&&size>camera.bodySize){
      lock=false;
      const aim=point.clone().project(camera);
      if(Math.abs(aim.x)<.019&&Math.abs(aim.y)<.019&&aim.z<1)orbit.focus(point);
    }
    startSize=camera.bodySize;goal=size;
    swallow=.402/tempo;
    absorbing=instant||!motionOK||startSize===goal?1:0;
    if(absorbing===1)scaleTo(goal);
  }
  function remember(){
    if((!route.canSave&&!route.guest)||touring||!enabled)return;
    const pose=orbit.remember(goal);
    route.here.view=[...pose,lens];
  }
  function recall(){
    const pose=route.here.view;
    if((!route.canSave&&!route.guest)||q.has('view')||pose?.length!==13||!pose.every(Number.isFinite))return;
    manual();resetMove();current=0;
    lens=clamp(pose[12],25,86);fov(lens);kneeling=!!pose[5];
    // An older save may have recorded the view while bent over a bite.
    // Start at the full standing height before the first visible frame.
    const restored=pose.slice();
    if(!kneeling)restored[11]=orbit.eye(camera.bodySize);
    orbit.recall(restored);
  }
  function suspend(){dismiss();unlock();resetMove();enabled=false}
  function resume(){enabled=true;grow(route.size(),true);resize()}
  function readLook(dt){
    // A preview that disallows capture still permits a full turn.
    // Only motion into the edge zone starts a pan. Clicking there,
    // leaving the canvas or holding a forkful stops the turn.
    if(follow&&!locked()&&!drag&&!action?.blocked()&&(edgeX||edgeY)){
      moveLook(edgeX,edgeY*.76,dt*1.49*camera.fov/62);
    }
    if(keys.size||pad){
      moveLook(axis('ArrowRight','ArrowLeft'),axis('ArrowDown','ArrowUp')*.8,dt*1.55*camera.fov/55);
    }
  }
  const priorUp=V();
  let tread=.4,paused=1;
  function footstep(dt,size,run){
    // Account for collision and slope by measuring the actual arc walked.
    // Head bob, absorbing a bite and turning in place add no distance.
    const arc=orbit.walked&&orbit.supported&&!orbit.falling&&!orbit.settling?
      priorUp.distanceTo(camera.footing.up)*orbit.ground/walkUnit(size):0;
    if(arc<.0001||!enabled||document.hidden){
      if((paused+=dt)>.14)tread=.4;
      return;
    }
    paused=0;
    const scale=fade(0,17,Math.log2(Math.max(size,1)));
    const spacing=(kneeling?.56:run?1.22:.875)*(1+.45*scale);
    tread+=Math.min(1,arc/spacing);
    if(tread>=1){
      tread%=1;
      const weight=(kneeling?.28:run?.81:.62)*clamp(arc/(1.23*dt),.19,1);
      route.sound?.step(weight,1.05-.345*scale);
    }
  }
  function step(dt){
    if(touring){cinematic((tourTime+dt)%period);return}
    if(camera.bodySize!==goal){
      absorbing=Math.min(1,absorbing+dt/swallow);
      scaleTo(absorbing===1?goal:mix(startSize,goal,absorbed(absorbing)));
    }
    // Keep the last pose when loading a completed world. Its ground
    // has gone, so no movement or floor correction remains to apply.
    if(route.here.ratio>=1){side=forward=0;return}
    if(action?.blocked()){side=forward=0;return}
    readLook(dt);
    const dx=axis('KeyD','KeyA')+(pad?.u||0),dz=axis('KeyS','KeyW')+(pad?.v||0);
    const run=keys.has('ShiftLeft')||keys.has('ShiftRight');
    const s=camera.bodySize;
    const rate=route.extras.speed*stride(s,1,kneeling,run,!!pad)/Math.max(1,Math.hypot(dx,dz));
    side=motionOK?damp(side,dx*rate,18,dt):dx*rate;
    forward=motionOK?damp(forward,dz*rate,18,dt):dz*rate;
    // Take a short step while the utensil is in contact. Keep the
    // velocity intact so the player is at full pace the instant it lifts.
    const pace=action?.braced?.()&&!orbit.jumping?
      Math.min(1,(run?.64:.34)*s/Math.max(.001,Math.hypot(side,forward))):1;
    if(Math.abs(side)+Math.abs(forward)<.005)side=forward=0;
    if(dx||dz)lens=Math.max(63,lens);
    if(camera.footing)priorUp.copy(camera.footing.up);
    orbit.step(dt,false,side*pace,forward*pace,kneeling,!motionOK);
    if(orbit.walked||orbit.jumping)action?.travel?.();
    if(camera.footing)footstep(dt,s,run);
    fov(damp(camera.fov,lens,5.7,dt));
  }
  return {step,hint,dismiss,view,crouch,jump,unstuck,unlock,grow,remember,recall,suspend,resume,listen,get enabled(){return enabled},get focused(){return following()},get kneeling(){return kneeling},setPose,resize,tour,cinematic,duration:period,bind(a){action=a},
    get height(){return camera.bodySize},get eyeHeight(){return orbit.height},get growth(){return absorbed(absorbing)},
    get settled(){return camera.bodySize===goal},get touring(){return touring},get current(){return current}};
}
