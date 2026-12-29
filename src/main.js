import {ordinaryTargets} from './webkit.js';
import {door} from './front-door.js';
import {store} from './keep.js';
import {protectReload} from './graphics-retry.js';
import {startShaders} from './start-shaders.js';
import {readStreetCapture,uploadStreetCapture} from './street-capture.js';
import {pixelRatio,readGraphics,shadowSize,presets,graphicsPreset,automaticGraphics} from './graphics.js';
import {autoQuality,qualityLadder,leastPixels,firstLevel,graphicsCard,recallQuality,rememberQuality,forgetQuality} from './auto-quality.js';
import {distantScenery} from './distant-scenery.js';
import {constrainedDevice,renderSession,discardScene} from './render-session.js';
import {mountGraphics} from './graphics-ui.js';
import {stepsOnCake,stepLight} from './footsteps.js';
import {prepareIcing} from './icing.js';
import {edibleGround} from './ground.js';
import {startPropReplay} from './replay-props.js';
import {previewStreet} from './street-replay.js';
import {previewTiles} from './street-checkpoint.js';
import {forkStage} from './fork.js';
import {play} from './taste.js';
import {rapierReady} from './gravity.js';
import {plan,bin} from './portions.js';
import { carve,hideSource,reveal } from './carve.js';
import { canopyShadows, movingShadows } from './canopy.js';
import { bake,indirectLight } from './indirect.js';
import * as T from 'three/webgpu';
import {fade,mix} from './scalar.js';
import { dressSurfaces } from './surfaces.js';
import { daylight, textures, reflections, film } from './light.js';
import { Streetscape } from './plan.js';
import { sphereWalk } from './sphere-walk.js';
import { buildValley } from './valley.js';
import { startTerrain } from './prepare-valley.js';
import { R,center,coordinates } from './earth-space.js';
import { buildStreet,startStreetWork } from './world.js';
import {duration,sizeText} from './journey.js';
import {toolArt} from './cutlery-ui.js';
import {scalePreview} from './preview.js';
import { lookAround } from './walk.js';
import { streetPortraits } from './neighbor-stage.js';
import {mountTitle} from './title.js';
import {dismissOpening,finishUploads,watchStartup} from './loading-input.js';
import {shortTurns,inTurns} from './short-turns.js';
import {worldVisibility} from './world-visibility.js';
import {shaderLanes} from './shader-lanes.js';
import {shaderCrew} from './shader-crew.js';
import {rest} from './rest.js';


const {q,route,timing,title}=door;
const reports=route.reports;
const session=renderSession();
let stopped=false;
const opening=document.getElementById('opening'),status=document.getElementById('status');
// Give input and painting a chance between chunks without waiting for a
// whole new frame after every chunk, including when the tab is hidden.
const next=()=>document.hidden?rest():new Promise(resolve=>requestAnimationFrame(resolve));
const since=performance.now();
timing.mark('Open file');
const timer=document.createElement('span');
timer.id='loadingTime';timer.setAttribute('aria-hidden','true');
let ticker;
if(!q.has('quiet')){
  status.before(timer);
  const tick=()=>{timer.textContent=(performance.now()/1000).toFixed(1)+' s'};
  tick();ticker=setInterval(tick,250);
}
// The two builders finish in either order. Keep one forward-moving track
// through the street, landscape, optional save replay and first GPU frames.
const stages={'Laying the sidewalks':6,'Planting the gardens':14,'Painting the porches':21,
  'Finishing the block':27,'Raising the water tower':31,'Tracing the coast':34,
  'Lighting the river':25,'Lighting the neighborhood':36,'Reflecting the afternoon sun':40,
  'Filling the cakes':43,'Meeting the neighbors':60,'Setting the table':78};
let completed=0,restoring=false,worldEnd=78;
let watchdog;
if(door.open)door.asked.then(()=>{
  if(!stopped&&!door.level.ready){
    watchdog=watchStartup(visible=>door.menu.retry(visible,reloadGraphics));
  }
});
function advance(value){
  if(value<=completed||q.has('quiet'))return;
  completed=Math.min(100,Math.round(value));
  opening.style.setProperty('--loaded',completed+'%');
  door.progress(completed);
  watchdog?.pulse();
}
const progress=async (message,restored)=>{
  reports?.building(message);
  if(stopped)throw Error('Rendering interrupted');
  if(!q.has('quiet')){
    const part=typeof restored==='number'?(43+restored*.35)/78:(stages[message]||0)/(restoring?78:43);
    advance(worldEnd*Math.min(1,part));
    const label=message.replace(/\d+%$/,completed+'%');
    if(status.textContent!==label)status.textContent=label;
    door.tell(label);
  }
  console.debug(Math.round(performance.now()-since)+'ms',message);
  await rest();
};
function returning(route){
  const {score,here,extras}=route;
  if(!score.bites||q.has('quiet'))return;
  const fork=extras.gear.current;
  const card=document.createElement('div');
  card.id='returning';
  const count=score.bites.toLocaleString('en-US')+(score.bites===1?' scoop':' scoops');
  const time=here.seconds>=1?' · '+duration(here.seconds):'';
  card.innerHTML=toolArt(fork)+'<div><b>'+fork.name+'</b><small>'+count+' · '+sizeText(here.size)+time+'</small></div>';
  timer.before(card);
}
async function reloadGraphics(event){
  const button=event.currentTarget;
  button.disabled=true;
  if(await protectReload(route,store))return session.reload();
  button.disabled=false;
  const notice=button.closest('dialog');
  if(notice)notice.firstChild.textContent='Save failed. Keep this tab open.';
  else door.menu?.busy('Save failed. Keep this tab open.');
}
function recoveryScreen(message){
  if(stopped)return;
  stopped=true;
  session.mark();
  reports?.issue(message);
  watchdog?.stop();
  clearInterval(ticker);
  door.unlock();
  window.failed=true;
  const notice=document.createElement('dialog');
  notice.setAttribute('aria-label',message);
  notice.style.cssText='background:#271924;color:#fff4d8;border:0;border-radius:24px;text-align:center;padding:2rem;max-width:min(25rem,85vw);font:600 20px Outfit,sans-serif';
  const retry=document.createElement('button');
  retry.style.cssText='display:block;margin:1.2rem auto 0;padding:.7rem 1.3rem;color:#30202b;background:#ffeab8;border:0;border-radius:2rem;font:inherit;cursor:pointer';
  retry.textContent='Reload game with lighter graphics';
  retry.onclick=reloadGraphics;
  notice.append(message,retry);
  notice.oncancel=e=>e.preventDefault();
  document.body.appendChild(notice);notice.showModal();
}
async function start(){
  let nav,busy=true;
  function interrupt(message='Game interrupted'){
    busy=true;
    try{nav?.suspend()}finally{recoveryScreen(message)}
  }
  const recovering=session.recovering||q.has('safeGraphics');
  // A computer which couldn't keep up last time, even at the smallest
  // picture, opens the lighter world made for phones. The same saves and
  // cuts fit both.
  const auto=!recovering&&automaticGraphics(q),past=auto?recallQuality():null;
  const phone=constrainedDevice(matchMedia('(pointer:coarse)').matches,navigator);
  const light=!phone&&!!past?.light;
  const limited=recovering||phone||light,crowded=limited&&!light;
  const defaultPreset=limited?'Performance':'Quality';
  const graphics=recovering?{...presets.Performance}:readGraphics(q,defaultPreset);
  const levels=qualityLadder(light?'light':limited?'phone':'desktop');
  const quality=autoQuality({levels,level:levels.findIndex(l=>l.name===past?.level),slow:phone?24:undefined});
  let lawn=1;
  function automatic(){
    Object.assign(graphics,quality.level.values);lawn=quality.level.lawn;
  }
  quality.on=graphics.auto=auto;
  if(auto)automatic();
  const lite=limited||q.has('lite')||matchMedia('(max-width:740px)').matches;
  const defaults={
    defaultPreset,limited,
    fixed:q.has('fixed')&&q.has('frames'),
    threaded:!q.has('localcut')&&(!q.has('frames')||q.has('threaded')),
    still:q.has('still')||matchMedia('(prefers-reduced-motion: reduce)').matches,
    lite,glow:!recovering&&!q.has('noglow'),ambient:!limited&&!q.has('noao'),aoScale:Number(q.get('ao'))||(lite?.46:.65),
    shadow:recovering?1536:Number(q.get('shadow'))||(limited?2048:lite?3584:6656),
    probe:recovering?128:Number(q.get('probe'))||(lite?128:256),
    leastPixels:leastPixels(phone||recovering),
    maxPixels:recovering?700000:q.has('full')?18000000:limited?900000:lite?1100000:2140000
  };
  // Film composites already-resolved images over the entire canvas.
  // The scene and utensil passes own their four coverage samples. A
  // second resolve of the fullscreen triangle has no edges to smooth.
  const aa=!limited&&!q.has('noaa'),composite=navigator.gpu&&!q.has('gl')&&!q.has('raw');
  ordinaryTargets();
  const renderer=new T.WebGPURenderer({
    antialias:aa&&!composite,alpha:false,powerPreference:'high-performance',
    // Preserve millimetre separations all the way to the cross streets.
    // Three falls back to conventional depth on older WebGL2 devices.
    reversedDepthBuffer:true,forceWebGL:q.has('gl')
  });
  // Install before init so a loss while building the world is recoverable too.
  const deviceLost=renderer.onDeviceLost;
  renderer.onDeviceLost=info=>{
    deviceLost.call(renderer,info);
    if(info.reason!=='destroyed')interrupt('Graphics interrupted');
  };
  const device=renderer.init(),background=!q.has('localterrain');
  const terrain=startTerrain({lite,background,limited});
  if(background)startStreetWork();
  const painting=textures(lite,!q.has('gl'),background);
  const place=route.place;
  restoring=!!route.score.bites&&route.here.ratio<1;
  let savedStreet;
  // A recovery launch rebuilds excavations from the authoritative strokes.
  // Don't trust the same derived terrain snapshot that just failed.
  if(restoring&&!recovering&&defaults.threaded&&!q.has('noearly')&&route.canSave)savedStreet=previewTiles(route.here.events,lite,limited);
  returning(route);
  await device;
  if(stopped)return;
  const gpu=!!renderer.backend.isWebGPUBackend;
  door.reportReady=()=>reports?.world(timing,gpu?'WebGPU':'WebGL2',graphics.auto?quality.level.name:graphicsPreset(graphics),limited,recovering,graphics.auto);
  if(auto&&!past.level&&!limited){
    quality.begin(firstLevel(graphicsCard(renderer.backend)));
    automatic();
  }
  defaults.sceneSamples=composite&&aa&&!renderer.backend.compatibilityMode?4:renderer.samples;
  defaults.temporal=gpu&&aa;
  if(!gpu){defaults.ambient=false;defaults.shadow=Math.min(6144,defaults.shadow)}
  defaults.shadow=Math.min(defaults.shadow,renderer.backend.device?.limits.maxTextureDimension2D||8192);
  console.info('Three.js r'+T.REVISION+' / '+(gpu?'WebGPU':'WebGL2 fallback'));
  const options={...defaults,skipOpening:recovering&&door.fresh,
    shadowBudget:defaults.shadow,shadow:shadowSize(defaults.shadow,graphics.shadows),
    place,background,bitmap:gpu,localShadows:gpu,savedStreet,
    webglCapture:limited&&!!renderer.backend.isWebGLBackend,
    bounce:q.has('simplelight')?0:lite?2:3};
  const capture=(typeof __NEIGHBORS__!=='undefined'&&__NEIGHBORS__)||q.has('noenv')||q.has('liveprobe')?null:readStreetCapture(options);
  savedStreet=null;
  const warmIntro=title&&!route.score.bites&&!route.here.view&&!q.has('still');
  function openLanes(){
    const d=renderer.backend.device;
    if(!gpu||!d||q.has('raw')||q.has('nolanes')||Object.hasOwn(d,'createRenderPipelineAsync'))return null;
    // A retry uses only the main WebGPU device, without extra workers.
    const cores=crowded?Math.min(4,navigator.hardwareConcurrency||4):undefined;
    return shaderLanes(d,crowded?3:undefined,recovering||q.has('nocrew')?null:shaderCrew(d,{cores}),
      {onStall:()=>reports?.issue('Shader queue stalled')});
  }
  const lanes=openLanes();
  // On a phone, preparing the first real frames can cost more than
  // building the entire street. Report work completed, never a timer.
  const mobileLaunch=limited&&door.open&&!!lanes;
  if(mobileLaunch)worldEnd=34;
  const unwatch=lanes?.onProgress(({done,total})=>{
    watchdog?.pulse();
    if(mobileLaunch&&completed>=worldEnd)advance(worldEnd+20*done/total);
  });
  const completing=mobileLaunch?fraction=>advance(64+30*fraction):null;
  const releaseShaders=capture&&!q.has('raw')&&!q.has('noearlygpu')?
    startShaders(renderer,options,warmIntro,lanes):null;
  const bounce=capture?.then(data=>data?.bounce);
  const scene=new T.Scene();
  // The scene itself never moves. Left on automatic, it recomputes the
  // position of every object below it, still or not, in every pass.
  scene.matrixAutoUpdate=false;
  const camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.045,1450);
  const map=new Streetscape(place);
  let lab=null,elapsed=0,last=performance.now(),turns=null,behind=null,settled=null;
  document.title=route.preview?'Eat the Earth · Scale Test':'Eat the Earth · True Scale';
  document.body.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','Eat the Earth. Click to scoop at the center dot. Hold for a thicker piece and drag to steer the cut. Hold E to keep eating. Walk with WASD, jump with Space and crouch with C. Press G for your world or Escape to pause.');
  let previousWidth,previousHeight,previousRatio;
  function resize(){
    const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
    const ratio=pixelRatio(w,h,devicePixelRatio,defaults.maxPixels,graphics.scale,graphics.auto?defaults.leastPixels:0);
    if(limited){
      // Changing pixel ratio and viewport separately reallocates the
      // canvas twice during phone rotation, often under memory pressure.
      if(w!==previousWidth||h!==previousHeight||ratio!==previousRatio){
        renderer.setDrawingBufferSize(w,h,ratio);
        Object.assign(renderer.domElement.style,{width:w+'px',height:h+'px'});
        previousWidth=w;previousHeight=h;previousRatio=ratio;
      }
    }else{
      renderer.setPixelRatio(ratio);renderer.setSize(w,h);
    }
    camera.aspect=w/h;
    camera.updateProjectionMatrix();nav?.resize();
  }
  resize();window.addEventListener('resize',resize);
  const tex=options.streetPaint=await painting;
  const lights=daylight(renderer,scene,tex,options);
  const street=new T.Group();
  street.name='Sycamore Lane';scene.add(street);
  // Submit the finished atlas maps while the street is built. The same
  // renderer owns these textures and all later draws on this queue.
  const upload=gpu?(...maps)=>{for(const map of maps)renderer.initTexture(map)}:null;
  if(!limited&&restoring&&options.threaded&&typeof Worker!=='undefined'&&!q.has('noearly')&&!options.savedStreet?.loading){
    options.earlyCuts=previewStreet(route.here.events,lite,navigator.hardwareConcurrency||2,undefined,route.size());
  }
  const [block,land]=await Promise.all([
    buildStreet({scene:street,tex,map,progress,options}),
    buildValley(options,progress,terrain,upload),
    tex.ready(gpu)
  ]);
  block.fitUtilities(land.geo);
  await progress('Lighting the neighborhood');
  // Live baking normally updates every world transform as a side effect.
  // Keep that invariant when restoring a precomputed lighting volume.
  const volume=await bounce;
  if(volume)street.updateMatrixWorld(true);
  if(options.bounce)lights.indirect=indirectLight(street,lights,options.bounce,volume);
  let volumes;
  if(typeof __BAKE_LIGHT__!=='undefined'&&__BAKE_LIGHT__){
    volumes={2:bake(street,2).field,3:lights.indirect.texture.image.data};
  }
  const {landscape,planet,geo,keyAt}=land;
  scene.add(landscape,planet);
  dressSurfaces(scene);
  await rest();
  lights.canopy=canopyShadows(street);
  await rest();
  const tags=new Set();
  scene.traverse(o=>{for(const r of o.regions||[])tags.add(r.tag)});
  for(const tag of tags){
    plan(tag);
    if(tag.blocks.length)continue;
    const frame=tag.frame.elements;
    const x=frame[12],z=frame[14];
    if(tag.kind==='tree'&&Math.hypot(x,z)<86.5){
      tag.blocks.push(map.disk(scene,x,z,tag.h*(tag.type==='birch'?.014:.022)));
    }else if(tag.kind==='fence'){
      const endX=x+frame[0]*tag.length,endZ=z+frame[2]*tag.length;
      tag.blocks.push(map.rect(scene,Math.min(x,endX)-.046,Math.min(z,endZ)-.046,
        Math.max(x,endX)+.046,Math.max(z,endZ)+.046));
    }
  }
  // Append new sections after the original scenery to preserve saved cut IDs.
  const ordered=Array.from(tags).sort((a,b)=>!!a.extension-!!b.extension);
  await rest();
  if(restoring&&options.threaded&&!q.has('noearly')&&(!lite||limited)){
    // Match the small restore pool, even on phones reporting 8+ cores.
    // Preparing the first damaged prop can overlap the camera and tools.
    const cores=crowded?Math.min(3,navigator.hardwareConcurrency||2):navigator.hardwareConcurrency;
    options.earlyProps=startPropReplay(route.here.events,ordered,cores);
  }
  const orbit=sphereWalk(map,geo,options);
  const world={...block,geo,street,landscape,planet,keyAt,orbit,radius:R,center,
    filmMaps:{color:land.skin.map,clouds:land.clouds,stars:tex.stars},
    coordinates,weather(t){block.weather(t);land.weather(t)}};
  if(typeof __NEIGHBORS__!=='undefined'&&__NEIGHBORS__){
    await progress('Meeting the neighbors');
    return streetPortraits({world,renderer,lights,options,q,scene,camera,gpu,route,opening});
  }
  nav=lookAround(camera,renderer.domElement,map,q,world,route);
  nav.view(Number(q.get('view'))||1);
  await rest();
  options.hand=forkStage(renderer,options,scene,camera,lights.sun);
  dressSurfaces(options.hand.scene);
  options.hand.move(0,0,null,{x:.5,y:.5},0);
  await rest();
  const pipeline=q.has('raw')?{render:()=>renderer.render(scene,camera)}:film(renderer,scene,camera,options);
  pipeline.effects?.(graphics);
  options.stepLight=stepLight(options);
  lights.moving=movingShadows(scene,lights.sun,world.wind,options);
  await progress('Reflecting the afternoon sun');
  const cached=uploadStreetCapture(renderer,await capture);
  const probe=q.has('noenv')?null:reflections(renderer,scene,world.vehicles,lights,options,cached?.cube);
  renderer.setClearColor(0,0);
  options.hand.fork.setReflections(probe?.texture,options.hand.scene.environmentRotation);
  options.hand.scene.environment=scene.environment;options.hand.scene.environmentIntensity=.263;
  const icing=prepareIcing(renderer,scene,land,cached?.street);
  await rest();
  const cuts={tags:ordered,carve,bin,reveal,hideSource};
  await rapierReady;
  cuts.ground=edibleGround({scene,map,world,tags:ordered});
  await progress('Filling the cakes');
  const shoes=stepsOnCake(scene,camera,orbit,options);world.shoes=shoes;
  const game=play({scene,camera,world,options,nav,map,lights,cuts,renderer,quiet:q.has('quiet'),route,restart});
  // The replay workers own their data. Upload finished textures and
  // prepare the audio context while they solve the first batch. Neither
  // operation draws a partially restored world or advances the player.
  timing.mark('Build world');
  const replay=game.restore(progress,restoring,timing);
  if(restoring&&gpu&&options.threaded){
    game.sound.wake(true);
    const maps=new Set();
    street.traverseVisible(o=>{
      const m=o.material;
      if(m?.visible)for(const map of [m.map,m.normalMap,m.roughnessMap]){
        if((map?.isCanvasTexture||map?.isDataTexture)&&map.image?.width)maps.add(map);
      }
    });
    let until=performance.now()+8;
    for(const map of maps){
      renderer.initTexture(map);
      if(performance.now()>until){await rest();until=performance.now()+8}
    }
  }
  nav.recall();
  const farView=distantScenery(world,cuts.ground);
  const visibility=worldVisibility({renderer,scene,camera,lights,main:pipeline.main,
    issue:reason=>reports?.issue(reason),unavailable:()=>interrupt('The map could not be displayed'),
    expected(){
      if(stopped||busy||document.hidden||!nav.enabled||level.menu?.open||level.intro?.playing||
        game.active||game.ui.open||!Number.isFinite(game.clearance))return false;
      return game.allowed(game.pick(.5,.5,undefined,true));
    }});
  if(recovering&&restoring)visibility.recover();
  const toHand=new T.Quaternion();
  function draw(){
    level.intro?.pose();
    cuts.ground.prepareView(camera.position);
    world.wind?.settle(game.active);
    lights.moving?.update(world.wind.time);
    world.detail(camera.position,lawn);
    lights.update(camera,orbit.sky,pipeline.params,cuts.ground);
    if(lights.sun.shadow.needsUpdate)lights.moving?.local?.reset();
    // The center ray, world and contact lens stay aligned throughout a bite.
    let patch;
    try{
      // The wrist renders in a second, eye-relative scene. Bring its
      // reflection frame back to the same local sky as the street.
      toHand.copy(camera.quaternion).invert().multiply(orbit.sky).premultiply(options.hand.camera.quaternion);
      options.hand.scene.environmentRotation.setFromQuaternion(toHand);
      level.party?.present();
      patch=options.hand.impression(game.active);
      // The contact pass compares two lenses at submillimetre depth.
      // Integrate the world only while the tool is clear of the surface.
      if(level.ready&&!level.menu?.open&&pipeline.main?.arrival)pipeline.main.arrival=null;
      farView.begin(camera);
      pipeline.render(!!game.active||!!options.hand.contactBlend.value,route.score.bites);
    }
    finally{
      farView.end();
      patch?.restore();
      level.party?.restore();
      level.intro?.restore();
    }
  }
  function renderAt(t){nav.cinematic(t);world.weather(t);draw()}
  function step(dt,clockDt=dt){
    if(level.menu?.open){
      game.settle();
      return;
    }
    if(level.beforeStreet?.(dt)){
      elapsed+=dt;world.weather(elapsed);return;
    }
    lab?.step(dt);
    nav.step(dt);elapsed+=dt;world.weather(elapsed);
    // The first input after resizing can arrive before the next draw.
    // Use the new depth range when testing contact against the lens.
    lights.clip(camera);
    game.tick(dt,elapsed,clockDt);
    shoes.update(dt,cuts.ground.cells.size,route.here.ratio===1);
    level.party?.step(dt);game.flush(dt);
    level.story?.step(dt);
  }
  let interrupted=false,phase,stepped=0,drawn=0;
  function frame(now){
    if(stopped)return;
    try{
      advanceFrame(now);
      interrupted=false;
    }catch(error){
      // A thrown exception used to prevent every subsequent frame.
      // Roll back an unpaid local bite. If the next frame also fails,
      // preserve the last save and offer a clean reload instead of looping.
      reports?.issue('Frame exception · '+phase);
      console.error('Interrupted game frame',error);
      if(level.party)return interrupt();
      if(interrupted){
        // Only a repeated render failure can switch an existing solo
        // save to the simpler renderer. Never replay a payment or cut.
        if(!restoring||phase!=='draw'||interrupted!=='draw'||game.active||
           level.menu?.open||level.intro?.playing)return interrupt();
        try{if(!visibility.recover())return interrupt()}catch{return interrupt()}
      }else if(game.active){
        try{game.stop();game.ui.miss('Scoop interrupted. Try again.')}
        catch{return interrupt()}
      }
      interrupted=phase;
    }
    requestAnimationFrame(frame);
  }
  function advanceFrame(now){
    phase='step';
    // Physics needs short steps. A slow GPU should still accrue the
    // same active time per second as a fast one.
    const clockDt=Math.max(0,(now-last)*.001),dt=Math.min(.065,clockDt);last=now;
    if(!busy){
      const next=quality.sample(clockDt*1000,{
        // Menus, loading and the first shaders say little about play.
        active:!behind&&!document.hidden&&!level.menu?.open&&!game.ui.open&&!panel.open,
        canRise:!level.intro?.playing,step:stepped,draw:drawn});
      if(quality.settled&&(quality.level.name!==rememberedLevel||quality.struggling&&!rememberedLight)){
        rememberedLevel=quality.level.name;
        rememberedLight=quality.struggling;
        rememberQuality(rememberedLevel,rememberedLight);
      }
      if(next){
        applyGraphics({...next.values,auto:true},next.lawn);
        panel.refresh();
      }
      const begun=performance.now();
      if(behind&&!turns.live(level.menu?.open||level.intro?.playing?4:2)&&++behind.frames>2)settled();
      step(dt,clockDt);
      const simulated=performance.now();
      phase='draw';
      // Finish shader warmup, then leave the opaque title alone on the GPU.
      if(behind||!level.menu?.open)draw();
      stepped=simulated-begun;drawn=performance.now()-simulated;
      phase='visibility';
      if(!level.menu?.open&&!level.intro?.playing)visibility.frame();
      phase='metrics';
      reports?.frame(document.hidden,game.ui.open||level.menu?.open,!!game.active,level.party?.count||1);
      if(timing.sampling){
        if(level.menu?.open||document.hidden)timing.interrupt();
        else if(nav.enabled)timing.frame(renderer.backend.device?.queue);
      }
    }
  }
  const info=()=>{
    let count=0,tris=0;
    scene.traverseVisible(o=>{if(o.isMesh){count++;tris+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.count||1)}});
    return {gpu,revision:T.REVISION,elements:count,triangles:tris,render:renderer.info.render.calls,visible:renderer.info.render.triangles,
      memory:renderer.info.memory,drawing:[renderer.domElement.width,renderer.domElement.height],elapsed:Math.round(performance.now()-since)};
  };
  const leaving=()=>{
    reports?.pause();
    if(busy||!route.canSave||level.menu?.open||level.intro?.playing)return;
    if(!game.active||game.active.paid)nav.remember();
    route.save(true);
  };
  window.addEventListener('pagehide',leaving);
  // A phone may close a page in the background without another word.
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)leaving();else last=performance.now();
  });
  function restart(fromTitle=false){
    if(busy||level.party||!!level.menu?.open!==fromTitle||!route.clear())return false;
    busy=true;
    try{
      game.clean();
      nav.grow(route.size(),true);nav.view(1);
      game.ui.resume();
      if(lab)lab.start();else nav.hint(false,true);
      if(!fromTitle)reports?.restart();
      return true;
    }finally{busy=false}
  }
  const level=window.lane=Object.assign(door.level,{timing,quality,game,cuts,scene,camera,nav,renderer,options,lights,pipeline,probe,world,map,place,route,
    view:nav.view,draw,renderAt,step,ready:false,info});
  // Registered after leaving() so that the last save is committed first.
  if(limited)window.addEventListener('pagehide',event=>{
    if(discardScene(event,level))stopped=true;
  });
  const features=pipeline.effects?defaults:{...defaults,temporal:false,glow:false,ambient:false};
  features.automatic=()=>quality.level.values;
  let rememberedLight=light,rememberedLevel=quality.level.name;
  function applyGraphics(draft,density=1){
    // The pixel floor only applies to automatic settings.
    const rescale=draft.scale!==graphics.scale||!!draft.auto!==!!graphics.auto;
    reports?.graphics(draft.auto?quality.level.name:graphicsPreset(draft,features),!!draft.auto);
    Object.assign(graphics,draft);lawn=density;
    const width=shadowSize(defaults.shadow,graphics.shadows);
    if(width!==options.shadow){
      options.shadow=width;
      lights.setShadowSize(width);
      lights.moving?.setShadowSize(width);
      pipeline.main?.refreshShadows(renderer);
    }
    pipeline.effects?.(graphics);
    if(rescale)resize();
  }
  const panel=mountGraphics(graphics,features,gpu,draft=>{
    // Asking for automatic again also gives the full scenery another try.
    if(draft.auto&&!graphics.auto)forgetQuality();
    quality.on=draft.auto;
    applyGraphics(draft,draft.auto?quality.level.lawn:1);
  });
  if(typeof __BAKE_LIGHT__!=='undefined'&&__BAKE_LIGHT__){
    const {bakeLight}=await import('../tools/bake-light.mjs');
    level.bakeLight=()=>bakeLight(renderer,probe,icing,volumes);
  }
  if(q.has('frames'))level.ray=new T.Raycaster();
  const lamps=()=>{
    const list=[lights.sun,options.stepLight?.light,options.hand.castLight,...lights.moving?.samples||[]];
    options.hand.scene.traverse(o=>{if(o.isLight&&o.castShadow)list.push(o)});
    return list;
  };
  turns=(gpu||options.webglCapture)&&!q.has('raw')&&!q.has('oneturn')?shortTurns(renderer,lamps,limited?lanes:null):null;
  const hidden=(view,options)=>turns?turns.settle(view,options):view();
  async function finishView(view,options){
    const complete=await turns.complete(view,options);
    if(complete&&visibility.inspect())return turns.complete(view,options);
    return complete;
  }
  // A completed save starts above the planet. The opening and street
  // may never have been drawn, even once. Keep the title responsive and
  // the first frame of the birthday film off screen until it is ready.
  level.newGame=async progress=>{
    if(!restart(true))return false;
    if(turns&&!behind){
      // On a restored game the initial shader workers may already be
      // gone. Reopen them for the birthday, then release them again.
      const retry=watchStartup(visible=>level.menu.retry(visible,reloadGraphics));
      let batch;
      try{
        progress(.08);
        if(mobileLaunch){await lanes.within(0);batch=openLanes()}
        batch?.onProgress(retry.pulse);
        if(!lite)pipeline.main?.openStreet();
        const film=await level.intro.prime(draw,hidden);
        progress(.38);
        await hidden(draw);
        await finishView(film||draw,{progress:f=>progress(.4+.58*f)});
        progress(1);
      }finally{
        retry.stop();
        batch?.within(0).then(batch.close);
      }
    }
    return true;
  };
  // A steep saved eye can leave the entire street outside the first
  // frame. Exercise the skyline during the hidden warmup.
  // Change only the camera lens and orientation, never the player's
  // pose. Temporal history rejects the view change on the next draw.
  // From the valley the entire town can enter the frustum in just one
  // frame. Warm that skyline while the workers are still restoring cuts.
  const steep=()=>restoring&&title&&gpu&&!lite&&camera.position.lengthSq()<1200**2&&
    (Math.abs(camera.getWorldDirection(new T.Vector3()).y)>.55||
      camera.position.lengthSq()>180**2&&route.here.events.length>512);
  function skyline(){
    const look=camera.quaternion.clone(),lens=camera.fov;
    try{
      const {x,y,z}=camera.position;
      camera.lookAt(0,y-.12*Math.max(10,Math.hypot(x,z)),Math.hypot(x,z)<5?-14:0);
      camera.fov=Math.max(103,lens);camera.updateProjectionMatrix();
      draw();
    }finally{
      camera.quaternion.copy(look);camera.fov=lens;camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    }
  }
  // The cutters keep this page waiting for about half of the restore.
  // Prepare the street in those gaps. Only the cuts are left for after.
  let back=false;
  // On a large mobile save, prepare the surrounding street while the
  // cutters work. A down-facing save otherwise compiles it on the first
  // swipe. Never upload temporary patches that subsequent cuts replace.
  const nearbySave=limited&&gpu&&restoring&&title&&route.here.events.length>=384&&
    camera.position.lengthSq()<1200**2&&!q.has('noearly');
  function surroundings(){
    const patches=cuts.ground.root,visible=patches.visible;
    patches.visible=false;
    try{skyline()}finally{patches.visible=visible}
  }
  const ahead=turns&&options.threaded&&(steep()||nearbySave)&&!q.has('frames')?
    rest().then(()=>!back&&hidden(nearbySave?surroundings:skyline,{enough:{now:()=>back}})):null;
  await replay;back=true;
  await ahead;
  if(stopped)return;
  if(restoring)timing.mark('Restore cuts');
  nav.recall();
  window.failed=false;
  game.ui.resume();
  resize();step(0);
  await progress('Setting the table');
  // A busy physics step can consume the entire slice. Finish packing
  // before the GPU sees even one patch, or the first turn has to upload
  // both the individual meshes and their combined replacements.
  if(restoring){
    let packing;
    do{
      const deadline=performance.now()+7;
      do{
        packing=pipeline.main?.prepareCuts?.(cuts.ground?.root,131072);
      }while(packing&&performance.now()<deadline);
      if(packing)await rest();
    }while(packing);
  }
  // Loose pieces come to rest while the hidden views are prepared.
  const resting=(async()=>{
    if(!restoring)return;
    const until=performance.now()+820;
    while(game.settle(.3)&&performance.now()<until)await rest();
  })();
  // Prime temporary crumbs and hand shadows after the idle step.
  timing.mark('Prepare scene');
  if(door.open&&door.fresh&&!options.skipOpening&&turns&&!q.has('still')&&!q.has('frames')){
    // During the picnic the close camera borrows the party lighting.
    // On constrained devices prepare the first scoop under its actual
    // gameplay lights. Use one hidden pass and let compilation overlap
    // building the cast, instead of competing with their opening shot.
    if(limited){
      const ready=await inTurns(game.warmParts(true),5);
      try{await hidden(draw,{background:gpu&&lanes?ready.later:null})}finally{ready()}
      if(mobileLaunch){advance(54);door.tell('Meeting the neighbors')}
    }
    // The title is already open. The film is
    // the only thing the player can ask for next, so prepare it first.
    // Everything needed for the first bite follows behind the live title.
    mountTitle(level,q,door);
    await rest();
    const film=await level.intro.prime(draw,hidden,mobileLaunch?f=>advance(54+10*f):null);
    if(mobileLaunch)advance(64);
    if(!lite)pipeline.main?.openStreet();
    // Both views share most of their shaders. Wait for the picture that
    // comes next, and change over when Play is pressed in the meantime.
    const enough={now:()=>door.waiting==='play'&&film,signal:door.asked};
    let complete=false;
    if(!enough.now()){
      await hidden(draw,{enough});
      complete=!enough.now()&&await finishView(draw,{enough});
    }
    if(!complete){
      await finishView(enough.now()?film:draw,{progress:completing});
      // The later shots compile while the first ones play. Begin once
      // the rest is sure to arrive in time.
      await lanes?.within(6000);
    }
    timing.mark('Draw first frames');
    unwatch?.();advance(97);
    if(gpu){
      await finishUploads(renderer.backend.device?.queue,limited);
      timing.mark('Wait for GPU');
    }
    if(stopped)return;
    advance(100);
    last=performance.now();busy=false;level.ready=true;
    const wish=door.waiting;
    level.reveal=()=>wish?opening.remove():dismissOpening(opening,document.hidden);
    // Answer an early choice first. The very first live frame has to be
    // the view that was prepared, not a title nobody is looking at.
    const answer=opened();
    requestAnimationFrame(frame);
    if(limited){
      turns.done();
      lanes?.within(0).then(()=>{releaseShaders?.();lanes.close()});
      if(!lanes)releaseShaders?.();
      return answer;
    }
    // Let the live view take over before the next piece of work.
    await next();
    inTurns(game.warmParts(true),5).then(finished=>{
      behind={finished,frames:0};
      turns.follow(finished.samples);
    }).catch(error=>{console.error(error);releaseShaders?.();lanes?.close()});
    settled=()=>{
      behind.finished();behind=null;turns.done();
      lanes?.within(0).then(()=>{releaseShaders?.();lanes.close()});
      if(!lanes)releaseShaders?.();
    };
    return answer;
  }
  const ready=game.warm();
  try{
    advance(mobileLaunch?40:83);
    await rest();
    // At valley scale, a downward view can miss the regional terrain.
    // Prepare it with the saved scale in place, before returning control.
    const distant=restoring&&title&&gpu&&camera.bodySize>=120&&
      camera.position.lengthSq()>18000**2&&camera.position.lengthSq()<150000**2;
    if(steep()||distant)await hidden(skyline);
    else await hidden(draw);
  }finally{ready()}
  advance(mobileLaunch?64:92);
  await resting;
  if(title&&gpu&&!lite&&camera.position.lengthSq()<180**2)pipeline.main?.openStreet();
  await next();
  await hidden(draw);
  if(title){
    mountTitle(level,q,door.open?door:null);
    if(restoring&&door.waiting==='play'){
      // Continue is queued. Finish the real saved view below, without
      // compiling the menu fork or drawing a title nobody will see.
      level.intro.stop();
    }else{
      // PassNode only refreshes once per animation frame, so the actual
      // title needs its own frame after the hidden birthday shots.
      await next();
      if(!route.score.bites&&!route.here.view&&!q.has('still')){
        await level.intro.prime(draw,hidden);
        await next();
      }
      await hidden(draw);
    }
  }
  // Every hidden draw was partial. Finish with a complete one.
  if(turns)await finishView(draw,{progress:completing});
  unwatch?.();
  timing.mark('Draw first frames');
  advance(97);
  // One fence covers the warmup and the first visible frame in order.
  if(gpu)await finishUploads(renderer.backend.device?.queue,limited);
  if(gpu)timing.mark('Wait for GPU');
  releaseShaders?.();
  lanes?.within(0).then(lanes.close);
  advance(100);
  // An open title already has the player's attention, and its buttons.
  const gone=dismissOpening(opening,q.has('quiet')||document.hidden);
  if(!door.open)await gone;
  if(stopped)return;
  if(route.preview&&!q.has('size'))lab=level.lab=scalePreview(level);
  else if(!title&&!q.has('tour')&&route.here.ratio<1)nav.hint(!route.score.bites,true);
  if(q.has('tour'))nav.tour(true);
  last=performance.now();busy=false;
  level.ready=true;if(!title)route.save();
  if(!q.has('frames'))requestAnimationFrame(frame);
}
// Hand the page over to the player, once.
let handedOver=false;
function opened(){
  if(handedOver||stopped)return;
  handedOver=true;
  watchdog?.stop();
  setTimeout(session.clear,20000);
  door.unlock();timing.unlock();door.reportReady?.();clearInterval(ticker);
  // Play may have been pressed while the street was still being built.
  const answer=door.answer();
  window.lane?.reveal?.();
  window.lane?.menu?.animate();
  return answer;
}
start().then(answer=>answer??opened()).catch(err=>{
  console.error(err);
  recoveryScreen('Unable to start the 3D view');
});
