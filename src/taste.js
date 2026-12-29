import {toolSlot} from './cutlery.js';
import {neighborFor} from './neighbors.js';
import * as T from 'three/webgpu';
import { V,clamp,fade } from './lib.js';
import {center as earthCenter} from './earth-space.js';
import {reliefCeiling} from './dimensions.js';
import {prepareSurface,surfaceRaycast} from './ray-sections.js';
import {sunlight} from './day.js';
import {bin,scoopRadius} from './portions.js';
import {timings} from './fork.js';
import {fractureSeed} from './tear.js';
import {armReach,nearClip,inReach,guidance} from './reach.js';
import {carve,disposeCuts,fragmentAt} from './carve.js';
import {baker} from './baker.js';
import {idleCheckpoints} from './idle-checkpoints.js';
import {idleTiles,matchTiles,prefixEnd} from './street-checkpoint.js';
import {previewProps} from './replay-props.js';
import {restoreOrder} from './restore.js';
import {replayThreads} from './street-replay.js';
import {stageCuts} from './stage.js';
import {biteAudio} from './bites-sound.js';
import {gravity} from './gravity.js';
import {restoreWireContact} from './power-lines.js';
import {crumbs} from './crumbs.js';
import {hud} from './pastry-ui.js';
import {pastry,preparePastry,bindCrumb} from './recipes.js';
import {progressFor} from './journey.js';
import {servingSize} from './growth.js';
import {visiblePaint} from './leaf-cut.js';
import {response} from './pressure.js';
import {atOnce} from './short-turns.js';
import {rest} from './rest.js';

function picking(camera,tags,ground,physics){
  const source=new Set(ground.targets);
  for(const tag of tags)for(const r of tag.regions){
    if(r.slot<0||r.mesh.material.isMeshBasicMaterial&&r.mesh.material.transparent)continue;
    source.add(r.mesh);
  }
  // The cutter already computed world bounds for each stationary surface.
  // Its masks leave all positions in place, even through Undo. Pollinators,
  // loose parts and new cuts still use their current geometry and transform.
  const fixed=new Map();
  for(const list of [ground.layers,ground.shells,ground.objects]){
    for(const {o,box} of list)fixed.set(o,box);
  }
  const targets=Array.from(source,o=>({o,box:fixed.get(o)}));
  const sorted=[],ray=new T.Raycaster(),b=new T.Box3(),v=new T.Vector3(),hits=[];
  function include(o,box){
    if(!o.visible||!o.geometry?.index?.count)return;
    if(!box){
      const g=o.geometry;
      if(!g.boundingBox)g.computeBoundingBox();
      box=b.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
    }
    if(!ray.ray.intersectBox(box,v))return;
    const dist=box.containsPoint(ray.ray.origin)?0:v.distanceTo(ray.ray.origin);
    if(dist>ray.far)return;
    sorted.push({dist,o});
  }
  const castSurface=surfaceRaycast();
  for(const o of source)prepareSurface(o.geometry);
  function cast(o){castSurface(o,ray,hits)}
  function pick(x,y,far=Math.max(320,1.45*camera.bodySize),opaqueOnly=false){
    if(!ground.root.visible)return null;
    camera.updateMatrixWorld(true);
    ray.setFromCamera({x:x*2-1,y:1-y*2},camera);
    ray.near=Math.min(.035*camera.bodySize,camera.near);ray.far=far;
    sorted.length=0;
    for(const {o,box} of targets)include(o,box);
    for(const rig of physics.rigs)for(const bit of rig.group)for(const mesh of (bit.skin||bit.root).children)include(mesh);
    for(const patch of ground.along(ray.ray))for(const mesh of patch.children)include(mesh);
    sorted.sort((a,b)=>a.dist-b.dist);
    let result=null;
    for(const {dist,o} of sorted){
      if(dist>ray.far+.0001)break;
      // Overlay glass (including the starting car's headlight) is pickable
      // but doesn't populate the world depth texture.
      if(opaqueOnly&&(!o.material?.depthWrite||o.material.transparent))continue;
      hits.length=0;cast(o);
      for(const h of hits){
        if(h.distance>ray.far||!visiblePaint(o.material,h.uv))continue;
        if(o.groundKey||o.tile){
          const cell=ground.hit(h,camera.bodySize);
          if(!cell)continue;
          result={point:h.point,cell};
        }else if(o.portion){
          if(o.portion.eaten)continue;
          result={point:h.point,bit:o.portion};
        }else{
          const off=h.faceIndex*3;
          const r=o.regions?.find(q=>off>=q.start&&off<q.end);
          if(!r||r.slot<0||r.tag.rigs)continue;
          const local=h.point.clone().applyMatrix4(r.tag.frame.clone().invert());
          const bit=bin(r.tag,local,r.slot);
          if(!bit||bit.empty||bit.eaten)continue;
          result={point:h.point,bit};
        }
        result.surface=o;
        result.exposed=!!o.tile||!!o.material.filling;
        const normal=h.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(o.matrixWorld));
        if(normal.dot(ray.ray.direction)>0)normal.negate();
        if(result.cell?.entry)result.cell.entry.copy(normal);
        result.normal=normal.multiplyScalar(.66).addScaledVector(ray.ray.direction,-.58).normalize();
        ray.far=h.distance;
      }
    }
    return result;
  }
  // Share the ray accelerator with the planet walker. Ground truth after
  // a bite is the remaining shell and its exposed filling, including the
  // floor of a scoop. A ray with no intersection really is a hole.
  // The valley has an opening exactly the size of the town. A nearby
  // scoop can touch a tile's bounds and leave the road under us intact.
  // Trace the surviving paving and its trimmed edges inside that opening.
  const paving=ground.layers.filter(f=>!f.blades&&!f.decoration);
  pick.support=(up,radius,normal,inTown=false,fillLimit=Infinity)=>{
    if(!ground.root.visible)return 0;
    const topRadius=radius+reliefCeiling;
    ray.ray.origin.copy(up).multiplyScalar(topRadius).add(earthCenter);
    ray.ray.direction.copy(up).negate();
    ray.near=0;ray.far=topRadius;
    sorted.length=0;
    for(const o of ground.solids)include(o,fixed.get(o));
    if(inTown)for(const f of paving)include(f.o,f.box);
    for(const patch of ground.along(ray.ray)){
      for(const mesh of patch.children){
        if(mesh.tile||mesh.earthLayer==='terrain'||mesh.earthLayer==='globe'||
            inTown&&mesh.sheet&&!mesh.earthLayer&&!mesh.grassTrim&&!mesh.sheet.decoration)include(mesh);
      }
    }
    let top=0;
    for(const {dist,o} of sorted){
      if(dist>ray.far)continue;
      hits.length=0;cast(o);
      for(const h of hits)if(h.distance<ray.far&&(!o.tile||topRadius-h.distance<=fillLimit)){
        ray.far=h.distance;top=topRadius-h.distance;
        if(normal)normal.copy(h.face.normal).transformDirection(o.matrixWorld);
      }
    }
    return !top&&!ground.cells.size?null:top;
  };
  pick.edge=ground.edge;pick.dug=ground.dug;
  return pick;
}

export function play({scene,camera,world,options,nav,map,lights,cuts,renderer,quiet,route,restart}){
  const {tags,ground}=cuts,hand=options.hand;
  const prep=baker(options.threaded,ground,hand,options.limited);
  const staged=stageCuts(scene,hand);
  const sound=route.sound??=biteAudio({get position(){return window.lane?.camera.position||camera.position}},route.mix);
  const physics=cuts.physics=gravity({scene,lights,map,tags,audio:sound});
  ground.physics=physics;
  const place=route.place,visit=route.here,extras=route.extras;
  for(const [order,t] of tags.entries())t.order=order;
  const effects=crumbs(scene,hand,map,camera,options);
  const pick=picking(camera,tags,ground,physics);
  map.obstacles.landscape(ground);
  world.orbit?.bind(pick);
  const pointer={x:.5,y:.5};
  const log=[],book=route.book;
  let party=null;
  const score={get cal(){return route.score.cal},get bites(){return route.score.bites},book,
    get players(){return party?.count||1},
    get canUndo(){return log.length>0&&(!party||party.canUndo)}};
  const wear=id=>{
    const look=neighborFor(id);
    hand.wear(look);
    world.shoes.wear(look);
  };
  wear(visit.character);
  const ui=hud({score,sound,quiet,nav,undo,reset,stop,route,wear,renderer,location:()=>world.coordinates(camera.position)});
  const position=camera.position.clone();
  let active=null,waiting=null,time=0,foot=0,tour=false;
  const baking=options.threaded&&!quiet&&route.canSave?
    idleCheckpoints(visit,tags,()=>(!active||active.paid)&&!waiting&&!party&&!prep.pending,options.limited):null;
  const paving=options.threaded&&!quiet&&route.canSave?
    idleTiles(visit,ground,options.lite,()=>(!active||active.paid)&&!waiting&&!party&&!prep.pending,options.limited):null;
  let queueSwitch=0,slot=0,model;
  // The paid bite and its return are one stroke. Even a continuous
  // hold can only change cutlery between complete strokes.
  function syncFork(){
    if(active)return;
    if(queueSwitch||slot){
      if(!ui.open&&visit.ratio<1)ui.cycle(queueSwitch,slot);
      queueSwitch=slot=0;
    }
    const item=extras.gear.current;
    if(item===model)return;
    if(model)sound.swap(item);
    model=item;
    if(hand.equip(item))effects.wipe();
  }
  syncFork();
  let press=null;
  const canvas=renderer.domElement;
  let probeTime=0,wasNear=false,missUntil=0;
  const valid=hit=>!!hit&&!hit.cell?.limit;
  const allowed=hit=>valid(hit)&&inReach(camera,hit.point);
  // The dot and every input use the same ray through the player's eyes.
  // Only test the space within arm's reach for the idle indicator.
  function proximity(dt){
    probeTime-=dt;
    canvas.classList.toggle('eating',!!active);
    const check=!ui.open&&!tour&&(!active||active.paid)&&!press?.moving;
    if(check&&probeTime>0)return;
    const hit=check&&pick(.5,.5,nearClip*camera.bodySize);
    if(check)pointer.space=hit?hit.point.distanceTo(camera.position)/camera.bodySize:Infinity;
    if(check)pointer.normal=hit?.normal;
    const ready=!!check&&!active&&allowed(hit);
    if(ready&&missUntil&&time>missUntil){ui.clearMiss();missUntil=0}
    if(ready!==wasNear){
      wasNear=ready;canvas.classList.toggle('near',ready);
    }
    probeTime=check?.045:0;
  }
  function denied(point){
    route.reports?.miss();
    missUntil=time+.22;
    const eye=camera.position,p=eye.clone(),step=point.clone().sub(eye).setY(0);
    let blocked=false;
    if(step.lengthSq()>.001&&Math.abs(eye.x)<63&&Math.abs(eye.z)<94&&camera.bodySize<58){
      step.setLength(.046*camera.bodySize);
      map.move(p,step.x,step.z);
      blocked=p.sub(eye).dot(step)<step.lengthSq()*.36;
    }
    ui.miss(guidance(camera,point,nav.kneeling,matchMedia('(pointer:coarse)').matches,blocked));
    return false;
  }
  function prepare(b){
    // Every contact, including a re-aimed hold, records the same
    // lighting and lining resolution for the worker and save replay.
    b.stroke.light=sunlight.clone().applyQuaternion(world.orbit.sky).toArray();
    prep.prepare(b,b.seed);
  }
  function start(hit,held=false,trigger=null){
    if(active||ui.open||visit.ratio>=1||!nav.enabled||party?.blocked)return false;
    if(!valid(hit)){
      route.reports?.miss();
      if(visit.ratio<1){missUntil=time+.22;ui.miss('Look down at the cake')}
      return false;
    }
    let {bit,cell,point}=hit;
    const sourceTag=bit?.tag;
    if(!inReach(camera,point))return denied(point);
    if(bit?.empty)return false;
    bit?.rig?.aim?.(point);
    syncFork();
    nav.dismiss();
    sound.reach();
    const normal=hit.normal||camera.position.clone().sub(point).normalize();
    const perks=extras.stroke(hit);
    const body=camera.bodySize,biteScale=servingSize(body,place.unit,party?.count)*perks.width;
    const radius=scoopRadius*biteScale;
    // A stroke that can span a whole prop and the soil is one cut.
    // Small nibbles on the same object still use its individual body.
    if(bit&&(sourceTag.largeCut||radius>.99&&point.y<radius*.86||radius>10)){
      cell=ground.choose(point.x,point.z,extras.filling(hit),point);
      cell.entry=normal;bit=null;
    }
    active={bit,cell,sourceTag,point:point.clone(),normal,age:0,chew:0,sliceTime:timings.slice,
      body,biteScale,perks,plant:camera.position.clone(),
      seed:fractureSeed(point,score.bites),held,firm:held,paid:false,atMouth:false,radius:scoopRadius*biteScale/body,
      twist:0,pullBias:0,rockX:0,rockY:0};
    active.skin=hit.surface;
    active.reaction=response(perks.tool,cell?.key||extras.filling(hit),!!hit.exposed);
    hand.prepare(active);
    // A guest can start reaching immediately. A reservation must be
    // acknowledged before the fork can separate a piece from the world.
    if(party&&!party.reserve(active)){
      active=null;hand.putAway(true);ui.miss('Someone’s taking that piece');return false;
    }
    if(trigger)trigger.bite=active;
    else prepare(active);
    ui.reach();
    return true;
  }
  function take(x,y,held=false){
    if(active){
      // Check both when a second click is made and when it is consumed.
      // Walking into range later must not turn a missed click into a bite.
      const h=pick(x,y);
      if(!allowed(h)){
        if(h&&!h.cell?.limit)denied(h.point);
        return false;
      }
      waiting={x,y,held};
      active.held=false;
      return true;
    }
    return start(pick(x,y),held);
  }
  function extract(b){
    // A neighbor can cut the street while this reach is in flight.
    // Retire the preview when the live ground needs a fresh cut.
    if(b.paving?.epoch!=null&&b.paving.epoch!==ground.revision){
      staged.discard();b.paving=null;
    }else staged.done();
    if(b.cell){
      const {x,z}=b.cell;
      const bite=ground.take(b.cell,b.seed,b.up,b.stroke,b.paving);
      const restore=physics.undermine(x,z,bite.bit.tool);
      const undo=()=>{bite.undo();restore()};
      Object.assign(b,bite,{undo});
    }else {
      const result=b.result||b.fallback();
      b.last=false;
      const cut=physics.detach(b.bit,camera,result);
      if(!cut){cancel();ui.stats();return}
      Object.assign(b,cut);
    }
    let engaged=hand.grab(b);
    // The last ribbons of icing can be thinner than the sampling grid
    // of a giant bite. Retry against the original triangles and keep
    // exactly the same cut, point of contact, limits and wrist angle.
    if(!engaged&&b.cell&&b.bit.tool.params[7].compound&&(b.bit.closed||visit.ratio>.72)){
      b.undo();b.release?.();
      b.stroke.surfaceOnly=true;
      const bite=ground.take(b.cell,b.seed,b.up,b.stroke);
      const restore=physics.undermine(b.cell.x,b.cell.z,bite.bit.tool);
      Object.assign(b,bite,{undo:()=>{bite.undo();restore()}});
      engaged=hand.grab(b);
    }
    if(!engaged){
      cancel(true);
      if(visit.ratio>.79&&!world.orbit.supported)world.orbit.findEdge(options.still,true);
      ui.miss('Try the edge of the cut');return;
    }
    effects.breakOff(b);
    sound.cut(b);
    if(b.recipe)party?.lift?.(b);
  }
  function pay(b){
    if(b.submitted)return;
    const {bit}=b;
    hand.consume();
    b.release?.();
    b.release=null;
    effects.finish(b);
    sound.swallow?.(b);
    const vol=bit.volume,cal=Math.max(1,Math.round(vol*place.unit**3/3));
    const event={key:bit.key,cal,vol,seed:b.seed};
    if(b.cell){
      const {x,y,z,key,entry}=b.cell;
      event.cell={x,y,z,key};
      if(entry)event.cell.entry=entry.toArray();
      event.up=b.up.toArray();
      event.stroke={...b.stroke,links:bit.tool.links,closed:bit.closed};
    }else event.recipe=b.recipe;
    if(party?.guest){
      b.submitted=true;
      party.submit(b,event);
      return;
    }
    credit(b,event,party?.count||1,true);
    party?.publish(b,event);
  }
  // Every browser uses the same sequence, including the number of
  // people at each swallow. Growth is shared; aim and equipment are local.
  function credit(b,event,players,local){
    const {key,vol}=event,{bit,undo}=b;
    b.paid=true;b.event=event;bit.cal=event.cal;
    const first=!book.has(key);
    book.set(key,(book.get(key)||0)+1);
    const oldRatio=visit.ratio,oldSize=visit.size,size=route.size(),oldCal=visit.cal,oldVolume=visit.volume;
    visit.events.push(event);
    visit.cal+=bit.cal;
    visit.volume=b.last?place.goal*1e6:visit.volume+vol;
    visit.ratio=progressFor(place,visit.volume);
    visit.size=options.fixed?size:route.grow(event,players);
    const stamp=event.reachedAt;
    extras.award(b,event);
    if(route.guest&&stamp!==undefined)event.reachedAt=stamp;
    b.gain=(visit.size-size)*place.unit;
    const follow=local&&!b.looked;
    const sight=follow?world.orbit.sight():null;
    nav.grow(visit.size,false,follow?b.point:null,local?b.perks.tempo:1);
    // Only a terrain cut can take away the ground under a player's feet.
    if(visit.ratio>=1)ground.conclude();
    else if(event.cell)world.orbit.afterBite(visit.ratio);
    log.push({key,undo,oldRatio,oldSize,oldCal,oldVolume,event,sight});
    nav.remember();route.save();
    if(!party)baking?.changed(event,bit);
    if(!party&&event.cell)paving?.changed();
    b.finished=visit.ratio===1&&oldRatio!==1;
    // Only a credited final scoop records a live finish. The title
    // handles older saves separately, before joining anyone else's game.
    if(b.finished)route.times?.record(route);
    // Keep a bounded history of complete, independently undoable bites.
    if(log.length>32)log.shift();
    b.first=first;
    route.reports?.earned(b,event,players,oldSize,oldRatio);
    if(b.finished&&ui.open)ui.close();
    ui.stats();
    // All players receive this accepted event once, including remote bites.
    // Restoring old geometry or holding a piece never makes a discovery.
    if(first&&!b.finished)ui.discover(key);
  }
  function cancel(gently=false){
    queueSwitch=slot=0;
    staged.discard();physics.discard();
    waiting=null;press=null;
    if(active&&!active.paid){
      party?.abandon(active);
      active.abandoned=true;
      hand.putAway(gently);
      active.undo?.();active.release?.();
      if(active.releasedGround)world.orbit.sync(visit.ratio);
      const tag=active.bit?.tag;
      if(tag?.live&&!tag.rigs)disposeCuts(tag);
    }
    else hand.putAway();
    active=null;effects.clear();ui.clear();ui.stats();
    if(visit.ratio>=1)hand.handle.visible=false;
  }
  function stop(){
    const inProgress=active&&!active.paid;
    cancel();return !!inProgress;
  }
  function undo(){
    ui.dismissNotice();
    if(stop()){ui.stats();return}
    if(!score.canUndo)return;
    const prev=log.pop();if(!prev)return;
    prev.undo();
    visit.events.pop();visit.cal=prev.oldCal;
    if(!party)baking?.changed(prev.event);
    if(!party&&prev.event.cell)paving?.changed();
    visit.volume=prev.oldVolume;
    visit.ratio=prev.oldRatio;visit.size=prev.oldSize;
    world.orbit.sync(visit.ratio,prev.sight);
    extras.recalc();
    nav.grow(route.size(),true);nav.remember();route.save();
    if(book.get(prev.key)>1)book.set(prev.key,book.get(prev.key)-1);
    else book.delete(prev.key);
    hand.handle.visible=true;
    ui.stats();
  }
  function clean(){
    ui.dismissNotice();
    baking?.clear();
    paving?.clear();
    cancel();log.length=0;ground.reset();prep.clearHistory();physics.reset();
    hand.handle.visible=true;
    world.orbit.sync(0);
    pointer.space=Infinity;pointer.normal=undefined;probeTime=0;
  }
  function reset(){
    if(party)return false;
    return restart();
  }
  const from=arr=>V().fromArray(arr);
  // Resolve the live fragment by its original object-space coordinates.
  // Shared cuts and restored cuts must choose the very same crumb.
  function cutObject(recipe,seed,eye,preview=null,savedVolume){
    const {tag,slot,p,n,u,stroke}=recipe,t=tags[tag];
    if(!t?.parts[slot])return null;
    carve(t,!!preview);
    const point=from(p);
    if(eye===camera&&t.cord)restoreWireContact(t.cord,point,n);
    // A checkpoint resolves each saved hit against the complete mesh
    // before discarding transient triangles. Use that exact fragment
    // while it still belongs to the active assembly.
    const saved=preview?.checkpoint&&preview.source;
    const part=saved&&saved.tag===t&&saved.slot===slot&&
      (t.rigs?saved.rig?.group.includes(saved):saved===t.parts[slot])?saved:fragmentAt(t,slot,point);
    if(!part||part.empty)return null;
    const cut=preview?.source===part?preview.result:prep.local(part,point,from(n),from(u),seed,stroke,savedVolume);
    return physics.detach(part,eye,cut);
  }
  // The host measures the cake again with the real cutter and only
  // credits solid geometry. A guest that predicted its own stroke can
  // use the cut it already made, unless another cut changed that mesh.
  function acceptCut(event,{echo,eye,point,last,players,preview}){
    if(!party||visit.ratio>=1)return false;
    const owned=echo&&echo===active&&echo.submitted&&!echo.paid;
    let b=owned?echo:null;
    if(!b?.undo){
      let cut;
      if(event.cell){
        const cell={...event.cell};
        if(cell.entry)cell.entry=from(cell.entry);
        const stroke=party.guest?{...event.stroke,restoring:event.vol}:event.stroke;
        cut=ground.take(cell,event.seed,from(event.up),stroke);
        const restore=physics.undermine(cell.x,cell.z,cut.bit.tool),undo=cut.undo;
        cut.undo=()=>{undo();restore()};
      }else cut=cutObject(event.recipe,event.seed,{position:from(eye)},preview);
      if(!cut)return false;
      cut.release?.();
      if(!party.guest){
        if(!(cut.bit.volume>0)||!Number.isFinite(cut.bit.volume)){
          cut.undo();return false;
        }
        event.key=cut.bit.key;event.vol=cut.bit.volume;
        event.cal=Math.max(1,Math.round(event.vol*place.unit**3/3));
        last=!!cut.last;
      }
      if(owned)b.undo=cut.undo;
      else b={bit:cut.bit,undo:cut.undo,point:from(point),perks:{tempo:1}};
    }
    b.last=!!last;
    credit(b,event,players,owned);
    return b;
  }
  // Save only local cutting strokes. Replay the exact geometry and
  // shaping parameters, including rips that overlap previous bites.
  async function restore(progress,opening=false,timing){
    if(!visit.events.length)return;
    if(visit.ratio>=1){ground.conclude();ui.stats();return}
    let clock=performance.now(),count=0,display=-1;
    const early=options.earlyCuts;options.earlyCuts=null;
    const brushes=early?.brushes||new Map(),retained=ground.history(visit.events,brushes,visit.size,options.limited);
    const cores=options.limited?Math.min(navigator.hardwareConcurrency||2,3):navigator.hardwareConcurrency;
    const countWorkers=replayThreads(retained.length,cores);
    const saved=options.savedStreet;options.savedStreet=null;
    const cache=opening&&saved?await saved.ready:null;
    const tiles=cache&&matchTiles(cache,retained,ground,brushes);
    const complete=retained.length===visit.events.length;
    const capture=opening&&paving&&complete?prefixEnd(retained,brushes,options.limited):null;
    const order=restoreOrder(retained,ground,prep,()=>baker(true,ground),countWorkers,brushes,early,tiles,capture);
    const earlyProps=options.earlyProps;options.earlyProps=null;
    const props=earlyProps||opening&&prep.enabled&&retained.length>=2?
      previewProps(retained,tags,prep,cores,earlyProps):null;
    for await(const {event,cell,up,stroke,plan,tile} of order){
      const {seed,recipe}=event;
      if(tile){
        ground.restoreTile(cell,tile);
        physics.undermine(cell.x,cell.z,tile.tool);
        if(ground.cells.size===tiles.size)paving?.adopt(cache.header.pages);
      }else if(cell){
        if(event===capture&&ground.cells.size>(tiles?.size||0))paving.savePrefix();
        const cut=ground.take(cell,seed,up,stroke,plan);
        physics.undermine(cell.x,cell.z,cut.bit.tool);
        cut.release();
      }else if(recipe){
        const began=performance.now();
        const preview=props?await props.get(event):null;
        if(!preview?.skip)cutObject(recipe,seed,camera,preview,event.vol)?.release();
        props?.applied(event);
        timing?.object(performance.now()-began,preview?.result?.cached);
      }
      count++;
      if(performance.now()-clock>12){
        const percent=Math.floor(100*count/retained.length);
        // A long save can spend dozens of turns on the same percentage.
        // Let input and paint run every turn, but update the DOM and
        // the loading status only when the displayed value has changed.
        if(percent!==display){
          display=percent;
          await progress('Restoring Earth · '+percent+'%',percent);
        }else if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
        else await rest();
        clock=performance.now();
      }
    }
    ground.eaten=visit.events.reduce((sum,e)=>sum+(e.cell?e.vol:0),0);
    if(opening&&complete&&ground.cells.size!==(tiles?.size||0))paving?.changed();
    physics.settle(.035);
    visit.ratio=progressFor(place,visit.volume);
    world.orbit.sync(visit.ratio);
    ui.stats();
  }
  function eat(dt){
    const b=active;
    if(!b)return;
    // A worker can disappear without posting an error. The scene has
    // not been cut yet. Cancel before replacing it, so a late result
    // cannot commit this bite or block the next one.
    if(b.pending&&!b.aim){
      b.waitingForCut=(b.waitingForCut||0)+dt;
      if(b.waitingForCut>5){
        cancel(true);
        prep.restart();
        route.reports?.issue('Scoop interrupted');
        ui.miss('Scoop interrupted. Try again.');
        return;
      }
    }
    // Reduced motion shortens the arc and removes sway. Keep the same
    // stroke cadence and upgrade effects on every display.
    dt*=b.perks.tempo;
    b.age+=dt;
    if(!b.aim&&b.contact&&b.bit.rig){
      const matrix=b.bit.rig.root.matrixWorld;
      b.point.copy(b.contact).applyMatrix4(matrix);
      b.normal.copy(b.localNormal).transformDirection(matrix);
    }
    if(!b.aim){
      // A falling target or a backwards step can leave the player's
      // reach between the initial press and the moment of contact.
      // Keep a planted shoulder over the cut during a short step. Only
      // compensate for horizontal travel after a successful initial hit.
      if(b.looked&&camera.footing){
        (b.brace??=V()).subVectors(b.plant,camera.position)
          .projectOnPlane(camera.footing.up).clampLength(0,.21*b.body);
      }
      if(!inReach(camera,b.point,b.brace)){
        cancel(true);denied(b.point);return;
      }
      const target=b.point.clone().applyMatrix4(camera.matrixWorldInverse);
      if(target.z>=-.035){cancel(true);return}
      target.applyMatrix4(camera.projectionMatrix);
      if(Math.abs(target.x)>1.065||Math.abs(target.y)>1.065||Math.abs(target.z)>1){
        cancel(true);return;
      }
    }
    if(!b.aim){
      const end=b.touched?(b.pending||b.reserved===false||staged.preparing(b)?b.sliceTime-.006:b.sliceTime):timings.touch;
      b.age=Math.min(b.age,end);return;
    }
    if(b.cell&&!b.last&&!b.releasedGround&&b.body>40&&b.age>b.sliceTime+.17){
      // The fork is clear of the ground. Let the body settle right
      // away while the player looks toward the next bite.
      b.releasedGround=true;
      world.orbit.afterBite(visit.ratio,true);
    }
    // The camera can already turn. Keep eating even if the original
    // bit of scenery has gone all the way behind the player.
    if(b.held&&!b.labelled&&b.age>=.757){
      b.labelled=true;ui.flavor(b.bit,true);
    }
    // A hold gives the player a moment longer to line up the next cut.
    const offer=b.held&&!waiting?timings.held:timings.ready;
    if(b.chew||b.age>=offer){
      if(!b.chew){b.held=false;ui.swallow()}
      // Preserve contact with the mouth for at least one rendered frame.
      const next=b.chew+dt;
      // Don't leave the controls locked if the food is dislodged or
      // the constrained wrist can't reach the mouth. Only a complete
      // transfer can score. Roll back the cut like any other missed grip.
      if(!b.atMouth&&b.chew>=timings.lip){
        b.blocked=(b.blocked||0)+dt;
        if(b.blocked>.24){cancel(true);return}
      }
      b.chew=b.atMouth?next:Math.min(timings.lip,next);
    }
    if(b.paid&&!b.scored&&b.chew>timings.bite+.092){
      b.scored=true;
      ui.score(b.bit,b.first,b);
    }
    if(b.chew>=timings.return){
      // A failed contact must put the food back, including any supports
      // that the stroke cut through. Never leave an unpaid hole behind.
      if(b.submitted&&!b.paid){b.chew=timings.return;return}
      if(!b.paid)cancel(true);
      else active=null;
    }
  }
  // A second click belongs to the player. Recast it through the same dot
  // on whichever surface is now under the fork, after updating detail.
  function guideHeld(dt){
    const orbit=world.orbit;
    if(!nav.enabled||party?.blocked||nav.touring){press=null;return}
    if(press.delay>0){press.delay-=dt;return}
    if(orbit.settling||orbit.jumping)return;
    const hit=pick(.5,.5);
    // Only a deliberate hold can help aim, and only after a miss.
    // Stop instantly on key-up. Mouse clicks always use the original ray.
    const angle=Math.PI/2+orbit.pitch;
    if(allowed(hit)&&(!press.guiding||angle<.09)){
      if(start(hit,true)){press.bite=null;press.guiding=false}
      else press=null;
      return;
    }
    if(!press.guiding){ui.miss('Finding the next piece…');press.guiding=true}
    if(angle>.0001){
      orbit.look(0,Math.min(angle,dt*1.18));
    }else{
      if(!orbit.findEdge(options.still,true)){press=null;ui.miss('Try a different angle')}
      else press.delay=.35;
    }
  }
  function flush(dt=1/60){
    if(active||ui.open)return;
    if(visit.ratio>=1){press=waiting=null;return}
    if(waiting){
      const next=waiting;waiting=null;
      take(next.x,next.y,next.held);
    }else if(press?.fired&&(press.id==='repeat'||press.guideTouch)){
      // Away from the final globe a miss still ends the hold.
      if(document.hidden)press=null;
      else if(camera.bodySize>=900000)guideHeld(dt);
      else if(!take(.5,.5,true))press=null;
      else press.bite=null;
    }
  }
  function passInput(){
    const state={waiting,press,pointer:{...pointer},foot};
    waiting=press=null;return state;
  }
  function accept(state){
    waiting=state.waiting;press=state.press;foot=state.foot;
    Object.assign(pointer,state.pointer);
    position.copy(camera.position);probeTime=0;wasNear=null;
  }
  function tick(dt,worldTime,clockDt=dt){
    staged.clear();time=worldTime;
    syncFork();
    camera.updateMatrixWorld(true);
    const displacement=position.distanceTo(camera.position);
    const remote=party?.activity;
    route.tick(clockDt,!!active||remote||displacement>.0001*camera.bodySize,
      !remote&&(ui.open||nav.touring||document.hidden),camera.position);
    position.copy(camera.position);
    foot=foot*.79+Math.min(.19,displacement*4/camera.bodySize);
    if(nav.touring!==tour){
      tour=nav.touring;
      if(tour)cancel();
      hand.handle.visible=!tour;
      ui.touring(tour);
    }
    if(press&&!press.fired&&!press.moving){
      press.ms+=dt*1000;
      if(press.ms>=(press.touch?174:126)){
        if(press.touch&&camera.bodySize>=900000&&!active){
          press.guideTouch=press.fired=true;
        }else if(press.bite){
          press.fired=true;
          active.held=active.firm=true;
          if(press.stroke)move(press.id,...press.stroke,true);
          hand.prepare(active);
          prepare(active);
        }else{
          press.fired=take(press.x,press.y,true);
          if(!press.fired)press.moving=true;
          else if(press.stroke)move(press.id,...press.stroke,true);
        }
      }
    }
    if(!ui.open){
      physics.update(dt);
      eat(dt);
      // Follow the planted stride at continental scale. The old
      // displacement signal alone gets very small as your legs grow.
      const rhythm=Math.sin(time*8.2)*foot;
      const follow=fade(105,1360,camera.bodySize)*fade(.08,.45,-world.orbit.pitch);
      hand.move(dt,time,active,pointer,rhythm*(1-follow)+world.shoes.swing*follow*.55);
      if(active&&!active.aim&&active.age>=timings.touch){
        const b=active;
        if(!b.touched){
          if(b.depth<-.0015){cancel(true);denied(b.point);return}
          b.touched=true;sound.touch(b.perks.tool,b.perks.tempo);
          // A drag during the approach changes the angle of the cut.
          // Once engaged, the cut is fixed in the object's coordinate frame.
          if(b.steered){
            staged.discard();physics.discard();hand.prepare(b);
            prepare(b);
          }
        }
        if(b.reaction.punctured&&!b.pierced){
          b.pierced=true;effects.pierce(b);sound.pierce(b);
        }
        if(b.age>=b.sliceTime&&!b.pending&&b.reserved!==false){
          // Reject glancing contact. A rising stroke must still have
          // pierced the surface, regardless of the size of the cut.
          if(b.depth<Math.min(.00388,b.radius*.23)){cancel(true);denied(b.point);return}
          extract(b);
        }
      }
      if(active?.reaction.broken&&!active.torn){
        active.torn=true;sound.tear(active);
      }
      if(active?.firstContact&&!active.tasted){
        active.tasted=true;sound.chew(active);
      }
      // The mouth can only take food that the wrist has actually brought
      // to the lips. A long frame can't skip straight to an empty fork.
      if(active?.firstContact&&!active.atMouth&&active.chew>=timings.lip&&hand.hasFood
          &&hand.handle.position.distanceToSquared(active.meal.target)<.000016){
        active.atMouth=true;sound.withdraw(active);
      }
      if(active?.atMouth&&!active.paid&&active.taken&&active.chew>=timings.bite&&active.slip>.028){
        pay(active);
      }
      effects.update(dt,active);
      if(visit.ratio>=1)hand.handle.visible=false;
      staged.step(active);physics.prepare(active);
    }
    ui.growing();ui.stance();proximity(dt);
  }
  function down(id,x,y,touch=false){
    if(ui.open||press||visit.ratio>=1)return;
    sound.wake();pointer.x=x;pointer.y=y;
    press={id,x,y,px:x,py:y,ms:0,touch,fired:false,moving:false};
    if(id==='repeat'&&camera.bodySize>=900000&&!active&&
       (world.orbit.settling||!allowed(pick(x,y)))){
      press.fired=true;press.delay=.2;return;
    }
    // With a mouse the sight is already fixed. Begin the reach on
    // button-down, then choose tap or firm pressure before submitting
    // the cut. Touch needs to distinguish a tap from looking or walking.
    if(!touch&&!active&&!start(pick(x,y),false,press))press.moving=true;
  }
  function move(id,x,y,mouse=false){
    if(!press||press.id!==id)return false;
    const p=press;
    if(p.guideTouch&&Math.hypot((x-p.x)*innerWidth,(y-p.y)*innerHeight)>14){
      p.guideTouch=false;
      if(!active||active.aim)return false;
    }
    // Once the cake is on the tines, a drag turns the view on mouse
    // and touch alike. A fresh touch-pan must not queue an extra bite.
    if(active?.aim){
      if(!p.fired&&!p.bite&&Math.hypot((x-p.x)*innerWidth,(y-p.y)*innerHeight)>(p.touch?10:5))p.moving=true;
      return false;
    }
    if(p.fired){
      if(active?.held&&!active.touched&&!waiting&&Math.hypot(x-p.x,y-p.y)>.008){
        active.steered=true;
        active.twist=clamp((x-p.x)*innerWidth/86,-1,1);
        active.pullBias=clamp((p.y-y)*innerHeight/86,-1,1);
      }
      // After piercing, side pressure changes the fulcrum. It cannot
      // move the cut onto the next object or undo a seated tine.
      if(active?.held&&active.touched&&!active.aim&&!waiting){
        active.rockX=clamp(active.rockX+(x-p.px)*innerWidth/62,-1,1);
        active.rockY=clamp(active.rockY+(p.py-y)*innerHeight/62,-1,1);
      }
      p.px=x;p.py=y;return true;
    }
    if(mouse){p.stroke=[x,y];return true}
    if(!p.moving&&Math.hypot((x-p.x)*innerWidth,(y-p.y)*innerHeight)>(p.touch?10:5))p.moving=true;
    return !p.moving;
  }
  function up(id,cancelled=false){
    if(!press||press.id!==id)return;
    const p=press;press=null;
    if(p.fired){
      if(cancelled){cancel();return}
      if(active)active.held=false;
      if(waiting)waiting.held=false;
      if(active&&!active.paid)ui.swallow();
    }else if(p.bite){
      if(cancelled||p.moving)cancel(true);
      else if(active===p.bite)prepare(active);
    }else if(!p.moving&&!cancelled)take(p.x,p.y);
  }
  function pause(){
    if(!ui.open&&visit.ratio<1&&!party?.blocked)ui.menu();
  }
  function hotkey(e){
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    if(e.code==='Escape'){
      if(e.defaultPrevented)return;
      e.preventDefault();
      if(!e.repeat){if(ui.open)ui.escape();else pause()}
      return;
    }
    if(e.target.tagName==='INPUT'||e.repeat)return;
    if(e.code==='KeyM'){ui.mute();return}
    if(e.code==='KeyB'){ui.journal();return}
    if(e.code==='KeyU'){ui.upgrades();return}
    if(e.code==='KeyF'){ui.forks();return}
    if(e.code==='KeyG'){ui.places();return}
    if(e.code==='KeyP'){ui.characters();return}
    if(ui.open)return;
    if(e.code==='KeyQ'){
      queueSwitch+=e.shiftKey?-1:1;syncFork();return;
    }
    const shortcut=toolSlot(e);
    if(shortcut){
      queueSwitch=0;slot=shortcut;syncFork();return;
    }
    if(e.code==='KeyE'){
      e.preventDefault();if(nav.touring)nav.tour(false);
      down('repeat',.5,.5);
    }
    if(e.code==='KeyZ')undo();
  }
  nav.listen(window,'keydown',hotkey);
  nav.listen(window,'keyup',e=>{if(e.code==='KeyE')up('repeat')});
  nav.listen(window,'blur',()=>{if(press)up(press.id,true)});
  nav.listen(document,'visibilitychange',()=>{if(document.hidden&&press)up(press.id,true)});
  // Dragging steers the utensil until the cut. A step or a jump can
  // move the player throughout, including while waiting for the cutter.
  function travel(){
    if(!active)return;
    if(active.aim)active.aim.latched=true;
    active.looked=true;
  }
  function allowLook(){
    if(!active)return true;
    if(!active.aim)return false;
    travel();
    return true;
  }
  nav.bind({down,up,move,pause,blocked:()=>ui.open||visit.ratio===1,
    braced:()=>!!active&&!active.aim,travel,allowLook});
  // Behind a live title, leave out the samples that borrow real scenery.
  // The upload queue already prepares those a few at a time.
  const warm=()=>atOnce(warmParts());
  function* warmParts(live=false){
    sound.wake(true);yield;
    const car=tags.find(t=>t.type==='hatch'&&!t.rigs);
    if(car){carve(car,prep.enabled);yield;prep.prime(car);yield}
    physics.prime();yield;
    // Prime real render pipelines (including the secondary lens and its
    // shadow pass) during loading. These draws are outside both frusta.
    const temporary=[],mats=new Set();
    function prime(parent,mesh){
      const m=new T.Mesh(mesh.geometry,mesh.material);
      m.frustumCulled=false;m.position.set(0,-999,35);
      m.castShadow=mesh.castShadow;m.receiveShadow=mesh.receiveShadow;
      m.layers.enable(1);parent.add(m);temporary.push(m);
    }
    for(const p of car?.parts||[])for(const m of p.root.children){
      if(mats.has(m.material))continue;
      mats.add(m.material);prime(hand.scene,m);
      if(m.material.filling)prime(scene,m);
    }
    const firstCar=temporary.length;
    const sample=new T.BoxGeometry(.01,.01,.01);
    sample.setAttribute('color',new T.BufferAttribute(new Float32Array(sample.attributes.position.count*3).fill(1),3));
    // A roof bite exposes painted trim to both cameras. Warm those
    // material variants with the small sample, without carving a house.
    // Keep one tiny reference for each warmed program. Disposing this
    // geometry with the first mouthful drops the last user of a hand
    // shader, so Three would rebuild the graph on every grab.
    const carried=sample.clone();
    const building=tags.find(t=>t.kind==='house');
    const finishes=new Set();
    for(const {mesh} of building?.regions||[]){
      const m=mesh.material;
      if(!['House / paint','House / roof'].includes(m.name)||finishes.has(m.name))continue;
      finishes.add(m.name);
      const chip={geometry:sample,material:m,castShadow:mesh.castShadow,receiveShadow:mesh.receiveShadow};
      prime(scene,chip);prime(hand.scene,chip);
    }
    // A large scoop crossing a prop and the ground carries a painted
    // outer skin. Its six vertex buffers use different GPU pipelines
    // from a plain piece. Prepare those too, before the first big cut.
    const coated=sample.clone();
    coated.setAttribute('glaze',new T.BufferAttribute(new Float32Array(sample.attributes.position.count*4),4));
    for(const material of [pastry('velvet'),pastry('roll'),pastry('birthday'),pastry('velvet',false,false,1)]){
      const chip={material,geometry:sample,castShadow:true,receiveShadow:true};
      prime(scene,chip);
      for(const geometry of [carried,coated]){
        const piece={...chip,geometry};
        bindCrumb(piece);prime(scene,piece);prime(hand.scene,piece);
      }
    }
    const base=ground.layers.find(f=>f.backing);
    const tops=new Set(Object.values(ground.textures));
    if(base)tops.add(base.mat);
    // The cut may uncover the subgrade and the grass along its rim.
    for(const material of [base?.mat,ground.grassTips])if(material){
      prime(scene,{material,geometry:sample,castShadow:false,receiveShadow:true});
    }
    // Mirrored curbs use a two-sided version of the sidewalk material.
    // A single flavor key only warms the straight slab on the hand.
    for(const {o,mat} of ground.layers)if(o.name==='Lemon paving')tops.add(mat);
    for(const material of tops)prime(hand.scene,{material,geometry:sample,castShadow:true,receiveShadow:true});
    hand.handle.traverse(m=>{if(m.isMesh)prime(scene,m)});
    prime(scene,world.shoes.feet[0].shadow);
    // A saved view can point straight at the last bite. Include one
    // real mesh per street finish in the hidden draw, so the first look
    // up does not synchronously compile a neighbourhood of new shaders.
    // Reuse the original instance attributes, wind and shadow bindings.
    const finishesInView=new Map();
    if(!live&&renderer.backend.isWebGPUBackend&&!options.lite&&camera.position.lengthSq()<180**2){
      const finish=o=>{
        if(!o.isMesh||!o.frustumCulled||!o.material?.visible||!o.geometry.drawRange.count||
           o.geometry.index?.count===0||o.count===0)return;
        const prev=finishesInView.get(o.material);
        if(!prev||prev.geometry.attributes.position.count>o.geometry.attributes.position.count){
          finishesInView.set(o.material,o);
        }
      };
      world.street.traverseVisible(finish);
      ground.root?.traverseVisible(finish);
      for(const o of finishesInView.values())o.frustumCulled=false;
    }
    const visible=hand.reaching.visible;
    hand.reaching.visible=true;
    hand.castLight.shadow.needsUpdate=true;
    // The sun uses a cached shadow map. A restored save or reflection
    // pass can leave it clean before the sponge samples are mounted.
    lights.sun.shadow.needsUpdate=true;
    temporary.samples=[...temporary,...effects.warm()];
    const finished=()=>{
      for(const o of finishesInView.values())o.frustumCulled=true;
      hand.reaching.visible=visible;
      effects.clear();for(const o of temporary)o.removeFromParent();
      preparePastry();
    };
    finished.samples=temporary.samples;
    if(live&&options.limited){
      // A tap can skip the film immediately. Keep the actual car finishes,
      // crumbs and its plain/lifted red velvet in that first frame's budget.
      // Roof trim, other flavors and multi-surface cuts can follow.
      finished.later=new Set(temporary.slice(firstCar).filter(o=>
        o.material.recipe!=='velvet'||o.material.streetTier||o.geometry.hasAttribute('glaze')));
    }
    return finished;
  }
  return {pick,allowed,armReach,score,tick,hand,sound,prep,settle:physics.settle,start,take,down,up,move,passInput,accept,flush,warm,warmParts,undo,reset,clean,stop,ui,restore,wear,
    share(session){party=session;ui.stats()},acceptCut,
    get clearance(){return pointer.space??Infinity},
    get active(){return active},get time(){return time}};
}
