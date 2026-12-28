import * as T from 'three/webgpu';
import {group,V,TAU,fade,mix,rng,clamp} from './lib.js';
import {glide} from './gesture.js';
import {cherry} from './cherry.js';
import {pipe} from './birthday-cake.js';
import {pastry} from './recipes.js';
import {utensil,bend} from './flatware.js';
import {poseFor} from './arm.js';
import {gripModel,gripScale} from './grip.js';
import {neighborFor} from './neighbors.js';

// One portion from the birthday cake. Each radial cut includes the
// vertical crumb, the icing on its back and a rounded top of buttercream.
const n=8,half=Math.PI/n-.015,radius=.143,top=.084,dish=.0145;
// Leave room for the guest of honor's plate and the note on the right.
export const platter=Object.freeze({x:-.076,z:-.342});
export const wickBase=dish+.005, taperScale=1.69;
export const servings=[8.228,8.916,9.465,9.893,10.261,10.616,10.926];
const order=[2,1,0,3,4,5,6];

// The same forks that came up in the previous shot dart back into
// frame. Once the tines are seated, they and the slice share a pivot.
// Three sets of arms suffice, even where the reach and lift overlap.
function diner(kit,env,id){
  const root=new T.Group(),fork=utensil();
  root.name='A guest reaches in';
  fork.scale.set(.000394,.00057,.000443);
  fork.position.copy(fork.rails[1].at(-1)).lerp(fork.rails[2].at(-1),.5).multiply(fork.scale).negate();
  fork.setReflections(env);root.add(fork);
  const palm=group(root);
  palm.scale.setScalar(gripScale*.001);
  palm.position.set(0,-21.6,bend(-9.5,-21.6)).multiply(fork.scale).add(V(.001,.0345,-.00555));
  const hand=gripModel(palm);hand.wear(neighborFor(id));
  hand.update(V(67,-658,238),V(174,-1064,136),V(.21,-1,.46).normalize(),.41);
  root.traverse(m=>{
    if(m.geometry)kit.own(m.geometry);
    if(m.material){kit.own(m.material);if(m.material.map)kit.own(m.material.map)}
  });
  return root;
}
export function servingMotion(t,i){
  const j=order[i-1],dt=t-servings[j];
  const pace=[1,.923,.879,.789,.753,.702,.584][j];
  const u=dt/pace;
  const reach=glide(-.286,-.027,u,.47,.298);
  const seat=glide(-.047,.019,u,.187,.286);
  const lift=glide(.013,.194,u,.391,.42);
  const travel=glide(.026,.379,u,.371,.186);
  return {strike:u>=-.286,visible:u<.343,
    x:.658*travel,y:dish+.00169-.0016*seat*(1-lift)+.112*lift+.061*travel,
    roll:.091*lift-.118*travel,
    tipX:.056+.493*(1-reach)-.011*seat,tipY:top+.012+.193*(1-reach)-.028*seat,
    pitch:-.49-.386*reach+.047*seat};
}
function sector(inner,r,h,angle,edge){
  const shape=new T.Shape();
  shape.moveTo(inner*Math.cos(angle),-inner*Math.sin(angle));
  shape.lineTo(r*Math.cos(angle),-r*Math.sin(angle));
  shape.absarc(0,0,r,-angle,angle,false);
  if(inner>.0001)shape.absarc(0,0,inner,angle,-angle,true);
  else shape.lineTo(0,0);
  shape.closePath();
  const g=new T.ExtrudeGeometry(shape,{depth:h-2*edge,curveSegments:17,
    bevelSegments:3,bevelThickness:edge,bevelSize:edge,bevelEnabled:true,steps:1});
  g.rotateX(-Math.PI/2);g.translate(0,edge,0);
  return g;
}
function finishCake(kit){
  const {mesh,mat,own}=kit;
  const part=group(null,0,0,0,0,'A slice for the neighbors');
  const cake=sector(.0189,.1395,top-.005,half,.00054);
  const p=cake.attributes.position,uv=cake.attributes.uv,color=new Float32Array(3*p.count);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const k=.00036*Math.cos(421*x+392*y)*Math.sin(362*z-415*y);
    p.setXYZ(i,x+k,y,z+.661*k);uv.setXY(i,37.1,-.019);
    color.fill(.72+.28*fade(0,.018,y),3*i,3*i+3);
  }
  cake.setAttribute('color',new T.BufferAttribute(color,3));
  mesh(part,cake,pastry('velvet')).name='The cut face';
  mesh(part,sector(.1384,radius,.078,half,.00076),0xf49885);
  const icing=mat(0xffefce,.54);
  mesh(part,sector(.0184,radius,.008,half-.009,.0011),icing,0,top-.008,0);
  const piping=own(new T.MeshStandardMaterial({color:0xffefce,roughness:.58,vertexColors:true}));
  const curl=pipe();
  for(const [a,d,r,h] of [[0,.106,.022,.019],[-.269,.132,.010,.016],[.269,.132,.010,.016],[0,.133,.011,.017]]){
    const rosette=mesh(part,curl,piping,d*Math.cos(a),top-.001,d*Math.sin(a));
    rosette.scale.set(r,h,r);rosette.rotation.y=4*a;
  }
  const r=rng(1061);
  const sprinkles=new T.CapsuleGeometry(.00155,.0045,3,6);
  const colors=[0x179394,0xed434c,0xf49237,0xecb843,0xb33250];
  for(let i=0;i<10;i++){
    const a=r.range(-half*.66,half*.66),d=.032+r()*.049;
    const sugar=mesh(part,sprinkles,r.pick(colors),d*Math.cos(a),top+.0011,d*Math.sin(a));
    sugar.rotation.set(Math.PI*.5,TAU*r(),0,'YXZ');
  }
  const pearls=kit.mat(0xffdf98,.47);
  const line=[];
  for(let i=0;i<=28;i++){
    const u=i/28,a=mix(-half,half,u);
    const x=(radius+.0009)*Math.cos(a),y=.056-.018*Math.sin(u*Math.PI),z=(radius+.0009)*Math.sin(a);
    if(i===2||i===26)kit.ball(part,pearls,x,y,z,.0038);
    line.push([x,y,z]);
  }
  kit.tube(part,0xc33649,line,.0021,29,6);
  return part;
}

function silver(kit,tray,environment){
  const stock=kit.mat(0xe6e1d1,.226,.653);
  if(environment)stock.envMap=environment;
  const head=sector(.019,.144,.0026,half-.048,.00051);
  const stem=group(tray,0,0,0,0,'The last serving');
  kit.mesh(stem,head,stock,0,-.00247,0);
  kit.tube(stem,stock,[[.133,-.001,0],[.152,.001,0],[.187,.027,0],[.207,.028,0],[.223,.03,0]],.006);
  const handle=group(stem,.207,.028,0);
  handle.rotation.z=-1.46;
  kit.cylinder(handle,kit.mat(0x056570,.28,.29),0,.084,0,.0127,.168,38,.0096);
  kit.ball(handle,0x086065,0,.166,0,.0129,.018,.0129);
  for(const y of [.001,.005,.02,.153,.159,.164]){
    kit.cylinder(handle,kit.mat(0xffc458,.24,.51),0,y,0,y>.1?.013:.0114,y===.005?.006:.002,36);
  }
  return stem;
}
function berry(kit){
  const fruit=cherry();fruit.scale.setScalar(.01465);
  fruit.traverse(o=>{if(o.isMesh){kit.own(o.geometry);kit.own(o.material)}});
  return fruit;
}
const takeoff=12.49;
// Drop is calculated in world units at a slow-motion shutter speed. The
// cherry takes off from the pastry's inclined top, then loses energy on
// each successive hit. It cannot sink below the top of the serving plate.
export function lastPiece(t){
  const lift=glide(11.667,12.902,t,.36,.29);
  const depart=glide(12.51,13.52,t,.358,.317);
  const x=-.0035*lift+.206*depart,y=dish+.0026+lift*.051+.115*depart;
  const roll=.408*lift-.278*depart;
  // Bring the server toward us before tipping it, so the cherry
  // drops in front of the taper. The taper stays lit the whole time.
  const z=.054*glide(11.632,12.37,t,.368,.345)-.089*depart;
  return {x,y,z,roll,depart};
}
function onTop(t){
  const {x,y,z,roll}=lastPiece(t);
  const along=.106-.099*glide(12.063,takeoff,t,.59,.013);
  const h=top+.01465+.013*(1-fade(12.053,12.284,t));
  return V(x+along*Math.cos(roll)-h*Math.sin(roll),y+along*Math.sin(roll)+h*Math.cos(roll),z+.004*fade(12.14,takeoff,t));
}
const origin=onTop(takeoff),floor=dish+.01465,gravity=9.81;
const velo=(onTop(takeoff).y-onTop(takeoff-.001).y)*320;
const fall=(velo+Math.sqrt(velo*velo+2*gravity*(origin.y-floor)))/gravity;
const rebound=(gravity*fall-velo)*.31;
export const plonk=takeoff+fall/.32;
export function cherryPosition(t){
  if(t<=takeoff)return onTop(t);
  const age=(t-takeoff)*.32;
  let h=origin.y+velo*age-.5*gravity*age*age;
  if(age>fall){
    let u=age-fall,v=rebound;
    for(let i=0;i<3&&u>2*v/gravity;i++){u-=2*v/gravity;v*=.337}
    h=floor+Math.max(0,v*u-.5*gravity*u*u);
  }
  const roll=1-Math.exp(-age*9);
  return V(origin.x-.033*roll,Math.max(floor,h),origin.z+.046*roll);
}
export function lastSlice(parent,kit,env,cast){
  const root=group(parent,platter.x,0,platter.z,0,'A slice for everyone');
  const {spin,mat,ring}=kit;
  const dishMat=kit.own(new T.MeshPhysicalMaterial({color:0x76c9c1,roughness:.373,clearcoat:.51}));
  const gold=mat(0xe4a441,.32,.45);
  spin(root,dishMat,[[0,.0005],[.128,.0005],[.135,.008],[.172,.012],[.198,.026],[.201,.030],
    [.2,.033],[.196,.034],[.188,.031],[.16,dish],[.142,dish],[0,dish]],144);
  ring(root,gold,0,.0334,0,.197,.00146,144);
  ring(root,0xffeace,0,.0287,0,.1869,.00332,144);
  ring(root,gold,0,.0255,0,.182,.00111,144);
  ring(root,0xffebca,0,.0146,0,.158,.00053,144);
  // A tiny brass holder in a star of icing. The candle stands on the
  // serving platter, so nobody can carry it away with their slice.
  const socket=kit.mesh(root,pipe(),kit.own(new T.MeshStandardMaterial({color:0xffefce,
    roughness:.58,vertexColors:true})),0,dish,0);
  socket.scale.set(.0162,.012,.0162);
  kit.cylinder(root,gold,0,dish+.007,0,.0108,.0117,32);
  ring(root,gold,0,dish+.013,0,.0108,.00127,40);
  const model=finishCake(kit),cherry=berry(kit);
  const arm=group(root),blade=silver(kit,arm,env);
  const r=rng(3188);
  const slices=[],crumbs=[];
  const hands=cast.map(id=>diner(kit,env,id));
  for(let i=0;i<n;i++){
    const item=group(i?group(root,0,0,0,i*TAU/n):arm,0,i?dish+.001:0,0);
    item.add(i?model.clone():model);
    if(i){
      const fruit=cherry.clone();
      fruit.position.set(.106,top+.0276,0);fruit.rotation.y=i*1.822;
      item.add(fruit);
    }
    slices.push(item);
    const bits=kit.repeat(root,new T.IcosahedronGeometry(.0016,0),mat(0xffffff),29,(p,j)=>{
      const a=TAU*i/n+r.range(-half,half),d=.039+r()*.116;
      p.position.set(Math.cos(a)*d,dish+.00069,-Math.sin(a)*d);
      p.rotation.set(r()*3,r()*3,r()*3);
      p.scale.setScalar(.331+r()*.86);
      return j%5?0x913331:0xe6b995;
    });
    crumbs.push(bits);
    ring(root,gold,.194*Math.cos(i*TAU/n),.03275,.194*Math.sin(i*TAU/n),.0023,.00071,14);
  }
  root.add(cherry);
  const shadow=kit.own(new T.MeshBasicMaterial({color:0x6a2215,transparent:true,opacity:.19,depthWrite:false}));
  const spot=kit.mesh(root,new T.CircleGeometry(.0134,48),shadow,0,dish+.00023,0,false);
  spot.rotation.x=-Math.PI*.5;
  function pose(t){
    const {x,y,z,roll}=lastPiece(t);
    arm.position.set(x,y,z);arm.rotation.z=roll;
    arm.visible=t<13.54;
    blade.visible=t>=11.13;
    blade.position.x=.252*(1-glide(11.13,11.651,t,.23,.2));
    for(const hand of hands)hand.visible=false;
    for(let i=1;i<n;i++){
      const k=servingMotion(t,i),slice=slices[i];
      slice.visible=k.visible;
      slice.position.set(k.x,k.y,0);
      slice.rotation.z=k.roll;
      crumbs[i].visible=t>=servings[order[i-1]]+.02;
      if(k.strike&&k.visible){
        const hand=hands[order[i-1]%3];
        if(hand.parent!==slice)slice.add(hand);
        hand.position.set(k.tipX,k.tipY,.003*Math.sin(i*6.92));
        hand.quaternion.copy(poseFor(V(-Math.cos(k.pitch),Math.sin(k.pitch),.134+.041*Math.sin(i)),
          V(0,1,0),-.211+.086*Math.sin(i*2)));
        hand.visible=true;
      }
    }
    crumbs[0].visible=t>=11.713;
    const v=cherryPosition(t),land=t-plonk;
    cherry.position.copy(v);
    cherry.rotation.set(.046+.59*fade(12.241,13.763,t),.48+.35*fade(12.139,13.422,t),
      -.16+1.14*fade(12.101,13.09,t)+.21*fade(13.096,13.8,t)+
      .21*Math.sin(Math.max(0,land)*21)*Math.exp(-4*Math.max(0,land)));
    const gap=Math.max(0,v.y-floor);
    const compress=1-.123*Math.exp(-(((land-.018)/.042)**2));
    cherry.scale.set(.01465/Math.sqrt(compress),.01465*compress,.01465/Math.sqrt(compress));
    spot.position.set(v.x,dish+.00025,v.z);
    spot.scale.setScalar(1+3.1*gap);
    shadow.opacity=.28*(1-fade(.002,.053,gap));
  }
  return {root,pose};
}
