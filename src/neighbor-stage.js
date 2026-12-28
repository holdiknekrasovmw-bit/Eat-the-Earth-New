// A separate, non-saving street view. No bots, fabricated bites or changes
// to the player's real world are needed to compare the character designs.
import * as T from 'three/webgpu';
import {sounds} from './neighbor-sound.js';
import {streetUI} from './street-ui.js';
import {neighbors} from './neighbors.js';
import {motion as clips,journeyAt,walkDuration} from './neighbor-motion.js';
import {contactDye} from './figure-contact.js';
import {makeNeighbor} from './neighbor-rig.js';
import {portraitLight,focusStreet} from './neighbor-light.js';
import {pickupSeconds,samples} from './neighbor-sample.js';
import {stepLight} from './footsteps.js';
import {movingShadows} from './canopy.js';
import {reflections,film} from './light.js';
import {sunlight} from './day.js';
import {V,shade,clamp} from './lib.js';
import {B} from './earth-space.js';
import {tools} from './cutlery.js';

export async function streetPortraits({scene,renderer,lights,options,world,camera,q,gpu,route,opening}){
  const canvas=renderer.domElement;
  document.title='Eat the Earth · Neighbors';
  canvas.setAttribute('aria-label','The neighbors on Sycamore Lane. Drag to turn them, or choose a name for a closer look.');
  camera.bodySize=1;camera.footing={ground:B};
  const sky=new T.Quaternion();
  const center=V(-.17,0,22.5);
  const shadow=options.stepLight=stepLight(options);
  const {light,gain}=shadow;
  light.shadow.mapSize.setScalar(options.lite?1024:2048);
  Object.assign(light.shadow.camera,{left:-2.85,right:2.85,bottom:-2.85,top:2.85,near:.45,far:11.5});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias=-.000079;light.shadow.normalBias=.0028;light.shadow.radius=1.18;
  gain.value=1;
  lights.moving=movingShadows(scene,lights.sun,world.wind,options);
  const probe=reflections(renderer,scene,world.vehicles,lights,options);
  const portrait=portraitLight();
  if(!q.has('deep')&&gpu)options.portraits=focusStreet(options.lite);
  const pipeline=film(renderer,scene,camera,options);
  const cast=neighbors.map(({id})=>{
    const a=contactDye(makeNeighbor(id,probe.texture));
    portrait(a);
    scene.add(a.root);
    a.contact=a.limbs.map(()=>shade(a.root,0,.002,0,.245,.397,.56,1.32));
    return a;
  });
  const counter=samples(world,cast);
  const {audio,frame}=sounds(camera,route.mix);
  const state={selected:innerWidth<innerHeight?0:-1,yaw:0,zoom:0,motion:'idle',time:0,age:0,tool:0,
    sample:false,half:false,muted:false,held:0,
    walking:false,eating:false,chewAge:0,stagger:0};
  const ray=new T.Raycaster(),focus=V(),hit=new T.Vector2(),origin=center.clone();
  const fixed=q.has('frames');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  let zoomTo=0,distanceMM=2720,walkLength=walkDuration(distanceMM);
  // Keep the stride and the eating clip on independent clocks. A turn
  // or another press while a clip plays never restarts an active limb.
  function advance(){
    const aim=state.direction??-.208;
    const travel=.001*journeyAt(state.age,distanceMM).travel;
    center.set(origin.x+Math.sin(aim)*travel,0,origin.z+Math.cos(aim)*travel);
  }
  function motionLabel(){
    state.motion=state.walking?'walk':state.eating?'bite':'idle';
    if(!state.eating)state.half=false;
  }
  // Choosing another utensil during a cut queues the next one. Swapping
  // the mesh under the cake in flight would change both its cut and pose.
  function equip(){
    if(state.held===state.tool)return;
    if(!fixed)audio.swap(tools[state.tool]);
    state.held=state.tool;
    for(const a of cast)a.setTool(tools[state.held].id);
  }
  let tastingDuration=0;
  function pick(x,y){
    hit.set(2*x/innerWidth-1,1-2*y/innerHeight);
    ray.setFromCamera(hit,camera);
    const objects=cast.filter(a=>a.root.visible).map(a=>a.body);
    const visible=ray.intersectObjects(objects,true).find(r=>{
      for(let o=r.object;o;o=o.parent)if(!o.visible)return false;
      return true;
    });
    if(!visible)return -1;
    let node=visible.object;
    while(node&&node.parent!==scene)node=node.parent;
    return cast.findIndex(a=>a.root===node);
  }
  function setup(params){
    const {zoom,motion,age,...rest}=params;
    if(params.muted!==undefined&&audio.muted!==params.muted)audio.toggle();
    if(!fixed){
      if(motion&&motion!=='idle'||params.tool!==undefined)audio.wake();
    }
    if(params.selected!=null&&params.selected!==state.selected||motion==='walk'||motion==='idle'){
      if(state.sample)state.eating=false;
      state.sample=false;
    }
    if(motion==='idle'||motion&&age!==undefined){
      state.walking=state.eating=false;
      state.age=state.chewAge=0;
    }
    if(params.center)center.fromArray(params.center);
    if(zoom!==undefined){
      zoomTo=zoom;
      if(fixed||reduced.matches)state.zoom=zoom;
    }
    Object.assign(state,rest);
    if(motion==='sample'||state.sample&&motion==='bite'&&!state.eating){
      if(state.selected===-1)state.selected=0;
      state.walking=false;
      state.sample=true;
      state.half=!!params.half;
      state.eating=true;
      state.chewAge=age??0;
      state.stagger=0;
      tastingDuration=pickupSeconds+clips[cast[state.selected].look.id].action*.856;
    }else if(motion==='bite'&&!state.eating){
      state.eating=true;
      state.chewAge=age??0;
      state.stagger=state.selected<0?.184:0;
      tastingDuration=state.stagger?Math.max(...cast.map((a,i)=>clips[a.look.id].action+i*state.stagger)):
        clips[cast[state.selected].look.id].action;
    }else if(age!==undefined&&state.eating)state.chewAge=age;
    if(state.eating&&!state.sample&&params.selected!=null){
      const end=cast.map((a,i)=>clips[a.look.id].action+i*state.stagger);
      tastingDuration=Math.max(tastingDuration,state.selected<0?Math.max(...end):end[state.selected]);
    }
    if(motion==='walk'&&!state.walking){
      state.walking=true;
      state.age=age??0;
      const aim=state.direction??-.208;
      const dx=Math.sin(aim),dz=Math.cos(aim);
      const roomX=(1.6-center.x*Math.sign(dx))/Math.max(.001,Math.abs(dx));
      const roomZ=(5-(center.z-22.5)*Math.sign(dz))/Math.max(.001,Math.abs(dz));
      const room=Math.min(roomX,roomZ);
      if(room<.9){
        // A new take from the middle of the street, clear of the curb.
        center.set(0,0,22.5);
        if(!fixed&&!reduced.matches)canvas.animate([{opacity:.5},{opacity:1}],{duration:170});
      }
      distanceMM=1000*Math.min(2.72,room<.9?1.54:room);
      walkLength=walkDuration(distanceMM);
      origin.copy(center);
    }else if(age!==undefined&&state.walking)state.age=age;
    if(state.walking)advance();
    motionLabel();
    if(!state.eating||state.chewAge===0||motion&&age!==undefined)equip();
    reflect();
  }
  const reflect=streetUI(canvas,state,setup,pick,q.has('clean'));
  reflect();
  function draw(present=true){
    const {time,age,selected,yaw,zoom,walking,eating}=state;
    const grouped=selected<0;
    const trail=walking?journeyAt(age,distanceMM):null;
    const tight=innerHeight<530&&!q.has('clean');
    const targetH=grouped?Math.max(2.7,5.06/camera.aspect):Math.max(2.53,1.26/camera.aspect);
    const close=Math.max(.93,.72/camera.aspect);
    const whole=camera.aspect<.87?Math.max(targetH,3.04,1.405/camera.aspect):targetH;
    const crop=fixed&&state.crop;
    const height=crop?crop[3]:(grouped?targetH:whole+(close-whole)*zoom)*(tight?1.145:1);
    const angle=32;
    const distance=height*.5/Math.tan(angle*Math.PI/360);
    if(options.portraits){
      options.portraits.focus.value=distance;
      options.portraits.strength.value=grouped?.651:.773+.571*zoom;
    }
    const lookY=(grouped?.91:.92+zoom*(neighbors[selected].eye*.001-.89))+(tight?.018:0);
    const base=center.z;
    focus.set(center.x,lookY,base);
    const forward=state.direction??-.208;
    const heading=forward-yaw,cos=Math.cos(heading),sin=Math.sin(heading);
    if(crop){
      focus.set(crop[0],crop[1],crop[2]).applyAxisAngle(camera.up,forward).add(center);
    }else if(state.sample){
      const bias=(selected===0?.225:.184)*Math.cos(yaw)-.311*Math.sin(yaw);
      focus.x-=bias*cos;focus.z+=bias*sin;
      focus.y-=.181*zoom;
    }
    const rise=crop?crop[4]:(grouped?.26:.16-zoom*.09)+(state.sample?.102:0);
    const tilt=crop?.[5]||0;
    const arm=Math.cos(tilt)*distance;
    camera.position.set(focus.x+sin*arm,focus.y+rise+Math.sin(tilt)*distance,focus.z+cos*arm);
    camera.lookAt(focus);
    camera.fov=angle;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    counter.hide();
    for(const [i,actor] of cast.entries()){
      actor.root.visible=grouped||selected===i;
      if(!actor.root.visible)continue;
      const x=grouped?(i-1.5)*1.117:0,z=grouped?Math.abs(i-1.5)*.028:0;
      actor.root.position.set(center.x+x*cos+z*sin,0,base+z*cos-x*sin);
      actor.root.rotation.y=forward;
      const seconds=clips[actor.look.id].action;
      let chew=eating?clamp((state.chewAge-i*state.stagger)/seconds,0,1):0;
      let pickup=null;
      if(state.sample){
        const time=eating?state.chewAge:tastingDuration;
        const u=clamp(time/pickupSeconds,0,1);
        chew=clamp(.144*u+Math.max(0,time-pickupSeconds)/seconds,0,1);
        pickup=counter.present(i,u,chew,eating);
      }
      actor.pose({t:time,route:trail,chew,pickup,look:grouped?-x*.132:.054});
      frame(actor,chew,grouped,pickup,pickup&&counter.mounts.get(i).portion);
      for(const [j,d] of actor.contact.entries()){
        const foot=actor.limbs[j].foot;
        d.position.x=foot.position.x*.001;
        d.position.z=actor.body.position.z+foot.position.z*.001+.068+.107*Math.sin(foot.rotation.x);
        d.visible=actor.limbs[j].groundClearance<36;
      }
    }
    if(!present)return;
    world.weather(time);world.detail(camera.position);
    lights.moving?.update(world.wind?.time??0);
    light.target.position.copy(focus).setY(.8);
    light.position.copy(light.target.position).addScaledVector(sunlight,5.9);
    light.updateMatrixWorld();light.target.updateMatrixWorld();light.shadow.needsUpdate=true;
    lights.update(camera,sky,pipeline.params);
    pipeline.render();
  }
  const info=()=>({revision:T.REVISION,gpu,drawing:[canvas.width,canvas.height],calls:renderer.info.render.calls});
  function step(dt){
    const elapsed=state.half?dt*.5:dt;
    if(!reduced.matches||state.motion!=='idle')state.time+=elapsed;
    if(state.eating)state.chewAge+=elapsed;
    if(state.walking)state.age+=dt;
    if(state.zoom!==zoomTo){
      const before=state.zoom>.51;
      state.zoom+=(zoomTo-state.zoom)*(1-Math.exp(-14*dt));
      if(Math.abs(zoomTo-state.zoom)<.001)state.zoom=zoomTo;
      if(before!==(state.zoom>.51))reflect();
    }
    let changed=false;
    if(state.walking){
      advance();
      if(state.age>=walkLength){state.age=0;state.walking=false;changed=true}
    }
    if(state.eating&&state.chewAge>=tastingDuration){
      state.chewAge=0;state.eating=false;changed=true;
    }
    if(changed){motionLabel();if(!state.eating)equip();reflect()}
  }
  const level=window.lane={cast,scene,camera,renderer,world,route,lights,info,draw,step,state,setup,clips,counter,audio,ready:false};
  window.failed=false;
  draw();await renderer.backend.device?.queue?.onSubmittedWorkDone();
  draw();await renderer.backend.device?.queue?.onSubmittedWorkDone();
  opening.remove();
  level.ready=true;
  let before=performance.now();
  function update(now){
    step(Math.max(0,Math.min(.067,(now-before)*.001)));before=now;
    draw();requestAnimationFrame(update);
  }
  if(!fixed)requestAnimationFrame(update);
}
