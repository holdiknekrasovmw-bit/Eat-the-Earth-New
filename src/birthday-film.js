// The birthday and the landing share the same table, guests and candle.
import * as T from 'three/webgpu';
import {V,fade,mix,TAU,rng} from './lib.js';
import {shot} from './birthday-cameras.js';
import {hatShot,reaction,aboard,back,stand,carPan,picnicTime,fixedCameraTime} from './film-timing.js';
import {createBirthday} from './birthday.js';
import {blockPartyParts} from './party-film.js';
import {atOnce} from './short-turns.js';
import {encounter} from './briefing.js';
import {neighborFor} from './neighbors.js';

const toast=shot([
  [0,-.104,.424,1.69, .003,.685,-1.073,50,69],
  [.82,-.067,.411,1.37, .003,.764,-1.073,49,69],
  [1.39,-.029,.402,1.152, .002,.836,-1.094,49,68],
  [2.54,.079,.441,.824, .03,.742,-1.135,48.4,65]
]);
const guests=shot([
  [2.54,.026,.438,.496, .238,.625,-1.127,43,59],
  [3.43,.104,.493,.325, .397,.643,-1.12,41,56],
  [4.54,.184,.493,.209, .508,.634,-1.102,39.5,55]
]);
const hungry=shot([
  [4.54,-.186,.437,.363, -.587,.624,-1.114,36.1,55],
  [5.07,-.244,.446,.26, -.597,.629,-1.124,35.7,54],
  [5.69,-.263,.436,.178, -.598,.558,-1.101,38.4,56]
]);
// The camera finds the intact cake. Light enters from above before the
// first sprinkle moves. The candle keeps burning throughout the shot.
const serving=shot([
  [5.69,.121,.434,.391, -.052,.191,-.286,39.3,61],
  [6.52,.072,.409,.26, -.052,.192,-.286,37.2,59],
  [7.65,.038,.355,.176, -.052,.226,-.285,35.6,56],
  [8.12,.032,.347,.158, -.052,.232,-.278,35.3,55],
  [8.48,.026,.341,.139, -.052,.243,-.267,35.7,55],
  [8.99,.033,.361,.145, -.046,.281,-.254,37,56],
  [hatShot,.048,.403,.213, -.024,.37,-.281,39,56]
]);
const snatch=shot([
  [hatShot,-.17,.439,.449, -.531,.738,-1.108,40.1,57],
  [10.22,-.223,.478,.428, -.565,.81,-1.13,40,55],
  [10.8,-.203,.513,.411, -.56,.913,-1.128,41.8,56],
  [11.31,-.204,.551,.423, -.564,.984,-1.104,43.2,57],
  [reaction,-.174,.59,.442, -.555,1.251,-1.09,47.4,61]
]);
// The ship drops us into the same seat. Compress at the bench, recover,
// catch the whole table recoiling, then single out the hatless host.
// Hold on the neighbor while the player asks what happened. Landing keys
// are relative to touchdown so the longer exchange cannot slow the fall.
const seated=back-stand;
const home=shot([
  [seated,.029,1.012,.427, -.027,.16,-.172,55,73],
  [seated+.28,.021,.706,.412, -.023,.146,-.177,53,72],
  [seated+.477,.004,.307,.399, -.016,.101,-.145,49,69],
  [seated+.697,-.014,.438,.451, -.039,.252,-.443,51,73],
  [seated+.992,-.015,.461,.668, -.06,.522,-1.07,51,78],
  [seated+1.364,-.033,.445,.761, -.06,.552,-1.18,51.5,79],
  [seated+1.763,-.061,.451,.684, -.121,.589,-1.16,50,77],
  [seated+2.22,-.148,.464,.298, -.536,.622,-1.07,42,64],
  [seated+2.8,-.243,.465,.044, -.807,.637,-1.083,35.25,56.6],
  [seated+3.34,-.254,.459,.024, -.831,.62,-1.086,34.5,55.9],
  [0,-.264,.467,.024, -.809,.633,-1.081,33.8,56],
  [.734,-.208,.493,.143, -.829,.66,-1.122,34.48,55.1],
  [1.39,-.084,.533,.255, -.779,.676,-1.154,38.048,57],
  [2.222,.211,.721,.271, 2.293,-.043,-4.436,34.2,63]
]);
export function frameParty(t,aspect,camera,ids,delta){
  const eye=camera.position,focus=V(),a=[],portrait=fade(1.21,.455,aspect);
  const key=t<2.54?toast:t<4.54?guests:t<5.69?hungry:
    t<hatShot?serving:t<reaction?snatch:home;
  const age=t-stand,landing=t-back;
  key(key===home?age:t,a);
  eye.fromArray(a);focus.fromArray(a,3);
  let width=0,landingDepth=0;
  if(key===toast){
    width=2.43;
    if(ids[1]==='dot'||ids[2]==='dot')focus.y-=.069;
  }else if(key===serving){
    width=.326*fade(7.8,5.66,t);
  }else if(key===guests||key===hungry||key===snatch||key===home){
    const right=key===guests,i=right?2:0;
    const who=ids[i],offset=(neighborFor(who).eye-(right?1495:1434))*.001;
    const lift=offset*(key===home?fade(1.6,2.48,landing)*(1-fade(1.36,2.22,age)):1);
    eye.y+=lift*.59;focus.y+=lift;
    if(key!==home)focus.x+=.155*portrait*(right?1:-1);
    if(who==='mack')focus.y+=.041*(key===home?fade(1.6,2.48,landing)*(1-fade(1.21,2.14,age)):1);
    width=key===home?0:key===snatch?.83:.723;
  }
  camera.fov=mix(a[6],a[7],portrait);
  if(key===home){
    const group=fade(.55,1.08,landing)*fade(2.41,1.77,landing);
    eye.z+=1.53*portrait*group;
    landingDepth=eye.distanceTo(focus);
    const pan=fade(carPan,stand+2.12,t);
    const start=focus.clone().lerp(V(-.779,ids[0]==='mack'?.747:.677,-1.142),fade(.872,1.39,age)).sub(eye).normalize();
    const end=V(2.293,-.043,-4.436).sub(eye).normalize();
    focus.copy(start.lerp(end,pan)).add(eye);
    camera.fov=mix(camera.fov,Math.max(camera.fov,Math.min(85,360/Math.PI*Math.atan(.42/aspect))),pan);
    eye.y+=.115*portrait*pan;eye.z-=.127*portrait*pan;
    focus.y+=.115*portrait*pan;focus.z-=.127*portrait*pan;
    delta.value=1-fade(carPan,stand+2.03,t);
  }
  if(width){
    const d=eye.distanceTo(focus),need=width/(aspect*2*Math.tan(camera.fov*Math.PI/360));
    if(d<need)eye.sub(focus).multiplyScalar(need/d).add(focus);
  }
  camera.aspect=aspect;camera.lookAt(focus);
  if(key===home&&age<0)camera.rotateZ(-.081*fade(1.53,.43,landing)+.034*fade(.42,.68,landing)*fade(1.34,.68,landing));
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  if(key===home){
    return age<0?mix(landingDepth,1.407,fade(2.07,2.8,landing)):mix(0,1.407,fade(1.762,1.515,age));
  }
  const d=eye.distanceTo(focus);
  return key===toast?d-.194:key===serving?d-.003-.033*fade(8.49,9,t):d;
}

// Suspend loose sugar first. The icing and plate stay put. Each piece
// starts at its baked position and has its own release, drift and spin.
function weightless({cake}){
  const sprinkle=cake.getObjectByName('A pinch of sprinkles');
  const r=rng(227),obj=new T.Object3D(),matrix=new T.Matrix4();
  const origins=Array.from({length:sprinkle.count},(_,i)=>{
    sprinkle.getMatrixAt(i,matrix);matrix.decompose(obj.position,obj.quaternion,obj.scale);
    return {p:obj.position.clone(),q:obj.quaternion.clone(),s:obj.scale.clone(),
      release:r.range(8.02,9.03),speed:r.range(.37,.9),spin:r.range(-7,7),a:r()*TAU};
  });
  sprinkle.frustumCulled=false;
  return t=>{
    sprinkle.visible=t<aboard;
    if(sprinkle.visible){
      for(const [i,k] of origins.entries()){
        const a=Math.max(0,t-k.release);
        const up=k.speed*a*a*.298;
        obj.position.copy(k.p);
        obj.position.x+=.053*Math.sin(a*2.73+k.a)*Math.min(up,1);
        obj.position.z+=.133*Math.cos(a*1.45+k.a)*Math.min(up,1);
        obj.position.y+=up;
        obj.quaternion.copy(k.q);obj.rotateZ(k.spin*a*a*.74);obj.rotateX(a*k.spin);
        obj.scale.copy(k.s);obj.updateMatrix();sprinkle.setMatrixAt(i,obj.matrix);
      }
      sprinkle.instanceMatrix.needsUpdate=true;
    }
  };
}

export const directBirthday=(...set)=>atOnce(directBirthdayParts(...set));
export function* directBirthdayParts(options,maps){
  const set=createBirthday({...options,abduction:true});
  const {root,table,plate,candle,cake,camera,kit,sun}=set;
  kit.pack(table);
  yield;
  const cast=yield* blockPartyParts(root,kit,options.character,options.environment);
  yield;
  const drift=weightless(set);
  yield;
  const fly=yield* encounter(set,maps,options.environment,cast.hat,options.character);
  let broad=false,posedAt;
  const delta={value:1};
  function run(t,aspect,still,params,inset=0){
    const mark=still?fixedCameraTime(t):t;
    const visiting=t>=aboard&&t<back;
    const shotTime=picnicTime(t);
    cast.root.visible=table.visible=plate.root.visible=candle.root.visible=cake.visible=!visiting;
    const wide=t<5.69||t>=hatShot;
    if(broad!==wide){
      broad=wide;
      const lens=sun.shadow.camera;
      Object.assign(lens,broad?{left:-2.71,right:2.71,top:2.71,bottom:-2.71,far:7.64}:
        {left:-.94,right:.94,top:.91,bottom:-.90,far:5.5});
      lens.updateProjectionMatrix();
    }
    delta.value=1;
    if(!visiting){
      // The same hidden draw can be repeated dozens of times while
      // compiling the shaders in turns. Solve each rig just once.
      if(!options.limited||posedAt!==t&&(still||shotTime<15.11)){
        cast.pose(t);
        posedAt=t;
      }
      set.compose(shotTime,{w:aspect,h:1,airTime:t,cameraTime:picnicTime(mark)});
      // The place setting is intact. Two small porcelain knocks as we
      // drop into the seat, settling against the same spot on the cloth.
      const impact=t-back-.48;
      const rock=still||impact<0?0:Math.sin(impact*39)*Math.exp(-impact*12);
      plate.root.position.y=.0043*Math.abs(rock);
      plate.root.rotation.z=.031*rock;
    }
    drift(t);
    let depth=fly(t,mark,aspect,still);
    if(t<reaction||t>=back){
      if(mark<stand+2.22)depth=frameParty(mark,aspect,camera,cast.ids,delta);
      else delta.value=0;
    }
    if(params.introFocus)params.introFocus.value=visiting?0:delta.value*(.0103+
      .0068*fade(5.69,7.34,mark)*fade(9.4,8.4,mark));
    if(params.filmLens)params.filmLens.value.set(inset,still?Math.min(1,t):t,depth,aspect);
    return shotTime;
  }
  return {...set,run};
}
