import * as T from 'three/webgpu';
import {texture,uv,vec3} from 'three/tsl';
import {group,fade,mix,V} from './lib.js';
import {steward} from './champ-waiter.js';
import {partyHat} from './party-hat.js';
import {cakeEarth} from './wish-earth.js';
import {dessertFork,tractor} from './tractor.js';
import {articulation} from './alien-dialogue.js';
import {glow,reaction,aboard,back,hatLands} from './film-timing.js';

function finishes(kit){
  const bulb=color=>kit.own(new T.MeshBasicMaterial({color,toneMapped:false}));
  return {
    ice:bulb(0xa0d7ff),white:bulb(0xffe1c3),coral:bulb(0xff2219),amber:bulb(0xff5a36),
    gold:kit.mat(0x66778a,.29,.54),enamel:kit.mat(0x28354b,.28,.34),
    navy:kit.mat(0x0f1928,.42,.3),silver:kit.mat(0x818fa7,.32,.58),black:kit.mat(0x05070d,.47,.14)
  };
}

function bridge(root,kit,maps,paint){
  const {black,navy,ice,gold,silver,enamel,coral,white,amber}=paint;
  const {box,ring,ball,cylinder,repeat}=kit;
  // The sky completely covers the near pass even on an ultrawide camera.
  const sky=kit.own(new T.MeshBasicNodeMaterial({side:T.BackSide}));
  const stars=texture(maps.stars,uv()).rgb;
  const band=uv().y.sub(.475).abs().mul(-17).exp();
  sky.colorNode=stars.mul(.77).add(vec3(.001,.003,.009)).add(vec3(.004,.019,.072).mul(band));
  const canopy=kit.mesh(root,new T.SphereGeometry(13,64,36),sky,0,1.1,0,false);
  canopy.receiveShadow=false;
  // The porthole repeats the segmented intake on the underside of the ship.
  const window=group(root,0,1.1,-2.15);
  window.scale.set(1.98,1,1);
  for(const [r,z,w,c] of [[1.81,-.47,.42,navy],[1.68,-.14,.096,silver],[1.51,0,.13,enamel],
    [1.5,.12,.026,gold],[1.4,.052,.045,black],[1.39,.097,.009,coral],[1.34,-.036,.07,navy],
    [1.27,-.06,.016,coral],[1.28,-.22,.116,black],[1.22,-.25,.025,gold]]){
    ring(window,c,0,0,z,r,w,128,12).rotation.x=0;
  }
  repeat(window,new T.BoxGeometry(.076,.168,.088),gold,68,(p,i,a)=>{
    p.position.set(1.574*Math.sin(a),1.574*Math.cos(a),.102);
    p.rotation.z=-a;
  });
  // The steel shutters close in from the edges before the ultimatum.
  // Stagger the sliding ribs in depth like the iris under the craft.
  const shutters=[];
  for(const side of [-1,1]){
    for(let i=0;i<3;i++){
      const shutter=group(root,0,1.1,-2.62-.094*i);
      if(kit.limited)shutter.userData.live=true;
      shutter.rotation.z=side*(.41-.036*i);
      box(shutter,i===1?black:navy,side*1.34,0,0,2.68,5.4,.086);
      box(shutter,gold,side*.053,0,.045,.106,5.4,.008);
      box(shutter,coral,side*.023,0,.054,.027,5.4,.009);
      shutters.push({shutter,side,i});
    }
    for(const x of [1.68,2.39]){
      const rail=group(root,side*x,1,-2.54);
      rail.rotation.z=-side*.24;
      box(rail,navy,0,0,0,.148,3.3,.19,.028);
      box(rail,gold,-side*.071,0,.089,.022,3.27,.019);
      box(rail,coral,side*.036,0,.097,.012,3.27,.012);
    }
    const station=group(root,side*1.97,.19,-.97,-side*.67);
    box(station,navy,0,0,0,2.39,.71,.77,.124);
    box(station,enamel,0,.423,0,2.3,.25,.63,.094);
    box(station,gold,0,.58,0,2.27,.052,.57,.02);
    const radar=group(station,0,.774,0);
    radar.rotation.x=-.5;
    box(radar,silver,0,0,0,2.17,.48,.147,.064);
    box(radar,black,0,0,.069,2.12,.392,.083,.04);
    for(let i=0;i<4;i++){
      const x=-.818+i*.534;
      box(radar,gold,x,-.082,.112,.255,.024,.015);
      for(let j=0;j<5;j++){
        const h=.047+.11*Math.abs(Math.cos(i+j*3.53));
        box(radar,j<2?amber:coral,x+.047*(j-2),h/2-.028,.113,.023,h,.014);
      }
      ball(radar,coral,x+.19,.063,.125,.026);
      ball(radar,gold,x+.19,-.039,.125,.037);
    }
  }
  // A curved command desk hugs the two officers. Its top doubles as
  // a projector. Each family of tiny indicators shares a draw call.
  box(root,navy,0,.018,.601,4.32,.616,.553,.108);
  box(root,enamel,0,.284,.601,4.18,.168,.654,.068);
  box(root,gold,0,.289,.932,4.08,.033,.009);
  box(root,black,0,.366,.601,4.034,.052,.546,.024);
  const key=repeat(root,new T.BoxGeometry(.061,.022,.038),white,60,(p,i)=>{
    p.position.set((i%2?1:-1)*(.879+.095*(i%20>>1)),.401,.481+.084*Math.floor(i/20));
    return [0xff2918,0x252d3e,0x313c51,0x7d0d0c,0xed462b][i%5];
  });
  key.castShadow=false;
  const base=group(root,-.33,.395,.594);
  for(const [r,y,h,c] of [[.415,.009,.083,navy],[.39,.053,.016,gold],[.361,.065,.018,enamel],[.314,.079,.017,black],[.246,.088,.012,ice]]){
    cylinder(base,c,0,y,0,r,h,80);
  }
  ring(base,ice,0,.067,0,.357,.008);
  const index=group(base);
  repeat(index,new T.BoxGeometry(.012,.007,.036),white,40,(p,i,a)=>{
    p.position.set(.285*Math.sin(a),.089,.285*Math.cos(a));p.rotation.y=a;
  });
  const scanner=group(base);
  if(kit.limited)scanner.userData.live=index.userData.live=true;
  kit.pack(root);
  for(let i=0;i<3;i++)ring(scanner,ice,0,.116+i*.061,0,.183-i*.034,.0042,64,6);
  const planet=group(root,-.33,1.025,.591,0,'Cake Earth');
  const project=cakeEarth(planet,kit,maps);
  return (t,still)=>{
    for(const {shutter,side,i} of shutters){
      const shut=still?Number(t>=28.76):fade(27.23+.147*i,28.94+.19*i,t);
      shutter.position.x=side*(2.67+i*.23-(1.44+.61*i)*shut);
    }
    const show=fade(19.18,19.93,t)*fade(26.98,26.46,t);
    planet.visible=show>0;planet.scale.setScalar(Math.max(.0001,.387*show));
    planet.position.y=.56+show*(.477+(still?0:.012*Math.sin(t*2)));
    scanner.visible=t>=19.13&&t<27.04;
    scanner.scale.y=.5+show*.5;
    index.rotation.y=still?0:t*.263;
    project(t,still);
  };
}

const blink=(t,...marks)=>Math.max(...marks.map(a=>fade(a-.095,a,t)*fade(a+.166,a+.023,t)));
const beat=(t,a,b,c,d)=>fade(a,b,t)*fade(d,c,t);
// Both aliens follow the hat overhead. The captain glances at the
// projection before answering. His colleague gets the very last word.
function perform(t,lead,attendant){
  const drop=beat(t,15.87,16.48,16.81,17.19);
  const bump=beat(t,hatLands-.025,hatLands+.086,hatLands+.118,hatLands+.323);
  const puzzled=beat(t,17.13,17.38,17.73,18.19);
  const glance=beat(t,16.85,17.24,17.83,18.19);
  const see=beat(t,18.54,19.42,22.89,23.91),lift=beat(t,18.82,19.61,26.43,27.04);
  const shake=beat(t,23.54,23.84,24.23,24.56)*Math.sin((t-23.64)*11);
  const whole=beat(t,25.78,26.08,26.45,26.96);
  const threat=beat(t,28.62,29.64,31.26,31.76);
  const nod=beat(t,30.17,30.69,30.84,31.46);
  const birthday=beat(t,31.93,32.55,33.28,34.01);
  const split=beat(t,19.62,21.45,22.83,24.3);
  const dry=articulation('right',t)||articulation('planet',t)||articulation('job',t)||articulation('threat',t);
  // Stage the reaction insert as a single. Keep the foreground
  // officer outside the lens, including on ultrawide screens.
  lead.body.position.x=t>=27.04&&t<28.76?1.24:.406+.46*split;
  // Move the shoulders with the face and maintain an uninterrupted
  // stare through the cut to the fork. Only the assistant looks away.
  lead.body.position.z=-.152+.079*threat;
  lead.body.rotation.x=.042*threat;
  lead.body.rotation.z=-.386*split+.052*threat;
  attendant.body.rotation.z=.22*split;
  lead.body.rotation.y=-.085-.365*split;
  lead.body.position.y=.032+.005*Math.cos(t*2.3);
  lead.pose({pitch:.053+.33*see+.09*whole+.081*nod+.114*threat-.235*drop-.058*birthday,
    yaw:-.07-.448*see+.028*threat-.29*birthday-.24*drop-.46*glance+.129*shake,
    roll:.007-.095*glance+.233*split-.025*whole-.065*birthday,
    blink:blink(t,16.7,18.94,22.19,23.75,26.44,28.55,31.65,33.77),glare:.49+.33*whole+1.47*threat,
    lean:129*threat+29*nod+23*whole,lift,...dry});
  const ready=fade(30.23,30.96,t)-.077*fade(30.96,31.17,t);
  const check=beat(t,27.23,27.61,29.54,30.14);
  attendant.body.position.x=-.664-.47*beat(t,18.93,20.47,26.26,26.98);
  attendant.body.rotation.y=.19+.24*split;
  attendant.body.position.y=.081+.007*Math.sin(t*2.9)+.067*ready;
  attendant.pose({yaw:-.04+.45*check+.19*see-.13*ready+.128*drop+.36*puzzled,
    pitch:.013+.22*see-.113*check+.071*ready-.25*drop+.084*birthday+.128*bump-.18*puzzled,
    roll:-.063-.127*split+.143*check-.095*birthday-.22*puzzled,blink:blink(t,16.21,hatLands+.05,19.97,23.29,26.6,29.46,31.69,33.57),
    glare:.19+.43*check+.55*ready,lean:62*ready+53*birthday,lift:ready,...(articulation('gulp',t)||articulation('birthday',t))});
}

export function cabinShot(camera,t,aspect){
  const portrait=fade(1.28,.55,aspect),aim=V(),eye=camera.position;
  let span,width;
  // Measure each shot in subject space, then pull back on narrow phones.
  if(t<19.13){
    const u=fade(aboard,19.13,t);
    aim.set(-.113+.128*u,.986+.099*u+.124*beat(t,16.17,16.96,17.47,18.67),-.124);
    eye.set(.046-.08*u,1.27-.191*u,2.81-.596*u);
    span=1.806-.263*u;width=1.97;
  }else if(t<21.86){
    const u=fade(19.13,21.86,t);
    aim.set(-.33+.29*u,.943+.12*u,.628);
    eye.set(-.312+.36*u,1.278+.196*u,2.532-.2*u);
    span=1.43-.024*u;width=1.78;
  }else if(t<23.54){
    const u=fade(21.86,23.54,t);
    aim.set(-.122,1.06,.673);
    eye.set(-.279-.09*u,1.967,2.37+.19*u);
    span=1.42+.092*u;width=1.88;
  }else if(t<27.04){
    const u=fade(23.54,27.04,t);
    aim.set(.119+.128*u,1.115+.069*u,.237);
    eye.set(.86-.266*u,1.317+.06*u,2.594-.159*u);
    span=1.452-.176*u;width=2.176;
  }else if(t<28.76){
    aim.set(-.666-.105*fade(1.4,2.17,aspect),1.201,-.27);
    eye.set(-.764,1.213,.753);
    span=1.064;width=.875;
  }else if(t<30.27){
    const u=fade(28.76,30.27,t);
    aim.set(.205+.123*portrait,1.189+.034*u,.085);
    eye.set(.19+.14*u,1.006-.137*u,1.696-.314*u);
    span=1.378-.256*u;width=.796;
  }else if(t<31.78){
    aim.set(-.224-.21*portrait,1.14,-.216);eye.set(-.069,1.093,1.533);
    span=1.48;width=1.068;
  }else{
    const u=fade(31.78,33.87,t);
    aim.set(-.232-.094*u,1.1,-.13);eye.set(-.097-.11*u,1.052,2.37-.172*u);
    span=1.48;width=1.924;
  }
  const d=eye.distanceTo(aim);
  const fov=2*Math.atan(span/(2*d))*(1+.31*portrait);
  const distance=Math.max(d,width/(aspect*2*Math.tan(fov/2)));
  eye.sub(aim).multiplyScalar(distance/d).add(aim);
  const depth=distance-(t>=19.13&&t<23.54?.251:t>=28.76&&t<31.78?.182:.124);
  camera.aspect=aspect;camera.fov=fov*180/Math.PI;camera.lookAt(aim);
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  return depth;
}

export function* encounter(set,maps,environment,hat,character){
  const {root,kit,camera,sun}=set;
  const paint=finishes(kit),beam=tractor(root,kit,environment,paint,hat,character);
  yield;
  const cabin=group(root,0,0,0,0,'Observation deck');
  const animate=bridge(cabin,kit,maps,paint);
  yield;
  const lead=steward(cabin,kit);
  lead.body.position.set(.406,.032,-.152);lead.body.scale.setScalar(.001);
  yield;
  const fork=dessertFork(kit,environment);
  const attendant=steward(cabin,kit,fork);
  attendant.body.position.set(-.664,.082,-.473);
  attendant.body.scale.set(-.000832,.000832,.000832);
  const catchHat=partyHat(attendant.head,kit,'guest',0);
  yield;
  const fill=root.children.find(o=>o.isDirectionalLight&&o!==sun);
  const lights=[sun,fill,root.children.find(o=>o.isHemisphereLight)];
  const daylight=lights.map(o=>[o.color.getHex(),o.intensity]);
  const flight=[[0xb2d6ff,2.63],[0xff321c,5.21],[0x6577ac,.51]];
  const emergency=new T.Color(0xff1708),spillRed=new T.Color(0xe15e6e);
  const wash=[[0x86c4ff,3.95],[0xff2716,4.73],[0x8a9ac0,1.34]];
  const spill=wash.map(([color])=>new T.Color(color));
  return (t,m,aspect,still)=>{
    cabin.visible=t>=aboard&&t<back;
    beam.root.visible=t>=reaction&&t<aboard;
    const washIn=still?0:fade(glow-.25,glow+1.1,t)*fade(back+.54,back,t);
    // A single, sustained red sidelight, no alarm strobes.
    const danger=still?Number(t>=28.76&&t<31.78):beat(t,27.13,29.2,31.45,32.35);
    lights.forEach((o,i)=>{
      const [color,strength]=cabin.visible?flight[i]:daylight[i];
      o.color.setHex(color);o.intensity=strength;
      if(cabin.visible){
        if(o===sun){
          o.intensity-=.64*danger;
          o.color.lerp(spillRed,.38*danger);
        }
        if(o===fill){
          o.intensity+=4.84*danger;
          o.color.lerp(emergency,danger);
        }
      }else if(washIn){
        o.color.lerp(spill[i],washIn);
        o.intensity=mix(strength,wash[i][1],washIn);
      }
    });
    if(beam.root.visible)return beam.pose(t,m,aspect,camera,still);
    if(!cabin.visible)return 0;
    perform(t,lead,attendant);catchHat(t);animate(t,still);
    return cabinShot(camera,m,aspect);
  };
}
