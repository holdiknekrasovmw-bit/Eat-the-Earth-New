import * as T from 'three/webgpu';
import { group,Surface,V,mesh,box,cyl,ball,rod,tube,beam,ring,flat,mat,enamel,metal,shade,tex,rng,PI,half,TAU,mix,clamp,cache,tint, readPixels } from './lib.js';
import { G } from './plan.js';
import { batch,food } from './static.js';
import { timber } from './fence.js';

const get=cache(),steel=metal(0xbab6ac),iron=metal(0x696660),dark=mat(0x322e2a,.7,.42);
const signPaint=map=>mat(0xffffff,.55,.095,{map});
// Only the perimeter of the sign is bare metal. The artwork itself closes
// each printed side, so there is no second face immediately behind the ink.
// Each ring consists of counterclockwise XY points and a depth.
function foldedRim(parent,rings){
  const sheet=new Surface();
  for(let j=1;j<rings.length;j++){
    const [back,z0]=rings[j-1],[front,z1]=rings[j];
    for(let i=0;i<back.length;i++){
      const k=(i+1)%back.length;
      sheet.quad(sheet.vert(...back[i],z0),sheet.vert(...back[k],z0),
                 sheet.vert(...front[k],z1),sheet.vert(...front[i],z1));
    }
  }
  return mesh(parent,sheet.geometry(),steel);
}
export function streetBlade(p,name,suffix,y,angle,width){
  const label=get(name,()=>signPaint(tex(768,144,(g,w,h)=>{
    g.fillStyle='#0b7657';g.fillRect(0,0,w,h);
    g.strokeStyle='#fffceb';g.lineWidth=5;g.beginPath();g.roundRect(7,7,w-14,h-14,15);g.stroke();
    g.fillStyle='#fffdec';g.textAlign='left';g.font='bold 114px Arial';
    g.fillText(name,31,111,w-193);
    g.font='bold 82px Arial';g.textAlign='right';g.fillText(suffix,w-29,106,135);
  })));
  const b=group(p,0,y,0,angle);
  const rectangle=(x,y)=>[[-x,-y],[x,-y],[x,y],[-x,y]];
  const edge=rectangle(width/2+.004,.1275),ink=rectangle(width/2,.1225);
  foldedRim(b,[[ink,-.014],[edge,-.009],[edge,.009],[ink,.014]]);
  for(const d of [-1,1]){
    const f=flat(b,label,0,0,d*.014,width,.245,false);
    f.rotation.y=d>0?0:PI;f.castShadow=true;
  }
  box(b,iron,0,-.14,0,.17,.028,.038);
}
function stopPole(scene,map,side){
  const north=side<0;
  const p=group(scene,-side*4.72,G,side*38.42,north?-.028:PI+.025,'Street signs');
  const stop=get('stop',()=>signPaint(tex(512,512,(g,w,h)=>{
    g.fillStyle='#e71c20';g.fillRect(0,0,w,h);
    g.translate(w/2,h/2);g.beginPath();
    for(let i=0;i<8;i++){
      const a=i*PI/4+PI/8;g.lineTo(Math.cos(a)*241,Math.sin(a)*241);
    }
    g.closePath();g.lineWidth=12;g.strokeStyle='#fffced';g.stroke();
    g.fillStyle='#fffdf4';g.font='bold 171px Arial';g.textAlign='center';g.fillText('STOP',0,60,389);
  })));
  cyl(p,steel,0,1.425,0,.039,2.93,12);
  cyl(p,steel,0,.058,0,.064,.208,12,.046);
  for(let y=.26;y<2.12;y+=.083)cyl(p,dark,0,y,.039,.0068,.003,7).rotation.x=half;
  const octagon=r=>Array.from({length:8},(_,i)=>{
    const a=i*PI/4+PI/8;
    return [r*Math.cos(a),r*Math.sin(a)];
  });
  const edge=octagon(.456);
  foldedRim(p,[[edge,.038],[edge,.071],[octagon(.453),.074]]).position.y=2.48;
  mesh(p,new T.CircleGeometry(.456,8,PI/8),steel,0,2.48,.038).rotation.y=PI;
  mesh(p,new T.CircleGeometry(.453,8,PI/8),stop,0,2.48,.074,false);
  for(const y of [-.28,.28]){
    cyl(p,steel,0,2.48+y,.077,.011,.009,6).rotation.x=half;
    box(p,iron,0,2.48+y,-.006,.45,.042,.043);
  }
  // The two sign plates share a short mounting stud across the gap.
  cyl(p,iron,0,3.173,0,.028,.051,12);
  streetBlade(p,'Sycamore','Ln',3.331,-half,1.4);
  streetBlade(p,north?'Briar':'Clover',north?'Ave':'St',3.033,0,north?1.14:1.22);
  shade(p,0,.004,0,.54,.51,.45);
  food(p,'sign',{north}).blocks.push(map.disk(p,0,0,.067));
  batch(p);
}
function stripe(p,x,z,w,d,angle=0){
  const paint=get('line',()=>{
    const map=tex(768,96,(g,w,h)=>{
      const r=rng(3413);
      g.fillStyle='#fff9dd';g.fillRect(0,0,w,h);
      const im=g.getImageData(0,0,w,h);
      for(let i=0;i<w*h;i++){
        const a=(i%w)/w,b=(i/w|0)/h;
        const opacity=Math.min(1,r()*.8+.47)*clamp(Math.min(a,1-a,b*.12,(1-b)*.12)*210,0,1);
        im.data[i*4+3]=225*opacity;
      }
      g.putImageData(im,0,0);
      g.globalCompositeOperation='destination-out';
      for(let j=0;j<2500;j++){
        const x=r()*w,y=r()*h;
        g.globalAlpha=r();g.fillRect(x,y,r()**3*3+1,r()**3*5+1);
      }
    },false,readPixels);
    return mat(0xffffff,.93,0,{map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  });
  const obj=flat(p,paint,x,.002,z,w,d);
  obj.name='Road paint';obj.rotation.z=angle;
}
export function signs(scene,map){
  for(const s of [-1,1]){
    stopPole(scene,map,s);
    stripe(scene,-s*1.97,s*38.92,3.62,.318);
    for(let i=-7;i<=7;i++){
      stripe(scene,i*7.9,46.51*s,3.5,.125);
    }
  }
}
function firePlug(parent,x,z,map,yellow){
  const p=group(parent,x,0,z,0,'Fire hydrant');
  const red=enamel(yellow?0xffb21c:0xeb2d19),lip=enamel(yellow?0xec9121:0xc82119),rim=mat(0x711e19,.48,.23);
  cyl(p,0x8f7561,0,.014,0,.207,.034,16,.188);
  cyl(p,lip,0,.095,0,.136,.16,20);
  cyl(p,red,0,.402,0,.131,.533,20,.134);
  for(let y of [.15,.19,.562,.652]){
    cyl(p,y===.19?lip:red,0,y,0,y===.562?.144:.169,.033,24);
    if(y!==.652)cyl(p,rim,0,y-.019,0,.146,.012,18);
  }
  ball(p,red,0,.655,0,.153,.143,.153,24);
  cyl(p,red,0,.791,0,.067,.04,12,.053);
  cyl(p,iron,0,.816,0,.041,.045,5);
  for(let i=0;i<8;i++){
    const x=.152*Math.sin(i*PI*.25),z=.152*Math.cos(i*PI*.25);
    for(const y of [.212,.68])cyl(p,lip,x,y,z,.014,.024,6);
  }
  for(const a of [0,half,-half]){
    const nozzle=group(p,0,.436,0,a);
    nozzle.scale.setScalar(a===0?1:.82);
    for(const [z,r,d,m,seg] of [[.127,.096,.153,red,18],[.177,.112,.021,lip,18],[.193,.102,.013,rim,18],[.223,.109,.057,red,14],[.252,.096,.024,lip,14],[.272,.049,.051,red,5]]){
      cyl(nozzle,m,0,0,z,r,d,seg).rotation.x=half;
    }
    const pts=[[.08,0,.233],[.107,-.175,.225],[.098,-.21,.16],[.058,-.134,.121]];
    tube(nozzle,iron,pts,.0046,12,4);
    for(let i=0;i<21;i++){
      const t=i/20,h=1.6*t*(1-t);
      const link=ring(nozzle,iron,.069+h*.089,-.134*t-h*.339,.233-t*.111+h*.058,.008,.0026,6,4);
      link.scale.y=1.5;link.rotation.y=i%2?.42:1.81;
    }
  }
  shade(p,0,.008,0,1.14,1.11,.57);
  food(p,'hydrant',{yellow}).blocks.push(map.disk(p,0,0,.236));
}
function mailbox(parent,q,map){
  const index=q.id,x=[-2.1,1.94,-3.89,1.56,-1.68,-3.7,1.99,-3.61][index],z=11.6;
  const p=group(parent,x,0,z,0,'Mailbox '+q.number);
  const paint=enamel([0x284e4c,0xfffaf0,0x205674,0xaf2327,0x41515b,0x294559,0xfaf4d7,0x247768][index]);
  const stand=timber([0xe9dec6,0xc78a52,0xfffaeb,0xba864f,0xdddad2,0xac744c,0xecdbb7,0xf4f2e3][index]);
  const inset=mat(0x554a3b,.75,.12);
  const plankHeight=index%2?1.16:1.22;
  box(p,stand,0,plankHeight*.5,-.232,.12,plankHeight,.12,.006);
  box(p,stand,0,.883,.012,.122,.113,.61,.004);
  beam(p,stand,[0,.559,-.215],[0,.834,.137],.086,.083);
  box(p,stand,0,.937,.103,.25,.036,.501,.006);
  box(p,stand,0,plankHeight,-.232,.147,.033,.147,.004);
  cyl(p,stand,0,plankHeight+.038,-.232,.104,.048,4,.017).rotation.y=PI*.25;
  for(const a of [-1,1])for(let y of [.89,.63])cyl(p,iron,.062*a,y,-.227,.013,.012,6).rotation.z=half;
  const post=group(p,0,.952,.104);
  const shell=get('mailbox shell',()=>{
    const s=new T.Shape();
    s.moveTo(-.131,0);s.lineTo(.131,0);s.lineTo(.131,.162);
    s.absarc(0,.162,.131,0,PI,false);s.lineTo(-.131,0);
    return new T.ExtrudeGeometry(s,{depth:.529,bevelEnabled:true,bevelSegments:2,curveSegments:10,bevelSize:.004,bevelThickness:.004});
  });
  mesh(post,shell,paint,0,0,-.264);
  for(const [z,v,m] of [[.27,1.011,dark],[.281,1,paint],[-.271,1.011,paint]]){
    const face=mesh(post,shell,m,0,0,z);
    face.scale.set(v,v,.013);
  }
  const tab=enamel(0xdd2816);
  box(post,tab,0,.297,.277,.043,.024,.058,.008);
  box(post,steel,0,.273,.294,.038,.038,.008,.003);
  for(let j=-1;j<=1;j+=2)cyl(post,steel,j*.132,.03,.254,.013,.019,14).rotation.z=half;
  const flag=group(post,.149,.119,-.03);
  const up=[1,4,6].includes(index);
  flag.rotation.x=up?0:half;
  box(flag,tab,0,.129,0,.014,.278,.034,.005);
  box(flag,tab,0,.234,.045,.016,.079,.107,.005);
  cyl(flag,tab,0,0,0,.027,.025,15).rotation.z=half;
  cyl(flag,steel,.016,0,0,.011,.009,10).rotation.z=half;
  const label=get('mail '+q.number,()=>signPaint(tex(192,96,(g,w,h)=>{
    g.fillStyle='#1d3741';g.fillRect(0,0,w,h);
    g.strokeStyle='#f9e8bb';g.lineWidth=5;g.strokeRect(4,4,w-8,h-8);
    g.fillStyle='#fffce1';g.font='bold 82px Arial';g.textAlign='center';g.fillText(String(q.number),w/2,77);
  })));
  const tag=flat(post,label,0,.128,.29,.17,.085,false);
  tag.scale.x*=q.mirror?-1:1;
  box(post,inset,0,.032,.291,.182,.014,.01,.005);
  shade(p,0,.005,-.222,.81,.82,.49);
  food(p,'mailbox',{index,number:q.number}).blocks.push(map.disk(p,0,-.224,.113));
  return p;
}
function catchBasin(parent,x){
  // Slotted ductile-iron grate seated in the concrete gutter.
  const g=group(parent,x,-G,12.291,0,'Storm drain');
  food(g,'detail',{flavor:'forest'});
  const rusty=mat(0x4d403a,.67,.51),base=mat(0x261e1e,.87,.2);
  box(g,base,0,.003,0,.84,.014,.312).castShadow=false;
  for(let i=-1;i<=1;i++){
    box(g,rusty,i*.395,.013,0,i?.043:.027,.028,.315,.004).castShadow=false;
  }
  for(let k=-1;k<=1;k+=2){
    box(g,rusty,0,.015,k*.142,.84,.024,.026,.005);
    box(g,iron,0,.019,k*.135,.84,.02,.006);
    for(let j of [-.389,.389])cyl(g,iron,j,.027,k*.121,.012,.006,6);
  }
  for(let i=-8;i<=8;i++){
    if(i===0)continue;
    box(g,rusty,i*.043,.014,0,.021,.019,.273,.004);
  }
  box(g,base,0,.067,-.187,.718,.091,.018);
  box(g,rusty,0,.122,-.209,.791,.033,.069,.006);
  for(const d of [-1,1])box(g,rusty,d*.19,.063,-.169,.022,.086,.026);
}
export function curbside(p,q,map){
  const post=mailbox(p,q,map);
  if([0,2,5,7].includes(q.id))firePlug(p,[0,0,1.82,0,0,-7.42,0,1.62][q.id],11.31,map,q.id===2);
  if([0,1,3,4,6,7].includes(q.id))catchBasin(p,[.3,-3.35,0,-6.09,-1.81,0,-7.43,.4][q.id]);
  return post;
}
