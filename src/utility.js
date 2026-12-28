import * as T from 'three/webgpu';
import { group, V, box, cyl, ball, rod, tube, beam, ring, flat, mat, metal, shade, tex, rng, PI, half, TAU, mix } from './lib.js';
import { G } from './plan.js';
import { fieldUnit, onEarth } from './earth-space.js';
import { batch,food } from './static.js';
import { timber } from './fence.js';

const hardware=metal(0x979c9c),charcoal=mat(0x302d2c,.73,.19),glass=mat(0x9ac3b9,.23,.19);
const wood=timber(0xb17a4e),zinc=metal(0xc5c6b8),iron=metal(0x525759);
let numbers,rating;

// A single stretched swatch washes out the grain of the entire shaft.
// Keep the original taper and cap vertices, tiling only the side UVs.
const shafts=new WeakMap();
function shaft(p,c,y,r,h,n,top){
  const post=cyl(p,c,0,y,0,r,h,n,top),source=post.geometry;
  if(!shafts.has(source)){
    const g=source.clone(),{uv,normal}=g.attributes;
    for(let i=0;i<uv.count;i++)if(Math.abs(normal.getY(i))<.5)uv.setY(i,uv.getY(i)*4);
    shafts.set(source,g);
  }
  post.geometry=shafts.get(source);
}
// One enamel sheet for all 17 numbers. The two tanks share their own
// label so the entire utility run still uses just two printed surfaces.
function plate(p,id,y,z,w,h){
  numbers??=mat(0xffffff,.57,.05,{map:tex(512,576,g=>{
    g.textAlign='center';g.font='bold 60px Arial';
    for(let i=0;i<24;i++){
      const x=(i%8)*64,b=Math.floor(i/8)*192,num=String(701+i);
      g.fillStyle='#efba55';g.fillRect(x,b,64,192);
      g.fillStyle='#3c3431';g.fillRect(x+5,b+5,54,182);
      g.fillStyle='#ffcf66';
      for(let j=0;j<3;j++)g.fillText(num[j],x+32,b+55+j*57);
    }
  })});
  box(p,iron,0,y,z-.008,w,h,.019);
  const ink=flat(p,numbers,0,y,z+.003,w*.88,h*.819,false);
  ink.geometry=ink.geometry.clone();
  const {uv}=ink.geometry.attributes;
  const left=id%8,base=2-Math.floor(id/8);
  for(let i=0;i<uv.count;i++)uv.setXY(i,(left+.02+uv.getX(i)*.96)/8,(base+.01+uv.getY(i)*.98)/3);
  for(const d of [-1,1])cyl(p,zinc,0,y+d*h*.451,z+.004,.008,.006,6).rotation.x=half;
}
function sag(p,a,b,slack,radius=.014){
  const points=[];
  for(let i=0;i<=6;i++){
    const t=i/6;
    points.push([mix(a[0],b[0],t),mix(a[1],b[1],t)-4*slack*t*(1-t),mix(a[2],b[2],t)]);
  }
  const line=group(p,0,0,0,0,'Utility line');
  const wire=tube(line,charcoal,points,radius,18,5);
  const axis=wire.geometry.parameters.path.getSpacedPoints(18).map(p=>p.toArray());
  food(line,'detail',{flavor:'roll',cord:{axis,radius}});
  wire.castShadow=false;return wire;
}
function bushing(g,x,y,z,scale=1){
  const p=group(g,x,y,z);p.scale.setScalar(scale);
  box(p,iron,0,.012,0,.122,.024,.119);
  cyl(p,hardware,0,.128,0,.032,.25);
  cyl(p,zinc,0,.043,0,.051,.042,6,.043);
  cyl(p,glass,0,.199,0,.064,.174,12,.046);
  for(let i=0;i<3;i++)cyl(p,glass,0,.138+.051*i,0,.094-i*.009,.031,14,.078-i*.009);
  cyl(p,charcoal,0,.277,0,.054,.025);
  for(const d of [-1,1])box(p,zinc,d*.035,.274,0,.029,.029,.115);
}
function streetLight(g){
  cyl(g,hardware,0,6.36,0,.169,.17,16);
  cyl(g,hardware,0,7.14,0,.157,.139,16);
  tube(g,hardware,[[-.08,6.36,0],[-.59,6.73,0],[-1.59,7.53,0],[-2.37,7.83,0],[-2.98,7.91,0]],.057,12,10);
  rod(g,hardware,[-.04,7.16,0],[-1.41,7.38,0],.029);
  for(const [y,rise] of [[6.405,.077],[7.18,.022]]){
    box(g,iron,-.161,y,0,.08,.25,.211);
    rod(g,zinc,[-.173,y,0],[-.311,y+rise,0],.078,10,.061);
    for(const d of [-1,1])rod(g,zinc,[-.19,y+.086*d,0],[-.223,y+.086*d,0],.024,6);
  }
  rod(g,iron,[-2.555,7.866,0],[-2.806,7.906,0],.076,12,.091);
  const head=group(g,-3.12,7.90,0);
  head.rotation.z=-.045;
  ball(head,hardware,0,0,0,.466,.114,.198,18);
  box(head,hardware,0,-.039,0,.787,.095,.385,.046);
  box(head,mat(0xfff3c4,.14,.25),-.12,-.085,0,.515,.081,.332,.04);
  box(head,charcoal,.25,-.081,0,.158,.019,.319);
  // The photocell stands proud of the casting. Fins follow its curve.
  cyl(head,iron,.166,.106,0,.069,.047);
  cyl(head,0x547684,.166,.147,0,.057,.067);
  cyl(head,zinc,.166,.18,0,.059,.014,12,.05);
  for(let j=-4;j<=4;j++){
    const x=j*.037-.089;
    box(head,zinc,x,.069+.053*Math.sqrt(1-(x/.332)**2),0,.014,.038,.222);
  }
  for(const d of [-1,1]){
    box(head,iron,0,-.025,d*.192,.71,.017,.016);
    for(const x of [-.253,.26])box(head,zinc,x,-.031,d*.196,.057,.074,.024);
    box(head,iron,-.12,-.1,d*.159,.512,.028,.017);
  }
  for(let j=-3;j<=3;j++)box(head,0xdccf9e,-.12+j*.064,-.124,0,.008,.008,.264);
}
function transformer(g){
  const tank=group(g,.405,8.27,0);
  const grey=mat(0xb7c3b9,.47,.31);
  for(const y of [-.29,.26])box(tank,hardware,-.261,y,0,.232,.112,.151);
  cyl(tank,grey,0,0,0,.277,.802,20);
  for(let y of [-.38,.385])cyl(tank,hardware,0,y,0,.293,.048,22);
  cyl(tank,grey,0,.427,0,.302,.07,22,.211);
  // Rolled lid, pressure relief plug, lifting eyes and cooling fins.
  cyl(tank,iron,0,.407,0,.296,.014,22);
  cyl(tank,grey,0,.465,0,.191,.022,20);
  cyl(tank,hardware,0,.49,-.096,.049,.047,8);
  cyl(tank,zinc,0,.522,-.096,.055,.026,6);
  for(const d of [-1,1]){
    ring(tank,grey,d*.218,.45,0,.054,.013,12,5);
    for(const a of [.42,.94,2.22,2.72]){
      const lug=group(tank,0,.371,0,d*a);
      box(lug,hardware,0,0,.279,.054,.109,.044);
      cyl(lug,zinc,0,.065,.263,.021,.038,6);
    }
  }
  for(let j=-3;j<=3;j++){
    const a=j*.185;
    const fin=group(tank,0,-.089,0,half+a);
    box(fin,grey,0,0,.294,.017,.451,.087);
  }
  bushing(tank,0,.449,.125,.74);
  for(let z of [-.16,.16])rod(tank,0x3e4744,[.2,.20,z],[.322,.20,z],.045);
  tube(tank,charcoal,[[0,.65,.12],[.19,1,.11],[.47,1.06,.08],[.52,.59,0],[.52,-.04,.12],[.39,-.32,.16],[.31,.2,.16]],.014,19);
  tube(tank,charcoal,[[.30,.20,-.16],[.32,-.51,-.15],[.03,-.8,-.11],[-.46,-.69,-.16],[-.52,-.15,-.22]],.02,17);
  rod(tank,charcoal,[0,.63,.125],[.58,2.65,0],.014);
  // Terminate both loose jumper ends. The high lead follows the old
  // diagonal through the cutout and lands on the outer conductor.
  rod(tank,charcoal,[.58,2.65,0],[.785,2.65,.18],.014);
  rod(tank,charcoal,[-.52,-.15,-.22],[-.472,-.235,-.109],.02);
  const cutout=group(tank,.348,1.842,.05);
  cutout.rotation.set(-.059,0,-.28);
  rod(tank,hardware,[-.416,1.652,.084],[.353,1.842,.051],.032,8);
  cyl(cutout,glass,0,0,0,.055,.404,10);
  for(let i=-2;i<=2;i++)cyl(cutout,glass,0,i*.059,0,.09,.028,10,.068);
  for(const d of [-1,1])box(cutout,iron,.062,d*.202,0,.207,.059,.083);
  cyl(cutout,zinc,.134,0,0,.027,.418,8);
  ring(cutout,hardware,.174,.195,0,.039,.01,10,4);
  rating??=mat(0xffffff,.57,.05,{map:tex(128,128,(g,w,h)=>{
    g.fillStyle='#f6e49c';g.fillRect(0,0,w,h);
    g.fillStyle='#352f34';g.font='bold 70px Arial';g.textAlign='center';g.fillText('25',64,72);
    g.fillRect(12,82,104,3);g.font='bold 28px Arial';g.fillText('kVA',64,114);
  })});
  box(tank,iron,0,.112,.266,.17,.184,.022);
  flat(tank,rating,0,.112,.28,.145,.159,false);
}
function pole(p,x,z,id,options){
  const g=group(p,x,0,z,0,'Utility pole');
  const r=rng(419+id*57);
  const timberC=wood.clone();
  timberC.color.set([0x956441,0x9d6b43,0x855f44,0x98603d,0x945b32][id%5]);
  shaft(g,timberC,5.54,.19,11.08,16,.133);
  cyl(g,0x715241,0,.197,0,.191,.41,16,.186);
  shade(g,0,.004,0,1.43,1.48,.65);
  for(let i=0;i<13;i++){
    const a=r()*TAU,d=.183-r()*.002;
    const y0=r.range(.2,1.7),y1=r.range(2.2,4.3);
    rod(g,i%2?0x835532:0x9b6b4c,[Math.sin(a)*(d-.0038*y0),y0,Math.cos(a)*(d-.0038*y0)],[Math.sin(a)*(d-.004*y1),y1,Math.cos(a)*(d-.004*y1)],.006,3);
  }
  box(g,timberC,0,10.57,.181,2.78,.152,.135);
  box(g,iron,0,10.57,.252,.274,.118,.021);
  box(g,iron,0,9.785,.147,.159,.207,.059);
  for(const y of [9.75,9.822])cyl(g,zinc,0,y,.181,.028,.032,6).rotation.x=half;
  for(const dir of [-1,1]){
    beam(g,hardware,[0,9.79,.16],[dir*.91,10.53,.16],.046,.039);
    for(const x of [dir*1.19,dir*.48]){
      bushing(g,x,10.647,.18);
      cyl(g,hardware,x,10.479,.18,.044,.05,6);
    }
    cyl(g,zinc,dir*.089,10.57,.261,.027,.024,6).rotation.x=half;
    box(g,iron,dir*.91,10.55,.242,.114,.099,.02);
    cyl(g,hardware,dir*.91,10.55,.257,.037,.025,6).rotation.x=half;
  }
  bushing(g,0,11.08,0);
  for(let y of [7.83,8.04,9.32,10.55])cyl(g,hardware,0,y,0,.161,.067,14);
  for(const y of [7.76,7.99,9.29]){
    rod(g,charcoal,[-.228,y,0],[.16,y,0],.037);
    rod(g,iron,[-.18,y,0],[-.243,y,0],.053,8);
    for(const d of [-1,1])rod(g,glass,[-.22+d*.025,y,0],[-.22+d*.044,y,0],.072,10);
  }
  if(options.light)streetLight(g);
  if(options.tank)transformer(g);
  plate(group(g,0,0,0,-half),id,1.86,.19,.087,.306);
  if(options.service){
    rod(g,hardware,[.08,4,.15],[.11,.06,.15],.024);
    for(const h of [.74,1.76,3.44])cyl(g,hardware,0,h,0,.19,.032,18);
    box(g,0x656565,.068,4,.143,.139,.36,.123,.025);
    box(g,iron,.068,4,.205,.117,.309,.018);
    box(g,zinc,.068,4,.216,.102,.262,.014);
    for(let i=0;i<4;i++)box(g,iron,.068,3.925+i*.029,.224,.077,.013,.012);
    tube(g,charcoal,[[.06,4,.16],[.08,4.42,.2],[.04,6.23,.165],[-.12,7.94,.145]],.021,12);
    ring(g,charcoal,0,7.64,.174,.308,.029,22);
  }
  return g;
}
// A lower pair of wires turns the corner here. Land each wire on the
// centre of a separate glass insulator below the main span.
const armTop=.0775,capHeight=armTop+.277,armWidth=1.05;
function crossarm(g,h){
  box(g,wood,0,h,0,2.56,armTop*2,.165);
  box(g,iron,0,h,.092,.496,.121,.031);
  for(const side of [-1,1]){
    bushing(g,side*armWidth,h+armTop,0);
    cyl(g,hardware,side*armWidth,h-.095,0,.044,.057,6);
    cyl(g,zinc,side*.192,h,.118,.028,.029,6).rotation.x=half;
    box(g,iron,side*.847,h,.085,.098,.106,.019);
    beam(g,hardware,[0,h-.593,.092],[side*.847,h,.092],.039,.03);
    cyl(g,hardware,side*.847,h,.12,.031,.026,6).rotation.x=half;
  }
  cyl(g,hardware,0,h-.575,0,.147,.062,16);
}
function span(p,x,a,b){
  const k=Math.abs(b-a)/20;
  for(const [dx,y,f,r] of [[-1.19,10.92,.68,.012],[1.19,10.92,.72,.013],[0,11.36,.63,.012],[-.22,9.29,.58,.016]]){
    const dz=Math.abs(dx)>1?.18:0;
    sag(p,[x+dx,y,a+dz],[x+dx,y,b+dz],k*f,r);
  }
}
export function prepareUtilities(scene,map){
  const p=group(scene,0,G,0,0,'Overhead utilities');
  const x=4.81,zs=[-39.6,-20.76,-2.21,19.39,39.21];
  const junction=9.85;
  for(let i=0;i<zs.length;i++){
    const z=zs[i];
    const upright=pole(p,x,z,i,{tank:i===1||i===3,light:i!==2,service:i===2||i===4});
    if(i===0||i===4)crossarm(group(upright,0,0,0,half),junction);
    food(upright,'pole',{id:i}).blocks.push(map.disk(p,x,z,.19));
    if(i)span(p,x,zs[i-1],z);
  }
  for(const [i,z] of [[0,-37.39],[1,-15.4],[2,2.61],[3,22.61]]){
    const a=[x,8.04,zs[i]],b=[[16.02,15.267,16.02,15.337][i],4.68,z];
    sag(p,a,b,1.08,.014);
  }
  // Reserve the original draw group now to keep saved bite ids stable.
  // Wait for the same height field the player walks on before placing
  // the four end posts. The street and valley are built in parallel.
  return function fitUtilities({land}){
    const grade=(x,z)=>{
      if(Math.abs(x)<map.halfX)return -.018; // grass strip below the sidewalk
      const u=x/fieldUnit,v=z/fieldUnit;
      return onEarth(u,land.altitude(u,v),v).y-G;
    };
    map.outskirtsGrade=(x,z)=>G+grade(x,z);
    let post=zs.length;
    for(const i of [0,4])for(const k of [-1,1]){
      const side=i===0?-1:1;
      let a=x,b=zs[i],rise=0,top=junction;
      for(const dist of [24,51,81]){
        const u=k*dist,z=dist<map.halfX?side*41:zs[i],y=grade(u,z);
        const far=group(p,u,y,z,k*half,'Telephone pole');
        food(far,'pole').blocks.push(map.disk(p,u,z,.16));
        // Bury the foot past the downhill edge of the cylinder. The
        // weathered boot, hardware and crossarm all move with the post.
        shaft(far,wood,5.18,.16,10.6,18,.11);
        cyl(far,0x73503a,0,.09,0,.164,.384,18,.162);
        cyl(far,hardware,0,7.96,0,.145,.061,16);
        plate(far,post++,1.78,.166,.099,.247);
        crossarm(far,10.05);
        const foot=shade(far,0,.005,0,1.28,1.28,.65);
        const dx=grade(u+.5,z)-grade(u-.5,z),dz=grade(u,z+.5)-grade(u,z-.5);
        foot.quaternion.setFromUnitVectors(V(0,0,1),V(k*dz,1,-k*dx).normalize());
        for(const d of [-armWidth,armWidth])
          sag(p,[a,rise+top+capHeight,b+d],[u,y+10.05+capHeight,z+d],.86,.014);
        sag(p,[a,rise+7.96,b],[u,y+7.96,z],1.13,.023);
        a=u;b=z;rise=y;top=10.05;
      }
    }
    batch(p);
  };
}
