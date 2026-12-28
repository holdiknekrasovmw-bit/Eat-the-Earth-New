// Universe Eating Championship. Coordinates are in metres. The top of
// the contestants' counter is y=0, the winner's setting is at the origin.
import * as T from 'three/webgpu';
import {TAU,group,box,mesh,mat,flat,shade,tex,fade,rng} from './lib.js';
import {stadiumLens} from './champ-lens.js';
import {arena} from './champ-arena.js';
import {rivals} from './champ-rivals.js';
import {host} from './champ-host.js';
import {trophy} from './champ-trophy.js';
import {waiter} from './champ-waiter.js';
import {dessert} from './champ-sun.js';
import {cleanPlate} from './champ-plate.js';
import {oneMoreBite} from './champ-fork.js';

export const start=2.22,smash=47.25,receipt=49.5,runtime=50;
const {sin,cos,PI}=Math;
const bright=(color,extras={})=>new T.MeshBasicMaterial({color,...extras});
const brass=()=>mat(0xffbb57,.25,.31);
function stars(scene){
  const rand=rng(311);
  const sky=tex(2048,1024,(g,w,h)=>{
    const bg=g.createLinearGradient(0,0,0,h*.6);
    for(const [p,c] of [[0,'#05051b'],[.32,'#101032'],[.54,'#2e1954'],[.72,'#9b315b'],[1,'#ffb371']])bg.addColorStop(p,c);
    g.fillStyle=bg;g.fillRect(0,0,w,h);
    for(let i=0;i<2600;i++){
      const r=rand.range(.25,1.25),x=rand()*w,y=rand()*h/2;
      g.fillStyle=rand.pick(['#fff6c7','#a5f5ff','#ffdcc1']);g.globalAlpha=rand.range(.2,1);
      g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
      if(i%27===0){g.fillRect(x-4,y-.52,8,1);g.fillRect(x-.48,y-5,1,10)}
    }
  });
  mesh(scene,new T.SphereGeometry(44,48,32),bright(0xffffff,{map:sky,side:T.BackSide,fog:false}));
}
// One illuminated enamel panel instead of individual glyph and lamp meshes.
function sign(parent,label,subtitle,w,h,x,y,z){
  const board=group(parent,x,y,z);
  const map=tex(1536,432,(g,W,H)=>{
    function frame(inset,r,color){
      g.fillStyle=color;g.beginPath();g.roundRect(inset,inset,W-2*inset,H-2*inset,r);g.fill();
    }
    frame(0,114,'#ffc267');frame(9,106,'#943f31');frame(17,98,'#de3749');
    frame(47,75,'#ffe4a0');frame(57,65,'#17213e');frame(70,55,'#104551');
    for(let i=0;i<=32;i++)for(const edge of [32,H-32]){
      g.beginPath();g.arc(109+41.2*i,edge,8,0,TAU);g.fillStyle='#fff8bf';g.fill();
    }
    const type=(text,p,sz,color,space)=>{
      g.fillStyle=color;g.font='700 '+sz+'px Sycamore, Outfit, sans-serif';
      g.letterSpacing=space+'px';g.textAlign='center';g.textBaseline='middle';
      g.fillStyle='#0f2131';g.fillText(text,W/2,p+10,W-234);g.fillStyle=color;g.fillText(text,W/2,p,W-234);
    };
    if(subtitle){
      type(label,166,176,'#fff1c4',5);
      type(subtitle,306,82,'#7bffe2',9);
    }else type(label,227,233,'#fff3d5',14);
    for(const dx of [144,W-144]){
      g.save();g.translate(dx,H/2);
      for(let i=0;i<4;i++){
        g.beginPath();g.moveTo(-10,0);g.lineTo(0,-(i%2?42:75));g.lineTo(10,0);g.fillStyle='#ffce6d';g.fill();g.rotate(PI/2)
      }g.restore();
    }
  });
  flat(board,bright(0xffffff,{map,alphaTest:.46,fog:false}),0,0,0,w,h,false);
  return board;
}
function counter(parent){
  const gold=brass(),teal=mat(0x126276,.32),red=mat(0xd33b4a,.39);
  box(parent,teal,0,-.487,.05,10.54,.82,1.44,.12,3);
  box(parent,red,0,-.31,.784,10.33,.352,.068,.03,2);
  for(const y of [-.16,-.45,-.72,-.79])box(parent,gold,0,y,.831,10.29,.025,.03,.009);
  const speckle=tex(256,256,(g,w,h)=>{
    const rand=rng(862),grains=g.createImageData(w,h);
    for(let k=0;k<w*h;k++){
      const a=229+rand()*26;
      grains.data.set([a,a,a,255],k*4);
    }
    g.putImageData(grains,0,0);
  },true);
  speckle.repeat.set(16,2.69);
  const top=new T.MeshStandardMaterial({color:0x48a6a7,roughness:.41,metalness:.08,map:speckle});
  box(parent,top,0,-.056,0,10.91,.112,1.83,.046,3);
  for(const side of [-1,1]){
    box(parent,teal,0,-.006,side*.835,10.8,.014,.06,.004);
    box(parent,gold,0,-.002,side*.83,10.8,.012,.011,.003);
  }
  box(parent,gold,0,-.055,.918,10.78,.054,.018,.008);
  box(parent,bright(0xfff3c6),0,-.049,.929,10.758,.011,.004);
  for(const [x,name] of [[-3.6,'NEPTUNE'],[0,'EARTH'],[3.6,'MARS']]){
    sign(parent,name,null,1.985,.55,x,-.417,.876);
    for(const j of [-1,1]){
      for(let k=0;k<3;k++)box(parent,gold,x+j*(1.23+k*.059),-.297,.84,.025,.25,.022).rotation.z=-.45;
    }
  }
  const setting=cleanPlate(parent);
  const pool=group(parent,0,.0011,.032);
  const blot=tex(256,256,(g,w,h)=>{
    const grad=g.createRadialGradient(128,128,0,128,128,128);
    grad.addColorStop(0,'#ffefc7fa');grad.addColorStop(.81,'#ffe5cda2');grad.addColorStop(1,'#ffead500');
    g.fillStyle=grad;g.fillRect(0,0,w,h);
  });
  flat(pool,bright(0xffffff,{map:blot,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),0,0,0,1.72,1.72);
  const shadow=shade(parent,0,.001,.05,1.3,1.19,.62);
  return t=>{
    setting.visible=t<14;const lit=fade(4.84,5.16,t);
    top.color.set(0x48a6a7).multiplyScalar(.045+.955*lit);
    pool.visible=t<5.16;pool.scale.setScalar(1+.06*fade(3,5,t));
    pool.children[0].material.opacity=.85*(1-lit);
    shadow.visible=t>=24.06&&t<35;shadow.position.x=-2.3*fade(33.65,34.75,t);
    const contact=fade(24.9,25.35,t)*(1-.16*Math.max(0,sin((t-25.35)*10.47))*fade(25.72,25.61,t));
    shadow.scale.set(1.38*contact,1.19*contact,1);
  };
}
function confetti(parent){
  const rand=rng(745),n=650,bat=new T.InstancedMesh(new T.PlaneGeometry(),
    bright(0xffffff,{side:T.DoubleSide}),n),tmp=new T.Object3D();
  parent.add(bat);bat.frustumCulled=false;bat.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const pieces=Array.from({length:n},(_,i)=>{
    bat.setColorAt(i,new T.Color(rand.pick([0xffb329,0xffed99,0x41f9ea,0xff5569,0xff94ad,0xffffff])));
    return [rand.range(-6.6,6.6),rand.range(3.2,7),rand.range(-5.9,1.1),rand.range(.5,1.9),rand.range(0,5.8),rand()*TAU];
  });
  return t=>{
    const time=t<20?t-4.93:t-25.67;
    bat.visible=time>0&&t<34.55&&!(t>10.2&&t<25.67);
    if(!bat.visible)return;
    for(let i=0;i<n;i++){
      const [x,y,z,v,delay,a]=pieces[i],u=time-delay,h=y-u*(1.4+v*.86);
      tmp.position.set(x+.33*sin(a+4*u),h,z+.29*sin(a+3*u));
      tmp.rotation.set(5*u+a,2*u+a,3*u);
      const s=h<.06&&Math.abs(z)<1.44||u<0?0:.044;
      tmp.scale.set(s,2.4*s,1);tmp.updateMatrix();bat.setMatrixAt(i,tmp.matrix);
    }
    bat.instanceMatrix.needsUpdate=true;
  };
}
// Deliberate cuts, with a different camera move inside each shot.
function direct(camera,t,aspect){
  function shot(ax,ay,az,x,y,z,degrees){
    camera.position.set(ax,ay,az);camera.lookAt(x,y,z);
    camera.aspect=aspect;
    camera.fov=360/PI*Math.atan(Math.tan(degrees*PI/360)*Math.max(1,1.51/aspect));
    camera.updateProjectionMatrix();
  }
  if(t<5.15){
    const u=fade(2.52,5.7,t);
    shot(.1-.1*u,1.255+.13*u,.56+.67*u,0,.06,.06,54);
  }else if(t<10.2){
    const u=1-(1-fade(5.15,8.56,t))**2;
    shot(.41*sin((t-5.15)*1.24)*u,1.39+1.16*u,1.89+4.77*u,0,1.94-.56*u,-.15,58-5*u);
  }else if(t<14.3){
    const u=fade(10.2,12.23,t)-.28*fade(12.23,12.62,t);
    const toss=fade(11.92,12.32,t)-fade(12.68,13.24,t);
    shot(-2.82-.46*u,1.49-.22*u+.37*toss,2.61-.71*u+.32*toss,-3.55,.947+.09*u+.28*toss,-.86,38+2.25*toss);
  }else if(t<18.2){
    const u=fade(14.29,17.6,t);
    shot(2.82+.46*u,1.57-.22*u,2.74-.51*u,3.55+.18*u,1.032+.08*u,-1,38.5);
  }else if(t<23.7){
    const u=fade(18.2,23.72,t);
    shot(-.19+.19*u,.79,2.08-.35*u,0,1.14,-1.86,33.5);
  }else if(t<28.3){
    const u=fade(23.7,26.77,t);
    const impact=Math.max(0,t-25.35),kick=sin(41*impact)*Math.exp(-12*impact);
    const look=fade(24.24,24.73,t)-fade(24.78,25.34,t);
    shot(-1.43+.87*u,1.08+.055*u+.045*kick,3.5-.44*u,-.67-.045*u,.8-.06*u+.47*look-.097*kick,-.32,38);
  }else if(t>=30.54&&t<32.36){
    const u=fade(30.54,32.36,t);
    shot(3.1+.32*u,1.28,2.28-.44*u,3.73,1.12,-1,37.5);
  }else if(t<34.55){
    const u=fade(28.1,34.68,t),a=.26-.63*u;
    shot((1.72+.31*u)*sin(a),.87-.62*u,(1.72+.31*u)*cos(a)+.05,0,.661,.05,45.2);
  }else if(t<37.87){
    const u=fade(35,39.49,t);
    shot(.78-.65*u,.93-.08*u,3.14-.87*u,.67-.56*u,.82+.039*u,-.41,40);
  }else if(t<40.65){
    // Let the question hang on a straight-faced close-up.
    const pause=fade(37.86,39.57,t);
    shot(-.277+.11*pause,1.005,1.32-.18*pause,.312,1.121,-1.26,31-2.6*pause);
  }else if(t<42.63){
    const u=fade(40.66,42.62,t);
    shot(1.05-.18*u,.72-.24*u,1.94+.05*u,0,.565,.15,45);
  }else if(t<44.14){
    shot(.08,1.22,.78-.105*fade(42.62,43.35,t),.29,1.17,-1.18,32);
  }else{
    const u=fade(44,46.7,t);
    shot(-.12+.14*u,.78-.099*u,2.29-.222*u,.157,.534,.15,42);
  }
}

export async function championship(pause){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.024,65);
  scene.background=new T.Color(0x080819);
  const stands=group(scene);
  scene.fog=new T.Fog(0x1d143f,5,24);
  const house=new T.HemisphereLight(0xfff6ff,0xbb7eac,1.71);
  const key=new T.DirectionalLight(0xffedcc,2.35),rim=new T.DirectionalLight(0x8cdcff,2.31);
  key.position.set(-3.5,6.4,4);rim.position.set(2,4,-6);
  const heat=new T.PointLight(0xff9241,0,5.6,1.92);heat.position.set(0,.8,.27);
  scene.add(house,key,rim,heat);
  const balcony=group(scene);
  stars(balcony);
  const lens=stadiumLens(scene,camera,balcony,[house,key,rim,heat]);
  // Keep a soft pool of shadow on the actors, independent of crowd size.
  key.castShadow=true;
  const sh=key.shadow;
  sh.mapSize.set(1536,1536);sh.normalBias=.0036;sh.bias=-.00018;sh.radius=3.1;
  Object.assign(sh.camera,{left:-2.5,right:2.5,top:2.5,bottom:-2.5,near:.6,far:15});
  sh.camera.updateProjectionMatrix();scene.add(key.target);
  const table=counter(scene),cheer=arena(balcony);
  const marquee=sign(balcony,'UNIVERSE','EATING CHAMPIONSHIP',8.3,2.34,0,5.04,-9.9);
  marquee.rotation.x=.11;
  await pause();
  const groan=rivals(stands),present=host(stands);
  await pause();
  const prize=trophy(stands),serve=waiter(stands);
  stands.traverse(o=>{
    if(o.isMesh&&o.material.isMeshStandardMaterial&&!o.material.transparent)o.castShadow=o.receiveShadow=true;
  });
  balcony.traverse(o=>{o.castShadow=false});
  await pause();
  const unveil=dessert(stands),rain=confetti(stands),ready=oneMoreBite(stands);
  function compose(t,{w,h}){
    direct(camera,t,w/h);
    const wide=t>=5.15&&t<10.2;
    const down=t>=34.55&&t<44.14;
    scene.fog.near=wide?11:down?3.7:4.8;
    scene.fog.far=wide?35:down?16:19.5;
    stands.visible=balcony.visible=t>=4.83;
    // One fixed shadow frustum per camera setup avoids swimming texels.
    const x=wide?0:t>=10.2&&t<14.3?-3.6:(t>=14.3&&t<18.2)||(t>=30.54&&t<32.36)?3.6:0;
    key.target.position.set(x,.67,-.92);key.position.set(x-3.65,6.38,4.02);
    table(t);
    const beam=fade(2.67,2.76,t),show=fade(4.83,5.16,t),quiet=fade(34.55,34.79,t),sun=fade(40.64,41.28,t);
    house.intensity=.17+.59*beam+1.01*show-.27*quiet;
    key.intensity=beam*1.34+1.14*show-.28*quiet-.6*sun;
    rim.intensity=beam*.7+1.84*show-.44*quiet;
    heat.intensity=sun*(5.06+.28*sin(11*t));
    if(!stands.visible)return;
    marquee.visible=t<10.2;
    cheer(t);groan(t);present(t);prize(t);serve(t);unveil(t);rain(t);ready(t);
  }
  return {scene,camera,compose,...lens};
}
