import {releaseCut} from './cut-lifetime.js';
import {flavor} from './portions.js';
import {stanceAt,reachDown} from './reach.js';
import * as T from 'three/webgpu';
import {uniform,renderGroup} from 'three/tsl';
import {arm,poseFor} from './arm.js';
import {findPurchase,sponge,matches} from './sponge.js';
import {V,clamp,fade,mix,PI,rng} from './lib.js';
import {timings,carriage,bearingLoad,wristInput,glide,curved,spin as Q} from './gesture.js';
import {utensil,bend,metalSurface} from './flatware.js';
import {bindCrumb} from './recipes.js';
import {gripSeat} from './grip-seat.js';
import {bearingSurface,cradle} from './cradle.js';
import {insertion,printField,predictPrint,pullBack} from './pressure.js';
import {impression} from './impression.js';
import {whiskTurn} from './whisk.js';
import {mouthful} from './mouth.js';

export {timings};
const facing=(x,y,z,roll=0)=>poseFor(V(x,y,z).normalize(),V(0,1,.414),roll);

// The shaft always seats in the same hand. Angles are about that
// grip, distances in metres. Sweep runs tangent to the hit face.
export const actions={
  dessert:{},
  mint:{form:'knife',rest:-.035,pitch:-.154,turn:.05,roll:-.221,sweep:.038,lift:.134},
  cherry:{form:'spoon',rest:-.063,pitch:-.187,turn:.172,roll:.077,sweep:-.007,lift:.149},
  honey:{rest:-.028,pitch:-.224,turn:-.11,roll:.169,sweep:.016,lift:.069},
  plum:{form:'carve',rest:.025,pitch:.093,turn:-.285,roll:.17,lift:-.056,untwist:-.18,normal:.61},
  tongs:{form:'grip',rest:.092,pitch:-.091,turn:.062,roll:.232,lift:.024,normal:.53},
  scoop:{form:'slab',rest:-.055,pitch:-.254,turn:.186,roll:.215,sweep:-.027,lift:.167,slide:.029},
  tide:{form:'ladle',rest:-.081,pitch:-.34,turn:-.21,roll:.159,sweep:.023,lift:.193,slide:.018},
  ember:{form:'spade',rest:-.077,pitch:-.158,turn:.118,roll:.104,lift:.225,slide:.052},
  melon:{form:'melon',rest:-.18,pitch:-.19,turn:-.29,roll:.14,sweep:.012,lift:.183,untwist:.24},
  pizza:{form:'pizza',rest:.054,pitch:.08,turn:.03,roll:-.09,lift:.052,slide:.106},
  icecream:{form:'icecream',rest:-.134,pitch:-.307,turn:.204,roll:.171,sweep:.018,lift:.241,slide:.041},
  whisk:{form:'whisk',rest:.038,pitch:.08,turn:-.118,roll:.12,sweep:.014,lift:.115,normal:.75},
  star:{form:'star',rest:-.091,pitch:-.239,turn:.121,roll:.285,lift:.208,untwist:-.13},
  golden:{form:'golden',rest:-.068,pitch:.077,turn:-.32,roll:.19,lift:-.036,untwist:-.24,normal:.55}
};
// Shots share the linear color pipeline, but the object in your hand gets
// its own close lens and soft fill. This keeps the tines clear of nearby walls.
export function forkStage(renderer,options,street,main,sun){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(63,1,.005,4);
  const fork=utensil(),lift=new T.Group(),handle=new T.Group();handle.add(fork,lift);
  scene.add(handle);
  let metal,support;

  // Keep the reference grip fixed as the head changes. Each physical
  // track follows the casting used for this particular stroke.
  const seat=V(0,-21.6,bend(-9.5,-21.6));
  fork.scale.set(.000394,.00057,.000443);
  fork.position.copy(seat).multiply(fork.scale).negate();
  const tracks=fork.rails.map(line=>line.map(v=>v.clone().sub(seat).multiply(fork.scale)));
  const railPoints=tracks.flat();
  const moving=tracks.map(line=>line.map(p=>p.clone())),movingPoints=moving.flat();
  const field=printField(),surface=impression(main,field,street);
  const reactionAxis=V(),turnBack=new T.Quaternion();
  function castPose(press,release,b=null,radians=0){
    fork.animate(press,release,radians);
    const j=b?.reaction;
    // Pressure is the latest solved load. Once pierced the points unload
    // before the metal takes its final purchase in the soft interior.
    const force=j?j.force*(1-fade(.49,.978,press)):0;
    // Force is from the last solved pose. idle() has already reset the
    // handle to the next rest pose by the time we flex this frame.
    if(force)reactionAxis.copy(field.normal).applyQuaternion(turnBack);
    const flexed=fork.deflect(force,reactionAxis,field.strength);
    if(j)j.tipFlex=flexed||0;
    if(fork.item?.id!=='tongs'&&fork.item?.id!=='whisk'&&flexed===false)return;
    for(let k=0;k<4;k++)for(let i=0;i<13;i++){
      fork.railPoint(moving[k][i],k,i).sub(seat).multiply(fork.scale);
    }
  }
  let action=actions.dessert,swap=0,waitingTool=null;
  const prongs=tracks.map(p=>[p[0],p[8],p.at(-1)]);
  const tip=prongs[1][2].clone().lerp(prongs[2][2],.5);
  const spatulaAxis=V();
  const steelAt=new WeakMap();
  function fit(item){
    waitingTool=null;
    if(!fork.fit(item))return false;
    action=actions[item.id];
    // Hold the new working lip at the same physical contact, then
    // move the grip back along the real shaft. The hand never scales.
    seat.y=-21.6+fork.extension/fork.scale.y;
    fork.position.copy(seat).multiply(fork.scale).negate();
    rig.grip(fork.extension);
    // A long shank needs a wider arc around the right shoulder on
    // the way to the lips. Keep the same opening under the eyes.
    const size=fork.extension/.182,side=.701+.405*size;
    aimMouth.copy(poseFor(V(-Math.sin(side),.172+.163*size,Math.cos(side)).normalize(),
      V(0,1,.52),-.193+.175*size));
    for(const [i,path] of tracks.entries()){
      for(const [j,v] of path.entries()){
        v.copy(fork.rails[i][j]).sub(seat).multiply(fork.scale);
        moving[i][j].copy(v);
      }
    }
    castPose(0,0);
    tip.copy(prongs[1][2]).lerp(prongs[2][2],.5);
    if(action.form==='slab')spatulaAxis.subVectors(tip,rig.joints.pivot).normalize();
    const geometry=fork.children[0].geometry;
    if(!steelAt.has(geometry))steelAt.set(geometry,metalSurface(geometry));
    metal=steelAt.get(geometry);
    support=bearingSurface(fork,metal);
    return true;
  }
  function equip(item){
    if(!fork.item||options.still)return fit(item);
    // Replace the working end below the sight line. Rapid key presses
    // update the destination without restarting the downward swing.
    if(!waitingTool)swap=swap>0?-.106*(1-swap/.162):-.106;
    waitingTool=item;
    return true;
  }
  // Put a real tine through the dot. The gap between the two inner
  // tines can otherwise fall on either side of a thin stem or torn rim.
  const seatLine=V();
  const embed=V();
  const beforeDrive=V(),driven=V();
  const rig=arm(handle,main);
  handle.name='Fork and wrist';lift.name='Food on tines';
  const reaching=new T.Group();
  reaching.name='Physical contact';reaching.visible=lift.visible=false;
  street.add(reaching);

  // The projections agree at handoff. The very close lens allows the
  // fork tip to pass under the eyes without clipping the fingers.
  const light=new T.DirectionalLight(0xffefd9,2.83);
  light.position.set(-.89,1.09,.48);light.target.position.set(.04,0,-.27);
  const rim=new T.DirectionalLight(0xd5ebff,2.43);
  rim.position.set(.72,.553,-1.16);rim.target.position.set(.1,-.15,-.28);
  const sky=new T.HemisphereLight(0xe7f2ff,0xd4a086,.84);
  scene.add(light,rim,sky,light.target,rim.target);
  if(!options.lite){
    light.castShadow=true;
    Object.assign(light.shadow.camera,{left:-.42,right:.61,top:.44,bottom:-.57,near:.32,far:3.2});
    light.shadow.mapSize.set(1024,1024);
    light.shadow.bias=-.00022;light.shadow.normalBias=.00027;light.shadow.radius=1.3;
    light.shadow.camera.updateProjectionMatrix();
  }
  // One lit hand throughout the stroke. Its geometry also casts a real
  // shadow into the neighborhood. Only the shadow copies live in the
  // world pass, so the skin and steel never switch materials or lights.
  const contactBlend=uniform(0),pressure=uniform(0),intoFork=uniform(new T.Matrix4()),casts=[];
  // Carry the food through *both* passes for the first part of the pull.
  // It initially belongs to the street lighting. Same coordinates, same
  // geometry buffers and depth, including each vertex of the soft rim.
  const inStreet=new T.Group(),paired=uniform(0),aoPull=uniform(0);
  inStreet.name='Cake at the point of contact';
  inStreet.matrixAutoUpdate=false;inStreet.visible=false;reaching.add(inStreet);
  function nearSurface(on){
    paired.value=+on;
    inStreet.visible=on;
    if(on){
      payload.root.updateWorldMatrix(true,false);
      inStreet.matrix.copy(payload.root.matrixWorld);inStreet.matrixWorldNeedsUpdate=true;
      inStreet.updateWorldMatrix(true,true);
    }
  }
  // The street's sun covers an entire block. A separate, moving
  // one-metre shadow frustum resolves even the fine steel tips and
  // avoids regenerating the whole street depth map when the hand moves.
  const castLight=new T.DirectionalLight(),castGain=uniform(0).setGroup(renderGroup);
  const lightAxis=sun.position.clone().sub(sun.target.position).normalize();
  const cast=castLight.shadow;
  const resolution=options.lite?640:1152;
  cast.mapSize.set(resolution,resolution);
  castLight.castShadow=true;cast.autoUpdate=false;cast.needsUpdate=true;
  Object.assign(cast.camera,{left:-.53,right:.53,top:.53,bottom:-.53,near:.12,far:3.85});
  cast.camera.updateProjectionMatrix();cast.camera.layers.set(3);
  cast.bias=-.000032;cast.normalBias=.00037;cast.radius=1.35;
  const unit=uniform(1),eyeShift=uniform(V());
  const shadowPiece=new T.Group();
  shadowPiece.matrixAutoUpdate=false;reaching.add(shadowPiece);
  const hidden=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,transparent:true,opacity:0});
  handle.traverse(part=>{
    if(!part.isMesh||!part.castShadow)return;
    const proxy=new T.Mesh(part.geometry,hidden);
    proxy.layers.set(3);proxy.castShadow=true;proxy.frustumCulled=false;proxy.matrixAutoUpdate=false;
    reaching.add(proxy);casts.push({part,proxy});
  });
  function environment(value,shade=value){
    const weight=clamp(+value,0,1),on=weight>.001||shade>.001;
    contactBlend.value=weight;
    castGain.value=clamp(shade,0,1)*.897;
    reaching.visible=on;
    if(!on)return;
    const s=main.bodySize||1;
    if(main.footing)lightAxis.subVectors(sun.position,sun.target.position).normalize();
    reaching.position.copy(main.position);reaching.quaternion.copy(main.quaternion);reaching.scale.setScalar(s);
    handle.updateWorldMatrix(true,true);
    intoFork.value.copy(handle.matrixWorld).invert();
    castLight.target.position.copy(handle.position).multiplyScalar(.69*s).applyMatrix4(main.matrixWorld);
    castLight.position.copy(castLight.target.position).addScaledVector(lightAxis,1.09*s);
    if(cast.camera.right!==.53*s){
      Object.assign(cast.camera,{left:-.53*s,right:.53*s,top:.53*s,bottom:-.53*s,near:.12*s,far:3.85*s});
      cast.normalBias=.00037*s;cast.camera.updateProjectionMatrix();
    }
    castLight.updateMatrixWorld();castLight.target.updateMatrixWorld();
    cast.needsUpdate=true;
    if(payload){
      shadowPiece.matrix.copy(payload.root.matrixWorld);shadowPiece.matrixWorldNeedsUpdate=true;
    }
    for(const {part,proxy} of casts){
      proxy.visible=part.visible&&part.parent.visible;
      proxy.geometry=part.geometry;
      proxy.matrix.copy(part.matrixWorld);proxy.matrixWorldNeedsUpdate=true;
    }
    reaching.updateWorldMatrix(true,true);
  }
  function off(){environment(false)}
  let aspect=1,lens=62,t=0,payload=null,flex=null;
  let retract=null;
  const guide=wristInput(),wristTurn=V();
  const rest=V(),restQ=new T.Quaternion();
  const pressPoint=V(),pressQ=new T.Quaternion(),viewNormal=V(),fromEye=V();
  const lip=V(.002,-.085,-.042);
  const offer=V(),offerQ=new T.Quaternion();
  const angle=new T.Quaternion(),base=V();
  const blade=V(),bearing=V();
  const aimMouth=new T.Quaternion();
  const carry=carriage(main,options.still),load=bearingLoad(),carriedLag=V();
  function resize(){
    aspect=camera.aspect=innerWidth/innerHeight;
    lens=62+22*clamp(1-aspect,0,1);
    camera.fov=lens;camera.updateProjectionMatrix();
  }
  resize();
  function setLens(physical,base=lens){
    const f=mix(base,main.fov,physical);
    if(Math.abs(camera.fov-f)>.0001){camera.fov=f;camera.updateProjectionMatrix()}
  }
  // Pull the resting fork toward the body as the player approaches a
  // wall. Keep its length and the contact point in the same physical frame.
  let clearance=.286,drawBack=0;
  const wall=V(),localNormal=V(),invQ=new T.Quaternion();
  // Support point of this casting along the face normal. A curved ladle
  // can meet the wall at its belly. Tongs can meet it on either open jaw.
  function overhang(q,n,points=movingPoints,origin=null){
    localNormal.copy(n).applyQuaternion(invQ.copy(q).invert());
    let front=-Infinity;
    for(const p of points)front=Math.max(front,-localNormal.dot(p));
    return origin?front+localNormal.dot(origin):front;
  }
  function idle(x,y,walk,dt,room,normal){
    if(waitingTool){
      swap+=dt;
      if(swap>=0){fit(waitingTool);swap=Math.max(0,.162-swap)}
    }else swap=Math.max(0,swap-dt);
    const available=clamp(room-.022,.135,.286);
    clearance=mix(clearance,available,1-Math.exp(-dt*(clearance>available?26:13)));
    const near=1-fade(.138,.286,clearance);
    const f=options.still?0:1;
    const h=2*.282*Math.tan(lens*PI/360),wide=fade(.54,1.6,aspect);
    const sway=carry(dt);
    carriedLag.copy(sway);
    const breath=.54*Math.sin(t*1.6)+.46*Math.sin(t*2.09+1.8);
    // Rest with the handle in line with the forearm. The tines point
    // ahead and slightly inward with the concave face tilted up.
    rest.set(Math.min(.124,aspect*h*(.182+.004*wide))+f*(.007*(x-.5)+.0017*breath+walk*.006),
      -h*(.239-.063*wide)-f*(.008*(y-.5)+.0018*Math.cos(t*1.78)+Math.abs(walk)*.006),
      -clearance+f*(.0049*walk+.0012*breath)).add(sway);
    rest.x*=clearance/.286;rest.y*=Math.sqrt(clearance/.286);
    restQ.copy(facing(-.631-.19*near,.281+.152*(1-wide)+.012*f*breath,-.694+.21*near,-.296+(action.rest||0)+.019*f*Math.sin(t*1.58)));
    restQ.premultiply(Q(sway.y*3.4,-sway.x*3.14,-sway.x*2.4-.039*f*walk));
    const length=fork.extension||0;
    if(length){
      const wideHand=fade(.66,1.12,aspect);
      // Rotate heavier tools about the thumb, keeping the grip in
      // frame while the lip hangs below the next point of contact.
      const weight=fade(.061,.189,length);
      rest.addScaledVector(bearing.set(0,1,0).applyQuaternion(restQ),-.104);
      restQ.premultiply(Q(-.229*weight,-.122*weight,.04*weight));
      rest.addScaledVector(bearing.set(0,1,0).applyQuaternion(restQ),.104+length*(.8+.225*wideHand));
      rest.y-=length*.062;
      rest.x+=length*.029;
      // Keep the leading edge on the right until the arm reaches out.
      // Turn a long shank across the chest in very confined spaces.
      const tuck=weight*(1-fade(.136,.32,clearance));
      restQ.premultiply(Q(0,.385*tuck,0));
      rest.x=Math.max(rest.x,Math.min(.058,aspect*h*.129)*clearance/.286);
    }
    // Distance to the center ray alone misses oblique walls and long
    // shanks. Draw back just enough to clear the face before a stroke.
    let relief=0;
    if(Number.isFinite(room)){
      if(normal)wall.copy(normal).transformDirection(main.matrixWorldInverse);
      if(!normal||wall.z<.2)wall.set(0,0,1);
      const front=overhang(restQ,wall)-rest.dot(wall)-room*wall.z;
      relief=clamp((front+.012)/wall.z,0,-rest.z-.084);
    }
    drawBack=mix(drawBack,relief,1-Math.exp(-dt*(drawBack<relief?43:17)));
    rest.z+=Math.min(drawBack,-rest.z-.084);
    if(swap){
      // Meet below the frame at one wrist pose. The origin at the
      // working edge changes with handle length, even on a still hand.
      const a=swap<0?glide(-.106,0,swap):glide(0,.162,swap);
      const wrist=rig.joints.pivot;
      rest.add(bearing.copy(wrist).applyQuaternion(restQ));
      rest.lerp(bearing.set(.283+.055*near,-.247,-.053+.111*near),a);
      const extraFov=(lens-62)*PI/360;
      restQ.slerp(facing(-.455-.39*near,-.165+.14*near-extraFov,-.872+.385*near,-.31),a);
      rest.sub(bearing.copy(wrist).applyQuaternion(restQ));
    }
    handle.position.copy(rest);handle.quaternion.copy(restQ);
  }
  // Seat one actual centre tine at the point the player chose. During
  // insertion interpolate along the bent metal in the utensil frame.
  // The rim of the foremost tine reaches the surface before the others.
  function contact(b,press,planning=false){
    b.reachDown=reachDown(main,b.point);
    rig.locate(b.reachDown,b.brace||null,1);
    fromEye.copy(b.point).applyMatrix4(main.matrixWorldInverse).divideScalar(b.body||1);
    viewNormal.copy(b.normal).transformDirection(main.matrixWorldInverse);
    const aim=fromEye.clone().normalize(),enter=Math.sin(press*PI);
    const turn=planning?b.twist*.316:wristTurn.x,tipUp=planning?b.pullBias*.164:wristTurn.y;
    blade.copy(aim).multiplyScalar(.46).addScaledVector(viewNormal,-.439);
    blade.x-=.616+.036*press+turn*.327;
    blade.y+=.277-.132*(b.cell?1:0)-.077*(1-press)+b.tilt+tipUp+(action.pitch||0)*(1-press);
    blade.normalize();
    if(action.normal){
      const a=action.normal*(.73+.27*press);
      blade.multiplyScalar(1-a).addScaledVector(viewNormal,-a).normalize();
    }
    const approach=blade.dot(viewNormal);
    if(approach>-.66)blade.addScaledVector(viewNormal,(-.69-approach)*fade(-.66,-.294,approach)).normalize();
    pressQ.copy(poseFor(blade,V(0,1,.54),-.401-.089*press+.029*enter+b.rollBias+turn+(action.roll||0)+(action.turn||0)*(1-press)));
    // Lead with the point, brace the grip against the icing, then turn
    // through it. Pivot about the metal rather than moving a hand model
    // up and down independently of the fork.
    const j=b.reaction;
    if(!planning&&press<1&&j){
      const ready=1-press,drive=options.still?.55:1;
      const rock=drive*(ready+.16*enter);
      pressQ.multiply(Q(-j.entry*rock,j.cant*rock+j.force*enter*.041,
        j.bank*ready*drive-.062*enter*drive,'XYZ'));
      blade.set(0,1,0).applyQuaternion(pressQ);
    }
    function place(){
      const i=b.seed&1?1:2;
      const live=!planning;
      const path=(live?moving:tracks)[i],row=live?[path[0],path[8],path[12]]:prongs[i];
      let depth=overhang(pressQ,viewNormal,live?movingPoints:railPoints,row[2]);
      const travel=bearing.subVectors(row[1],row[2]).applyQuaternion(pressQ).dot(viewNormal)+depth;
      const along=bearing.subVectors(row[0],row[1]).applyQuaternion(pressQ).dot(viewNormal);
      const seat=clamp((b.radius*.346-travel)/Math.max(.0001,along),.085,.83);
      const index=mix(path.length-1,8*(1-seat),press);
      const segment=Math.min(path.length-2,Math.floor(index));
      seatLine.lerpVectors(path[segment],path[segment+1],index-segment);
      // Straddle a broad face with both jaws or the two long tines.
      // For a narrow post or a thin rim retain one physical rail on
      // the dot so the empty space between the jaws can't steal a bite.
      if(action.form==='whisk'){
        // Keep the axis of the cage on target as its wires revolve.
        seatLine.x=0;seatLine.z=fork.position.z;
        depth=overhang(pressQ,viewNormal,live?movingPoints:railPoints,seatLine);
      }else if(action.normal&&(b.cell||b.sourceTag?.kind==='car'||b.sourceTag?.kind==='house')){
        // The allowance at first contact is relative to this new
        // centre as well, even if both tips sit behind that plane.
        depth+=bearing.set(-.86*row[2].x,0,-.52*row[2].z).applyQuaternion(pressQ).dot(viewNormal);
        seatLine.x*=.14;seatLine.z*=.48;
      }
      pressPoint.copy(fromEye).sub(bearing.copy(seatLine).applyQuaternion(pressQ));
      pressPoint.addScaledVector(viewNormal,depth*(1-press));
      if(!planning&&press<1&&j){
        const tangent=bearing.set(0,0,1).applyQuaternion(pressQ).projectOnPlane(viewNormal).normalize();
        pressPoint.addScaledVector(tangent,j.rake*.72*(1-press));
      }
      if(press<1&&(action.sweep||action.slide)){
        // Scrape across a surface with the knife, or slide the long
        // blade forward under the cut and lever the far edge up.
        const side=bearing.set(1,0,0).applyQuaternion(pressQ);
        side.addScaledVector(viewNormal,-side.dot(viewNormal)).normalize();
        if(action.sweep)pressPoint.addScaledVector(side,action.sweep*(1-press));
        if(action.slide){
          side.crossVectors(viewNormal,side);
          pressPoint.addScaledVector(side,-action.slide*(1-press));
        }
      }
    }
    const piercing=j?.id==='dessert'||j?.id==='plum'||j?.id==='golden';
    place();rig.align(pressPoint,pressQ);place();
    blade.set(0,1,0).applyQuaternion(pressQ);
    // Drive the points through the soft layer after the crust yields.
    // The actual metal still spans the original impact at the rear of
    // the tines. The cut plane and saved stroke stay in that frame.
    beforeDrive.copy(pressPoint);
    if(press>.065&&piercing){
      const path=tracks[b.seed&1?1:2];
      const gauge=j.id==='plum'?.017:.0116;
      const advance=gauge*(b.firm?1.21:1)*fade(.065,.959,press);
      const y=Math.max(path[0].y,seatLine.y-advance);
      let k=0;
      while(k<path.length-2&&path[k+1].y<y)k++;
      embed.lerpVectors(path[k],path[k+1],clamp((y-path[k].y)/(path[k+1].y-path[k].y),0,1));
      if(action.normal){embed.x=seatLine.x;embed.z=mix(seatLine.z,embed.z,.58)}
      embed.subVectors(seatLine,embed).applyQuaternion(pressQ);
      rig.drive(pressPoint,pressQ,embed);
    }else if(support&&press>.026){
      // Start with the thin leading edge. Sweep it down past the bulk
      // of the bite before turning the bowl up. The shaft slides back
      // toward the hand as the blade sinks, keeping the same reach.
      const span=Math.min(.083,b.radius);
      const dip=span*(j?.id==='mint'?.39:.67)*fade(.026,.924,press);
      embed.set(0,-.343*dip,-dip).applyQuaternion(pressQ);
      // At a very oblique approach travel along the exposed face
      // instead of levering the working edge out of contact.
      const back=embed.dot(viewNormal);
      embed.addScaledVector(viewNormal,-Math.max(back,-.37*dip));
      rig.drive(pressPoint,pressQ,embed);
    }
    // On an exposed, sloping rim, a curved tip can skate sideways
    // instead of sinking into the crumb. Press the working edge down
    // by the missing few millimetres within the remaining arm reach.
    if(piercing&&press>.08){
      const depth=overhang(pressQ,viewNormal,planning?railPoints:movingPoints)
        -bearing.subVectors(pressPoint,fromEye).dot(viewNormal);
      const wanted=Math.min(.0118,b.radius*.267)*fade(.08,.983,press);
      const extra=clamp(wanted-depth,0,.0105);
      if(extra>0)rig.drive(pressPoint,pressQ,embed.copy(viewNormal).multiplyScalar(-extra));
    }
    if(!planning)driven.subVectors(pressPoint,beforeDrive);
  }

  function prepare(b){
    // A click always uses the requested tool, even during the swap.
    // Start the reach from the wrist's current pose without a cooldown.
    if(waitingTool||swap>0){
      if(waitingTool){
        // A bite may interrupt the downswing. Change the working
        // edge under the same hand before starting the reach.
        handle.position.add(bearing.copy(rig.joints.pivot).applyQuaternion(handle.quaternion));
        fit(waitingTool);
        handle.position.sub(bearing.copy(rig.joints.pivot).applyQuaternion(handle.quaternion));
      }
      swap=0;
      b.interrupted={p:handle.position.clone(),q:handle.quaternion.clone(),fov:camera.fov,swap:true};
    }
    if(b.rollBias===undefined){
      const rnd=rng(b.seed^65137);
      b.rollBias=rnd.range(-.212,.212);
      b.tilt=rnd.range(-.073,.098);
    }
    if(retract){
      b.interrupted={p:handle.position.clone(),q:handle.quaternion.clone(),fov:camera.fov};
      retract=null;
    }
    // Resolve the flavor's effective radius before recording the
    // metal coordinates, including a rotating or mirrored prop.
    const transform=!b.cell&&(b.bit?.rig?.root.matrixWorld||b.sourceTag?.frame);
    if(transform&&b.bit){
      const hit=b.point.clone().applyMatrix4(transform.clone().invert());
      b.radius=flavor(b.bit,hit,b.biteScale).r*transform.getMaxScaleOnAxis()/(b.body||1);
    }
    contact(b,1,true);
    // Orient the cut in the plane of the actual row of tines.
    const width=V(1,0,0).applyQuaternion(pressQ).applyQuaternion(main.quaternion);
    b.up=V().crossVectors(b.normal,width).normalize();
    if(b.up.lengthSq()<1e-5)b.up.set(0,1,0);
    const shaft=V(0,1,0).applyQuaternion(pressQ).applyQuaternion(main.quaternion);
    b.stroke={press:clamp(-shaft.dot(b.normal),.2,1),cant:width.dot(b.normal),
      rake:shaft.dot(b.up),pull:b.pullBias,twist:b.twist,held:b.firm,body:b.body||1,biteScale:b.biteScale||1};
    // Record the working edge in the cutter's tangent plane at the
    // final wrist pose. Use the planted tine on forks, and the center
    // of the leading lip on a bowl or blade. Measures are in hand metres.
    const id=fork.item.id,pronged=id==='dessert'||id==='plum'||id==='golden';
    const edge=(pronged?tracks[b.seed&1?1:2][12]:tip).clone().applyQuaternion(pressQ)
      .add(pressPoint).sub(fromEye).applyQuaternion(main.quaternion);
    const right=V().crossVectors(b.up,b.normal).normalize();
    const span=V().subVectors(tracks[3][12],tracks[0][12]).applyQuaternion(pressQ).applyQuaternion(main.quaternion);
    // The part-local frame for a mirror lot reverses handedness.
    const sign=transform&&transform.determinant()<0?-1:1;
    b.stroke.edge=[sign*edge.dot(right),edge.dot(b.up),-edge.dot(b.normal),Math.abs(span.dot(right))];
    if(b.perks?.tool&&b.perks.tool!=='dessert')b.stroke.tool=b.perks.tool;
    if(action.form)b.stroke.form=action.form;
    if(b.cell){
      // Use fewer facets for distant countryside cavities. Old saves
      // without this field keep their original surface and contacts.
      if(b.body>=4&&b.body<1_800_000)b.stroke.detail=b.body<16||b.body>=1_000_000?18:14;
      const stance=stanceAt(main,b.point,b.radius*b.body);
      if(stance)b.stroke.stance=stance;
    }
    if(b.perks){
      const deeper=b.perks.depth+(b.firm?b.perks.extra:0);
      if(deeper)b.stroke.plunge=1+deeper;
    }
    b.distance=main.position.distanceTo(b.point)/(b.body||1);
  }
  // Follow the insertion path back to the first real contact. Send the
  // same candidate positions to the cutter so it can fit thin edges too.
  function slips(end,path,depth){
    const travel=path.length(),maxSlide=Math.min(.016,Math.max(0,depth-path.dot(viewNormal)-.00392));
    const distance=travel+maxSlide,steps=Math.min(13,Math.ceil(distance/.0039));
    const samples=[];
    for(let i=1;i<=steps;i++){
      const move=distance*i/steps;
      const point=end.clone().addScaledVector(path,Math.min(1,move/Math.max(.000001,travel)))
        .addScaledVector(viewNormal,Math.max(0,move-travel));
      samples.push({point,move});
    }
    return samples;
  }
  function predict(b,matrix){
    contact(b,1,true);
    const position=V(),rotation=new T.Quaternion(),scale=V();
    matrix.decompose(position,rotation,scale);
    const unrotate=rotation.clone().invert();
    const pin=p=>p.clone().multiplyScalar(b.body||1).applyMatrix4(main.matrixWorld)
      .sub(position).applyQuaternion(unrotate).divide(scale).toArray();
    const depth=overhang(pressQ,viewNormal,railPoints)-bearing.subVectors(pressPoint,fromEye).dot(viewNormal);
    const retry=slips(pressPoint,V().subVectors(beforeDrive,pressPoint),depth).map(s=>pin(s.point));
    const inverse=main.quaternion.clone().multiply(pressQ).invert();
    const face=b.normal.clone().applyQuaternion(inverse).normalize();
    const q=inverse.multiply(rotation);
    const pose={seat:pin(pressPoint),retry,rotation:q.toArray(),scale:scale.divideScalar(b.body||1).toArray(),
      id:fork.item.id,radius:b.radius,face:face.toArray(),plate:support?.samples,
      prongs:tracks.map(tine=>tine.map(p=>p.toArray()))};
    if(pose.id!=='tongs'){
      pose.print={position:pressPoint.toArray(),rotation:pressQ.toArray(),
        center:fromEye.toArray(),normal:viewNormal.toArray()};
    }
    b.predictedPrint=predictPrint(pose,tracks);
    return pose;
  }
  function grab(b){
    const {bit:p,state}=b;
    const anchor=handle.position.clone().multiplyScalar(b.body||1).applyMatrix4(main.matrixWorld);
    const pin=anchor.clone().sub(state.position).applyQuaternion(state.rotation.clone().invert()).divide(state.scale);
    const worldQ=main.quaternion.clone().multiply(handle.quaternion);
    // Pin material coordinates to the tool, including reflected and
    // already-fallen parts. No normalisation to a fixed screen size.
    lift.position.set(0,0,0);
    lift.quaternion.copy(worldQ).invert().multiply(state.rotation);
    lift.scale.copy(state.scale).divideScalar(b.body||1);
    const proposal=b.result?.grip||b.groundGrip;
    let locked=findPurchase(p,pin,lift.quaternion,lift.scale,tracks,proposal?.contacts);
    if(!locked.some(Boolean)&&!p.empty){
      // A thin crust can lie between the last two rendered positions.
      // Follow this same insertion back towards the surface in small
      // steps. Accept only a pose where actual metal meets triangles,
      // never pulling a loose chunk through an empty gap onto the fork.
      const end=handle.position.clone(),angle=handle.quaternion.clone();
      const path=driven.clone().negate();
      for(const {point,move} of slips(end,path,b.depth)){
        handle.position.copy(point);
        handle.quaternion.copy(angle);
        rig.update(b.gripStrength,true);
        anchor.copy(handle.position).multiplyScalar(b.body||1).applyMatrix4(main.matrixWorld);
        pin.copy(anchor).sub(state.position).applyQuaternion(state.rotation.clone().invert()).divide(state.scale);
        worldQ.copy(main.quaternion).multiply(handle.quaternion);
        lift.quaternion.copy(worldQ).invert().multiply(state.rotation);
        locked=findPurchase(p,pin,lift.quaternion,lift.scale,tracks,proposal?.contacts);
        if(locked.some(Boolean)){
          b.caught=move;
          rig.update(b.gripStrength);
          pressureAtMetal(b,0);
          environment(contactBlend.value,castGain.value/.897);
          break;
        }
      }
      if(!locked.some(Boolean)){
        handle.position.copy(end);handle.quaternion.copy(angle);
        rig.update(b.gripStrength);
      }
    }
    if(!locked.some(Boolean))return false;
    p.root.position.copy(pin).negate();lift.add(p.root);
    lift.visible=true;payload=p;
    const ready=b.result||b.paving?.prepared;
    for(const mesh of p.root.children){
      bindCrumb(mesh);
      const copy=ready?.contactViews?.get(mesh)||mesh.clone(false);
      copy.frustumCulled=false;copy.castShadow=false;copy.layers.set(0);inStreet.add(copy);
      // Shadow layer 3 is already invisible to the eye. Keep the
      // cutout map here too, or a lifted sprig casts its entire card.
      const shade=new T.Mesh(mesh.geometry,mesh.material.alphaTest?mesh.material:hidden);
      shade.layers.set(3);shade.castShadow=true;shade.frustumCulled=false;shadowPiece.add(shade);
    }
    nearSurface(contactBlend.value>.001);
    shadowPiece.matrix.copy(p.root.matrixWorld);shadowPiece.matrixWorldNeedsUpdate=true;
    const cache=matches(proposal,pin,lift.quaternion,lift.scale,locked)?proposal:null;
    const face=b.normal.clone().applyQuaternion(worldQ.clone().invert()).normalize();
    b.cradle=gripSeat(fork,p,b.radius,pin,lift.quaternion,lift.scale,tracks)??
      cradle(fork.item.id,p,b.radius,face,pin,lift.quaternion,lift.scale,tracks,support,cache?.tray,locked);
    b.meal=mouthful(b,pin,lift.quaternion,lift.scale,aimMouth,lip);
    const frame=new T.Matrix4().compose(handle.position.clone().sub(fromEye),
      handle.quaternion.clone().multiply(lift.quaternion),lift.scale);
    const printed=b.predictedPrint?.matches(pin,frame,field,fork.item.id);
    flex=sponge(p,pin,lift.quaternion,lift.scale,options.still,tracks,locked,state,cache,main.footing,
      {field,frame,printed,top:b.cradle?.top,lighting:ready?.preparedLighting});
    ready?.preparedLighting?.clear();
    b.prefit=!!cache;
    if(b.result)b.result.grip=null;
    b.groundGrip=null;
    // The bearing under a partial bite belongs to the rails that
    // actually caught it. Measure from each tip back to the heel.
    const pivot=V();
    let count=0;
    for(const [i,path] of tracks.entries())if(locked[i]){
      const y=Math.max(path[0].y,path.at(-1).y-b.reaction.heel);
      let k=0;
      while(k<path.length-2&&path[k+1].y<y)k++;
      const a=path[k],z=path[k+1];
      pivot.add(bearing.lerpVectors(a,z,clamp((y-a.y)/Math.max(.00001,z.y-a.y),0,1)));
      count++;
    }
    pivot.divideScalar(count);
    b.aim={pin,anchor,locked,pivot,rotation:worldQ,face,frame,printed,
      pressPoint:handle.position.clone(),pressQ:handle.quaternion.clone(),normal:viewNormal.clone(),latched:false};
    handle.updateWorldMatrix(true,true);
    return true;
  }
  function consume(){
    if(payload){
      payload.root.removeFromParent();
      payload.root.position.setScalar(0);
    }
    nearSurface(false);
    // Both lenses borrow the forkful's geometry until the bite is paid.
    for(const group of [inStreet,shadowPiece]){
      for(const mesh of group.children)releaseCut(mesh,true);
      group.clear();
    }
    payload=flex=null;lift.visible=false;
  }
  function putAway(ease=false){
    retract=ease?{p:handle.position.clone(),q:handle.quaternion.clone(),fov:camera.fov,age:0}:null;
    surface.clear();off();consume();handle.visible=true;
  }
  const startLip=V(),endLip=V();
  function reachIn(b){
    const time=clamp(b.age/timings.touch,0,1);
    const u=mix(.5-.5*Math.cos(PI*time),glide(0,1,time,.344,.359),.48);
    const contactTime=clamp((b.age-timings.touch)/(b.sliceTime-timings.touch),0,1);
    const k=insertion(b.reaction,contactTime,b.firm);
    castPose(fade(.113,.989,k),0,b);
    contact(b,k);b.travel=k;
    // Guide the wrist over the contact point. The last stretch lies on
    // the same line as the push, without a sideways wipe across the paint.
    const arc=options.still?.27:1;
    const start=b.interrupted?.p||rest,startQ=b.interrupted?.q||restQ;
    const set=glide(0,.973,time,.342,.442);
    handle.quaternion.slerpQuaternions(startQ,pressQ,set);
    handle.position.copy(pressPoint);
    if(time<1){
      const cock=arc*Math.sin(PI*set);
      handle.quaternion.multiply(Q(.073*cock,-.071*cock,-.102*cock));
      // Guide the working lip in from the right. A light outward arc
      // gives the knuckles room before straightening for the push.
      const bow=Math.sin(PI*u)*arc;
      startLip.copy(tip).applyQuaternion(startQ).add(start);
      endLip.copy(tip).applyQuaternion(pressQ).add(pressPoint);
      handle.position.lerpVectors(startLip,endLip,u)
        .sub(bearing.copy(tip).applyQuaternion(handle.quaternion));
      handle.position.x+=(.023+.035*(fork.extension||0))*bow;
      handle.position.y+=.027*bow;
      handle.position.z+=.016*bow;
      handle.position.addScaledVector(blade,-.055*time**4*(1-time));
      // A rotated outer tine can lead the center of the lip. Arrest
      // just that excess travel so first contact agrees with the sound.
      let front=overhang(handle.quaternion,viewNormal)
        -bearing.subVectors(handle.position,fromEye).dot(viewNormal);
      // A longer replacement can already overhang a nearby wall in
      // the hand view. Ease out that initial excess before the hand
      // enters the world depth pass, instead of snapping the wrist back.
      if(b.interrupted?.swap&&u<.6&&front>0){
        const excess=overhang(startQ,viewNormal)-bearing.subVectors(start,fromEye).dot(viewNormal);
        front-=Math.max(0,excess)*(1-glide(0,.6,u));
      }
      if(front>0)handle.position.addScaledVector(viewNormal,front);
    }
    return u;
  }
  function remove(b,elapsed,dt){
    const {aim,reaction:j}=b;
    pullBack(j,dt,elapsed,options.still);
    // On a wall the front coating can hide the entire mouthful. Turn
    // the loaded wrist so the broken edge comes round on the outside.
    // The cake itself stays fixed on all the points that pierced it.
    if(!b.cradle||b.cradle.pierced){
      const n=bearing.copy(aim.face).applyQuaternion(offerQ);
      const rotation=clamp(Math.atan2(n.z,n.x)-.138,0,.628)*fade(.06,.5,n.x);
      offerQ.premultiply(Q(0,rotation,0));
    }
    const lag=fade(.071,.354,elapsed)*(1-fade(.05,.248,b.chew));
    if(lag){
      offer.addScaledVector(carriedLag,lag*(.71+.45*b.bit.amount));
      offerQ.premultiply(Q(1.72*carriedLag.y*lag,-2.75*carriedLag.x*lag,2.08*carriedLag.x*lag));
    }
    if(payload){
      lift.position.setScalar(0);
      b.cradle?.apply(lift,elapsed,b.chew);
    }
    // The first few centimetres stay relative to the original contact,
    // even when the player starts to turn while the sponge is stretching.
    if(elapsed<.16&&!aim.latched){
      const anchor=aim.anchor.clone().applyMatrix4(main.matrixWorldInverse).divideScalar(b.body||1);
      if(anchor.z<-.096&&anchor.distanceTo(aim.pressPoint)<.055){
        aim.pressPoint.copy(anchor);
        aim.pressQ.copy(main.quaternion).invert().multiply(aim.rotation);
        aim.normal.copy(b.normal).transformDirection(main.matrixWorldInverse);
      }else aim.latched=true;
    }
    if(elapsed>=.219)aim.latched=true;
    const strength=clamp(.57+.48*b.bit.amount,.59,1.2);
    // A tiny curl leaves sooner than a heavy forkful. Use the actual
    // separated volume for that difference, within the wrist cadence.
    const inertia=clamp((strength-.618)*1.1+.29*(j.bearing-.71)+.26*(j.tack-.78),0,1);
    const lever=glide(0,.114+.044*inertia,elapsed,.27,.404);
    const yielding=glide(.021+.016*inertia,.216+.038*inertia,elapsed,.412,.44);
    const pull=glide(.059+.025*inertia,.516+.053*inertia,elapsed,.323,.472);
    const roll=glide(.053+.029*inertia,.523+.048*inertia,elapsed,.473,.456);
    const free=options.still?0:1;
    const liftRoll=j.roll-.071*b.pullBias-.059*b.rockY;
    const drive=(j.pry+(action.lift||0)*.61+.032*strength)*lever;
    const edge=j.id==='mint'?-1:1;
    angle.copy(aim.pressQ).multiply(Q(drive-j.twist,
      (.072+.117*b.rockX+(action.untwist||0))*lever+edge*j.twist*.55,
      liftRoll*lever+edge*j.twist*.51,'ZXY'));
    // Roll around the back of the fork's bowl first. Only once the far
    // edge of the bite releases can the entire fork retreat.
    base.copy(aim.pressPoint);
    base.add(bearing.copy(aim.pivot).applyQuaternion(aim.pressQ));
    base.sub(bearing.copy(aim.pivot).applyQuaternion(angle));
    const sweep=bearing.set(0,0,1).applyQuaternion(aim.pressQ).projectOnPlane(aim.normal).normalize();
    base.addScaledVector(sweep,j.rake*lever);
    // Beat across the cut and back along a shallow oval. Both axes
    // stay tangent to the original face, even on a vertical panel.
    if(j.id==='whisk'&&free&&elapsed>0&&elapsed<.36){
      const k=glide(0,.36,elapsed,.24,.36),a=2*PI*k;
      const reach=Math.min(.052,b.radius*.62)*Math.sin(PI*k);
      const side=bearing.set(1,0,0).applyQuaternion(aim.pressQ).projectOnPlane(aim.normal).normalize();
      base.addScaledVector(side,reach*Math.sin(a));
      base.addScaledVector(side.cross(aim.normal),reach*.48*Math.cos(a));
    }
    // Directly underfoot the surface normal points into the player's
    // eyes. Stop the outward lever there and let the wrist roll the
    // sponge clear, keeping the pinned load below the sight line.
    const liftAway=Math.min(.102,b.radius)*(.31*lever+1.26*yielding)-j.offset;
    const room=main.footing&&aim.normal.z>.16?Math.max(.011,(-base.z-.17)/aim.normal.z):Infinity;
    base.addScaledVector(aim.normal,Math.min(liftAway,room));
    base.y+=.018*yielding;
    handle.position.lerpVectors(base,offer,pull);
    const arc=Math.sin(PI*pull);
    // The load rounds the crest of the arc as the sponge breaks free.
    const settle=Math.sin(PI*glide(.141,.489,elapsed,.37,.44));
    handle.position.y+=arc*(.014+.008*free)-.0088*strength*free*settle;
    handle.position.x+=arc*(.032+.008*b.twist);
    handle.position.z+=arc*.0045;
    handle.quaternion.slerpQuaternions(angle,offerQ,roll);
    // Follow through slightly after the loaded wrist turns up.
    const follow=Math.sin(PI*glide(.28,.612,elapsed))*free;
    handle.quaternion.multiply(Q(.035*follow,-.034*follow,-.039*follow));
    if(action.form==='slab'&&free&&elapsed>.16&&elapsed<.5){
      // One bank and catch about the line from wrist to leading edge.
      // Both stay on the lift arc while the sides roll under the slab.
      const bank=glide(.16,.345,elapsed)-glide(.345,.5,elapsed);
      const flick=.55*bank*(1-.16*inertia)*fade(.16,.344,b.distance);
      const wrist=rig.joints.pivot;
      handle.position.add(bearing.copy(wrist).applyQuaternion(handle.quaternion));
      handle.quaternion.multiply(angle.setFromAxisAngle(spatulaAxis,flick));
      handle.position.sub(bearing.copy(wrist).applyQuaternion(handle.quaternion));
    }
  }
  const withdrawal=V(),through=V();
  function bringToMouth(b){
    const s=b.chew;
    const f=glide(0,timings.lip,s,.429,.393);
    const turn=glide(.007,timings.lip-.024,s,.366,.428);
    // Close the distance earlier in the stroke, then brake gently as
    // perspective starts to magnify small movements near the eyes.
    const arc=Math.sin(f*PI);
    const meal=b.meal;
    handle.position.lerp(meal.target,f);
    handle.position.x-=arc*(Math.min(.01,.02*aspect)+meal.across);
    handle.position.y+=arc*(.009-meal.drop);
    handle.position.z-=arc*(.002+.011*meal.broad);
    handle.quaternion.slerp(aimMouth,turn);
    handle.quaternion.multiply(Q(.031*arc,-.05*arc,.027*arc));
    if(s>=timings.lip){
      // Close on the mouthful and start sliding the metal out. Carry
      // that exact velocity into the empty return. The food stays put.
      const rise=.664;
      const slip=meal.clear*glide(timings.lip,timings.bite,s,rise,0);
      withdrawal.set(0,slip,.116*slip);
      b.slip=slip;
      if(payload)lift.position.add(withdrawal);
      withdrawal.applyQuaternion(aimMouth).negate();
      handle.position.add(withdrawal);
      if(s>timings.bite){
        const duration=timings.return-timings.bite;
        const t=clamp((s-timings.bite)/duration,0,1);
        const scale=duration/((timings.bite-timings.lip)*(1-.5*rise));
        through.copy(withdrawal).multiplyScalar(scale);
        curved(handle.position,handle.position,rest,through,null,t);
        const arch=16*t*t*(1-t)*(1-t);
        handle.position.x-=arch*.022;
        handle.position.y+=arch*.031;
        handle.position.z-=arch*.017;
        const w=glide(0,1,t,.298,.313),swing=Math.sin(PI*w);
        handle.quaternion.slerpQuaternions(aimMouth,restQ,w);
        handle.quaternion.multiply(Q(.027*swing,-.111*swing,.037*swing));
      }
    }
  }
  const handView=new T.Matrix4(),shrink=new T.Matrix4();
  function pressureAtMetal(b,dt){
    b.depth=overhang(handle.quaternion,viewNormal)
      -bearing.subVectors(handle.position,fromEye).dot(viewNormal);
    if(b.age>=timings.touch){
      field.measure(moving,handle,fromEye,viewNormal,b.depth,dt*b.perks.tempo,b);
      turnBack.copy(handle.quaternion).invert();
    }
  }
  function move(dt,worldTime,b,input,walking){
    if(aspect!==innerWidth/innerHeight)resize();
    t=worldTime;unit.value=main.bodySize||1;
    // During delivery the loaded utensil still belongs to the bite.
    // Once the food is gone, return toward whatever the player faces now.
    const target=b&&!b.paid?b:null;
    idle(input.x,input.y,walking,dt,target?.distance??input.space??Infinity,target?.normal||input.normal);
    let strength=0,match=0,atContact=0,shade=0;
    if(b){
      handle.visible=true;
      const age=b.age-b.sliceTime;
      const steady=options.still?0:1;
      wristTurn.copy(guide(dt,b));
      const tiltX=wristTurn.x,tiltY=wristTurn.y;
      // Leave the bowl closer to level on the way out. A little yaw
      // still shows the cut face without turning the fork backwards.
      // Don't arc the loaded fork back through the surface at close range.
      const baseDistance=.252+Math.max(0,.92-aspect)*.115+(fork.extension||0)*.36;
      const depth=main.footing?clamp(b.distance-.035,.20,baseDistance):clamp(b.distance-.057,.134,baseDistance);
      const near=1-fade(.134,.252,depth);
      offer.set(Math.min(.061,.037*aspect)*(1-.36*near)+.0015*steady*Math.sin(t*2.3),
        -.009-.007*near+.0012*steady*Math.sin(t*3.2),-depth);
      const size=(fork.extension||0)/.182;
      offer.x-=size*.047;
      offer.y+=-size*.015-(b.meal?.lower||0);
      // Tip the stamp toward the eyes so the whole cutout reads in the rim.
      if(action.form==='star')offerQ.copy(poseFor(V(-.846,.512,.127).normalize(),V(0,.96,1),-.067));
      else offerQ.copy(facing(-.943,.221+.056*size,-.139+.347*size,-.142));
      offerQ.premultiply(Q(tiltY+.39*near,.23*near-tiltX*.301,.008*steady*Math.sin(t*2.81),'ZXY'));
      offerQ.multiply(Q(.04*tiltY,tiltX*.961,.067*tiltY));
      const pinch=fade(.012,.207,b.age)*.399+fade(.251,.42,b.age)*.317;
      const force=clamp(.82+.18*(b.bit?.amount||.79),.85,1.1);
      const brace=.113*Math.min(1,Math.hypot(b.rockX,b.rockY))*(1-fade(.066,.19,age));
      const contactLoad=b.aim?b.reaction.load:b.reaction.force;
      strength=clamp((pinch+brace+.45*contactLoad)*(1-.524*fade(.12,.37,age))*(1-fade(.29,.645,b.chew))*force,0,1.16);
      const strokeDt=dt*b.perks.tempo;
      if(!b.aim){
        const u=reachIn(b);
        match=fade(.06,.88,u);
        atContact=fade(.62,.925,u);shade=fade(.08,.78,u);
      }else if(!b.chew){
        remove(b,age,strokeDt);
        match=1-fade(.234,.517,age);
        atContact=1-fade(.144,.234,age);shade=1-fade(.147,.456,age);
      }else{
        // Start the delivery from the moving fork or a settled carry.
        remove(b,age,strokeDt);
        bringToMouth(b);
      }
    }
    if(!b&&retract){
      retract.age+=dt;
      const f=fade(0,options.still?.12:.217,retract.age);
      handle.position.lerpVectors(retract.p,rest,f);
      handle.position.y+=.018*Math.sin(f*PI);
      handle.quaternion.slerpQuaternions(retract.q,restQ,f);
      setLens(0,mix(retract.fov,lens,f));
      if(f>=1)retract=null;
    }else if(b?.interrupted&&!b.aim)setLens(match,b.interrupted.fov);
    else setLens(match);
    const sag=load(dt,handle.position,b,options.still);
    if(b?.aim)handle.quaternion.premultiply(Q(sag.x,sag.y,sag.z));
    const release=b?fade(timings.lip-.11,timings.bite,b.chew):0;
    if(!b||b.aim){
      const elapsed=options.still||!b?0:b.age-b.sliceTime;
      // Carry the spin through separation. Both rotors come back to
      // their original orientation before the wrist returns to rest.
      const spin=action.form==='whisk'?whiskTurn(elapsed):
        action.form==='pizza'?(2*PI-.106/.05)*fade(0,.49,elapsed):0;
      const lever=action.form==='icecream'&&b?release*(1-fade(timings.bite,timings.return-.12,b.chew)):release;
      const pad=b?.cradle?.spread?b.cradle.spread*fade(.025,.231,b.age-b.sliceTime):0;
      castPose(b?1:0,lever+(1-lever)*pad,null,spin);
    }
    const lean=b?.reachDown?b.reachDown*fade(0,timings.touch,b.age)*(1-fade(.02,.36,b.age-b.sliceTime)):0;
    rig.update(strength,false,lean,b?.brace||null,b?.brace?1-fade(0,.24,b.age-b.sliceTime):0);
    if(b&&!b.aim){
      // Use the solved rigid pose, including the elbow limit. Elapsed
      // animation time by itself is never enough to release a bite.
      b.gripStrength=strength;
      pressureAtMetal(b,dt);
    }
    // The street depth test hides the points as they pierce the skin.
    // Both the skin and the cut piece receive the moving hand's shadow.
    pressure.value=b?clamp(b.reaction.force+.5*fade(timings.touch,b.sliceTime,b.age),0,1)*(1-fade(0,.089,b.age-b.sliceTime)):0;
    const distance=fade(-.097,-.173,handle.position.z);
    // Keep the contact and hand projection fixed. Growth and walking
    // already move both views through the player camera.
    eyeShift.value.copy(camera.position);
    environment(atContact*distance,shade*distance);
    // Ease the broad ambient shadow away during separation, before
    // the street copy leaves the depth buffer at .234 seconds.
    aoPull.value=b?.aim?fade(.066,.223,b.age-b.sliceTime):0;
    if(flex&&b){
      const s=1/(b.body||1);
      handView.multiplyMatrices(shrink.makeScale(s,s,s),main.matrixWorldInverse);
      flex(dt,b,handle,handView);
    }
    if(inStreet.visible||payload&&contactBlend.value>.001)nearSurface(!!payload&&contactBlend.value>.001);
    handle.updateWorldMatrix(true,true);
  }
  function impressionForDraw(b){
    flex?.shade();
    return surface.show(b);
  }
  return {scene,camera,handle,fork,get metal(){return metal},equip,lift,mass:reaching,castLight,castGain,contactBlend,paired,aoPull,pressure,intoFork,grab,prepare,predict,move,putAway,consume,resize,off,reaching,unit,
    joints:rig.joints,wear:rig.wear,lip,tip,prongs,tracks:moving,eyeShift,impression:impressionForDraw,get hasFood(){return !!payload}};
}
