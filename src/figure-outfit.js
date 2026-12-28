import * as T from 'three/webgpu';
import {overalls,pocket,waistband,denimLeg,khakiPocket,skirt} from './figure-workwear.js';
import {fade,TAU,V} from './lib.js';
import {group,shape,sides,stitch,dark,lit,tailorBend,soften,part} from './figure-mesh.js';
import {spin} from './figure-deform.js';
import {elbow} from './figure-elbow.js';
import {armWidth,wristRadius} from './neighbors.js';
import {seamGuide,collar,buttonAt,panel,lay} from './figure-tailor.js';
import {trainers} from './trainers.js';

const canvas=0xffeed2;
// Dye motifs on the clothing surface, including the edges and the back.
// This keeps stripes and hems flush through a turn or a step.
function cloth(g,dye,rows,decorate,n=38){
  const surface=shape(g,dye,rows,n,(v,t,x,z,i)=>{
    if(decorate)decorate(v,t,x,z,i);
    t.multiplyScalar(1-.13*fade(.72,1,Math.abs(x))-.08*fade(-.4,-1,z));
  });
  return seamGuide(surface,n);
}
function neck(g,c,sections){
  part(shape(g,c.skin,soften(sections,11),42,(p,t,x,z)=>{
    // Soft shade below the line of the jaw.
    const under=fade(c.eye-c.waist-195,c.eye-c.waist-68,p.y);
    t.multiplyScalar(1-under*.151-.081*fade(0,-1,z));
  }),'neck');
}
function polo(g,c){
  const {shirt,edge,trim,stripe}=c;
  neck(g,c,[[375,169,137,5],[476,152,139,6,0,.91,.75],[534,133,116,9,0,.92,.71],[620,130,119,12],[682,120,113,16]]);
  const front=cloth(g,shirt,soften([
    [-87,217,174,25,0,.93,.58],[-64,284,220,37,0,.9,.74],[-26,332,254,42,0,.9,.92],
    [18,352,278,56,0,.93],[88,361,288,59],[138,355,282,58],[176,351,271,55],
    [202,347,263,51],[202.5,347,263,51],[225,344,256,48],[225.5,344,256,48],
    [237,342,253,46],[237.5,342,253,46],[255,339,246,42],[255.5,339,246,42],
    [320,333,225,30],[371,331,200,15],[405,318,186,3],[439,276,168,3],[459,229,161,6],
    [478,171,147,12],[484,143,131,11]],22),(v,t,x,z,i)=>{
      if(v.y>=202.5&&v.y<=225)t.set(stripe);
      if(v.y>=237.5&&v.y<=255)t.set(trim);
      v.y+=z*32*fade(-30,156,v.y)*fade(424,257,v.y)+x*x*25*fade(146,-56,v.y);
      const fold=fade(.464,.867,Math.abs(x))*fade(251,26,v.y)*Math.sin(v.y*.074+12*x+.18*Math.sin(17*x));
      v.z+=z*6*fold;v.x+=x*5*fold;t.multiplyScalar(1+.109*fold);
      t.multiplyScalar(1-.3*fade(331,455,v.y)*fade(.71,.93,Math.abs(x)));
    },84);
  collar(g,c,front);
}
function tennis(g,c){
  const {shirt,trim}=c;
  neck(g,c,[[230,104,88,9],[306,65,64,-4,0,.95,.75],[368,46,48,-2,0,.92,.94],
    [444,46,46,-1,0,.92,.88],[496,53,53,0,0,.94,.81],[550,62,64,1,0,.94,.73]]);
  const front=cloth(g,shirt,soften([[28,120,91,1],[72,114,88,2],[106,114,96,3],[148,130,108,9],
    [199,150,129,20],[222,156,129,17],[248,161,112,7],[276,167,97,1],
    [304,151,87,0],[319,118,79],[329,73,72],[333,53,57]],12),(v,t,x,z)=>{
      const fold=fade(218,67,v.y)*Math.cos(Math.atan2(x,z)*12);
      v.z+=fold*z*1.91;t.multiplyScalar(1+.051*fold);
    },60);
  collar(g,c,front);
  for(const s of sides){
    const path=[[143,197],[133,232],[127,274],[127,303],[124,315]].map(([x,y])=>[x*s,y]);
    lay(g,trim,front,path,6.4,2);
    lay(g,dark(c.edge,.955),front,[[s*68,89],[s*82,154],[s*105,203],[s*133,231]],1.24,1);
  }
}
function overall(g,c){
  const {shirt,edge,trim,pants}=c;
  neck(g,c,[[355,80,67,8],[446,68,62,21,0,.9,.72],
    [547,41,49,40,0,.92,.88],[621,45,51,46,0,.91,.81],[712,57,62,52]]);
  const front=cloth(g,shirt,soften([[-45,132,97,-7],[45,143,108,-4],[84,151,96,-4,0,.86,.82],
    [96,152,94,1],[126,151,98,2],[194,144,99,7],[324,172,117,8],
    [395,189,117,10],[434,184,103,7],[463,154,103,9],[482,99,86,6],[498,63,63,9]],14),(v,t,x,z)=>{
      if(z>0&&v.y<62)t.set(c.pants);
      const fold=fade(.42,.961,Math.abs(x))*fade(388,121,v.y)*Math.sin(v.y*.094+9*x);
      v.x+=fold*4.2*x;v.z+=z*5*fold;
      t.multiplyScalar(1+.119*fold);
    },54);
  collar(g,c,front);
  overalls(g,c,front);
}
function cardigan(g,c){
  const {shirt,edge,trim,stripe}=c;
  neck(g,c,[[271,132,112],[367,88,88,13,0,1,.91],[449,67,66,11,0,1,.87],[520,79,75,13,0,1,.75],[579,91,86,17,0,1,.71]]);
  const front=cloth(g,shirt,soften([[-88,267,195,3,0,.96,.75],[-78,275,203,2],[-51,270,204,4],[-49,269,203,5],[-18,254,197,6],
    [84,224,171,5],[133,202,155,9],[213,196,160,20],[267,198,159,22],
    [292,197,145,11],[342,182,124,6],[373,148,111,1],[391,94,88,10]],16),(v,t,x,z,i)=>{
      v.y+=30*fade(97,-80,v.y)*Math.exp(-Math.abs(x)*8)*Math.max(0,z);
      if(v.y<=-50){
        const rib=Math.sin(62*Math.atan2(x,z));
        t.set(lit(shirt,.154)).multiplyScalar(.966+.141*rib);
        v.z+=z*rib*.94;
      }
      t.multiplyScalar(1-.196*fade(315,367,v.y)*fade(.48,.89,Math.abs(x)));
    },184);
  collar(g,c,front);
  for(const s of sides){
    pocket(g,c,s,front);
    lay(g,lit(shirt,.14),front,[[0,306],[s*78,338],[s*115,362]],10.9,4);
  }
  const flap=(x,y)=>front(x,y)+10;
  panel(g,lit(shirt,.091),(u,v,t)=>{
    const y=-44+360*v,x=(2*u-1)*21;
    t.multiplyScalar(.953+.078*Math.sin(TAU*31*v));
    return [x,y,flap(x,y)];
  },{nu:9,nv:98,depth:11});
  for(const y of [24,121,205,281])buttonAt(g,trim,flap,0,y,16,3);
}

export function dress(parent,c,waist){
  const g=group(parent);
  ({hal:polo,nia:tennis,mack:overall,dot:cardigan})[c.id](g,c);
  const top=stitch(parent,'Top',c.id==='dot'?'knit':'cloth');
  const fit=tailorBend(top.geometry,parent,waist,0,95,88);
  const {position,normal}=top.geometry.attributes;
  const [lo,hi]=top.userData.parts.get('neck')[0];
  const start=c.shoulderY+(c.id==='hal'?87:60),end=c.eye-c.waist-78;
  const rings=[];
  for(let i=lo;i<hi;i++){
    const y=position.getY(i);
    const v=T.MathUtils.clamp((y-start)/(end-start),0,1);
    if(!v)continue;
    rings.push([i,V().fromBufferAttribute(position,i),V().fromBufferAttribute(normal,i),
      v*v*(3-2*v),6*v*(1-v)/(end-start)]);
  }
  const dir=V();
  return bend=>{
    fit();
    // Ease into the skull pivot from a fixed collar. Transform the
    // normals with the slope of the curved neck, including in profile.
    for(const [i,p,n,w,s] of rings){
      position.setXYZ(i,p.x+w*bend.x,p.y+w*bend.y,p.z+w*bend.z);
      dir.set(n.x,(n.y-s*(bend.x*n.x+bend.z*n.z))/(1+s*bend.y),n.z).normalize();
      normal.setXYZ(i,dir.x,dir.y,dir.z);
    }
  };
}
export function pelvis(parent,c){
  const g=group(parent);
  if(c.id==='hal'){
    const khaki=cloth(g,c.pants,[[-206,129,110,-18],[-178,236,151,-13,0,.84,.8],[-141,289,181,-11,0,.83,.93],
      [-87,298,203,-5,0,.78],[-34,296,199,-5,0,.8],[26,275,178,-9,0,.85,.67]],null,48);
    waistband(g,c,khaki);
  }else if(c.id==='mack'){
    cloth(g,c.pants,[[-125,102,107,-12],[-99,157,128,-12,0,.81,.74],[-79,185,143,-8,0,.79,.91],
      [-19,192,144,-4,0,.78],[27,173,139,-5,0,.8],[60,155,124,0]]);
    const guide=cloth(g,0x334359,[[-2,181,147,-6,0,.84,.726],[6,185,151,-6,0,.84],[45,173,145,-5,0,.82],[51,158,123,2]],null,52);
    waistband(g,c,guide);
  }else skirt(g,c,cloth);
  const fabric=stitch(g,'Waist');
  if(c.id!=='dot'&&c.id!=='nia')return ()=>{};
  const positions=fabric.geometry.attributes.position,original=positions.array.slice();
  let old;
  return (sway,step,load)=>{
    if(sway===0&&old===0&&load===0)return;
    old=load+sway;
    for(let i=0;i<positions.count;i++){
      const j=i*3;
      const hem=fade(31,c.id==='dot'?-320:-211,original[j+1]);
      const x=original[j],z=original[j+2],fold=fade(-60,170,z)*step*x;
      positions.setX(i,x+sway*hem*17);
      positions.setY(i,original[j+1]+hem*(7*load+fold*.039+2.8*sway));
      positions.setZ(i,z+hem*(sway*x*.13+load*12+fold*.141));
    }
    positions.needsUpdate=true;
  };
}
// Both arm segments share one continuous skin surface. Fabric is fitted
// to that arm, with the sleeve length specific to each neighbor.
export function sleeve(a,b,c,s){
  const h=c.upper,d=h+c.lower,id=c.id;
  const width=armWidth(c);
  const core=group(a);core.scale.set(width,1,width);
  const knit=id==='dot',slim=id==='nia',hal=id==='hal';
  const count=s<0?48:36;
  // The styloid, forearm muscles and elbow have different profiles.
  // Preserve a round seam at the heel of the moving grip.
  // Two broad profiles give the forearm a single sweep of light from
  // wrist to elbow. Short interpolated rings here form transverse bands.
  const grip=s<0?wristRadius:31*c.mitt/width;
  const heel=[[-d-23,grip*.52,grip*.55],[-d-13,grip*.85,grip*.85],[-d-6,grip*.97,grip*.97]];
  const hingeWidth=hal?43:slim?36:38;
  const fore=hal?48.4:slim?42:47;
  const bicep=hal?55:slim?45:51;
  const start=slim?48:knit?-d+49:-141;
  const belly=c.lower*.676,steps=Math.ceil(c.lower/7.1);
  const swell=w=>fade(0,belly,w);
  const taper=w=>fade(belly,c.lower,w);
  for(let i=0;i<steps;i++){
    const w=i/steps*c.lower;
    const styloid=s<0?.72*fade(0,31,w)*fade(97,31,w):0;
    const r=(peak,end)=>grip+(peak-grip)*swell(w)+(end-peak)*taper(w)+styloid;
    heel.push([-d+w,r(fore,hingeWidth*1.006),r(fore*1.02,hingeWidth*.969)]);
  }
  const sections=[[-h-4,hingeWidth*1.006,hingeWidth*.97],[-h,hingeWidth*1.006,hingeWidth*.969],
    [-h+4,hingeWidth*1.004,hingeWidth*.966],[-h+9,hingeWidth*1.002,hingeWidth*.964],
    [-h+19,hingeWidth,hingeWidth*.966],[-h+33,hingeWidth*1.007,hingeWidth*.996],[-h+57,bicep*.851,bicep*.906],
    [-h+90,bicep*.943,bicep],[-h+119,bicep*.984,bicep*1.04],
    [-141,bicep,bicep*1.08],[-101,bicep*.96,bicep*1.07],[-69,50,54],[-37,55,58],
    [-12,56,58],[9,52,54],[24,44,48],[37,31,35],[45,14,16],[47,3,5]];
  part(shape(core,c.skin,heel.concat(soften(sections,8)).filter(row=>row[0]<=start),count,
    (p,t,x,z)=>{
      const w=d+p.y;
      const line=fade(7,39,w),ulna=fade(-.15,-.85,x*s);
      const muscle=swell(w)*(1-taper(w));
      p.x+=s*line*(1.8*muscle+1.3*fade(-h-24,-h+45,p.y));
      p.z+=2.7*line*muscle;
      let falloff;
      if(slim)falloff=(1-.173*fade(-138,-21,p.y)*ulna)*(1-.18*fade(26,42,w)*fade(108,81,w));
      else if(knit)falloff=1-.226*fade(8,32,w);
      else falloff=1-.408*fade(-260,-191,p.y);
      t.multiplyScalar((1-.112*line*ulna)*falloff*(1+.049*muscle*z));
    }),'wrist');
  if(id==='hal'){
    cloth(a,c.shirt,soften([[-184,86,95],[-169,105,119],[-135,111,126],[-86,113,127],[-38,110,123],
      [-9,105,117],[10,97,109],[28,82,99],[49,61,81],[63,41,57],[72,25,34],[76,3,9]],9),
      (v,t,x,z)=>{
        v.x-=s*fade(-64,79,v.y)*42;
        const fold=fade(-22,-146,v.y)*Math.sin(9*x+3*z+.035*v.y);
        v.x+=3*x*fold;v.z+=2.7*z*fold;v.y+=x*s*7;
        t.multiplyScalar(.94+.06*z+.053*fold);
      },56);
    // The turned edge continues a short way inside each cuff. Its
    // inner face shades the arm under the fabric and avoids a flat cap.
    cloth(a,lit(c.shirt,.026),[[-174,81,86,0,0,1,.34],[-190,92,96,0,0,1,.43],
      [-199,99,105,0,0,1,.53],[-203,106,113,0,0,1,.68],[-203,110,118,0,0,1,.87],
      [-201,114,122],[-197,117,125],[-190,118,126],[-164,118,129],
      [-159,117,128],[-156,115,125],[-155,111,122]],(v,t,x,z)=>{
        v.y+=5*s*x+2.8*z;v.z+=1.6*z*x;
        t.multiplyScalar(.956+.044*z);
      },56);
  }else if(id==='nia'){
    cloth(core,c.trim,[[-d+41,29,29,0,0,1,.47],[-d+31,34,35,0,0,1,.68],
      [-d+30,38,39],[-d+31,40,41],[-d+35,42,43],[-d+43,43,44],
      [-d+44,43.3,44.3],[-d+54,44.6,45.6],[-d+55,44.7,45.7],
      [-d+78,47,49],[-d+84,46,48],[-d+87,43,45],[-d+88,39,41],
      [-d+84,33,34,0,0,1,.63]],(v,t,x,z,i)=>{
        const rib=Math.cos(31*Math.atan2(x,z));
        if(i===6||i===7)t.set(c.stripe);
        t.multiplyScalar(.979+.047*rib);
        v.x+=x*.42*rib;v.z+=z*.37*rib;
      },96);
  }else if(id==='mack'){
    cloth(core,c.shirt,soften([[-196,62,68],[-180,75,81],[-133,77,82],[-51,73,84],
      [-25,71,82],[7,68,78],[27,57,67],[47,40,49],[56,25,32],[61,7,15]],8),
      (v,t,x,z)=>{
        v.x-=s*fade(-34,59,v.y)*24;
        const fold=fade(-22,-146,v.y)*Math.sin(9*x+7*z+.058*v.y);
        v.x+=2.8*x*fold;v.z+=3.9*z*fold;v.y+=x*s*6;
        t.multiplyScalar(.971+.091*fold);
      },48);
    cloth(core,lit(c.shirt,.043),[[-191,44,48,0,0,1,.32],[-207,52,57,0,0,1,.44],
      [-214,59,65,0,0,1,.57],[-217,70,75,0,0,1,.71],[-217,76,81,0,0,1,.91],
      [-214,81,85],[-209,84,87],[-199,84,88],[-162,85,89],
      [-156,84,87],[-152,80,84],[-151,76,79]],(v,t,x,z)=>{
        v.y+=6*s*x+2.4*z;
        t.multiplyScalar(.952+.046*z);
      },52);
  }else{
    const fabric=part(group(core),'knit');
    cloth(fabric,c.shirt,soften([[-d+31,49,51],[-d+49,64,68],[-d+62,71,72],
      [-d+100,73,74],[-d+143,75,75],[-h-68,76,77],[-h-43,74,74],[-h-20,73,72],
      [-h-8,73.7,72],[-h,73.6,72],[-h+8,73.6,72],[-h+20,73,73],[-h+41,74,76],
      [-h+67,77,79],[-151,78,81],[-81,78,82],[-23,78,83],[1,73,78],[19,63,69],
      [37,48,52],[49,27,41],[53,8,17]],8),(v,t,x,z)=>{
        const fold=Math.sin(7*x+1.6*z+.068*v.y)*fade(-39,-99,v.y)*fade(-h,-h+105,v.y);
        v.x+=x*fold*1.9-s*fade(-49,52,v.y)*27;
        v.z+=1.7*z*fold;t.multiplyScalar(.95+.052*z+.063*fold);
      },count);
    cloth(core,lit(c.shirt,.19),[[-d+24,28,29,0,0,1,.5],[-d+14,37,38,0,0,1,.63],
      [-d+11,46,49,0,0,1,.74],[-d+12,53,56],[-d+15,58,61],[-d+20,61,63],
      [-d+50,71,74],[-d+54,71,74],[-d+58,69,72],[-d+60,64,66]],(v,t,x,z)=>{
        const rib=Math.cos(33*Math.atan2(x,z));
        v.x+=.67*x*rib;v.z+=.67*z*rib;
        t.multiplyScalar(.948+.068*rib);
      },104);
  }
  const arm=stitch(a,'Sleeve',id==='dot'?'knit':'skin');
  const bend=elbow(arm,a,b,c,count);
  if(s>0)return bend;
  const {position,normal}=arm.geometry.attributes;
  const end=position.array.slice(),dir=normal.array.slice();
  const rings=new Map();
  for(const [first,last] of arm.userData.parts.get('wrist')){
    for(let i=first;i<last;i++){
      const t=d+position.getY(i);
      if(t>48)continue;
      if(!rings.has(t))rings.set(t,[]);
      rings.get(t).push(i*3);
      if(t===0)V(position.getX(i),0,position.getZ(i)).normalize().toArray(dir,i*3);
    }
  }
  const inverse=new T.Quaternion(),aim=new T.Quaternion(),rot=new T.Quaternion();
  const axis=V(),joint=V(),offset=V();
  return wristAxis=>{
    bend();
    inverse.copy(a.quaternion).invert();
    axis.set(0,-1,0).applyQuaternion(b.quaternion).applyQuaternion(inverse);
    joint.copy(wristAxis).applyQuaternion(inverse);
    aim.setFromUnitVectors(axis,joint);
    offset.copy(axis).multiplyScalar(c.lower);offset.y+=c.lower;
    // Rotate just the skin around the wrist center. Neither the
    // sleeve cuff nor the elbow should follow the utensil.
    const lower=inverse.multiply(b.quaternion);
    for(const [t,indices] of rings){
      rot.identity().slerp(aim,fade(46,0,t)).multiply(lower);
      spin(rot,d,position.array,normal.array,end,dir,indices);
      for(const i of indices){
        position.array[i]+=offset.x;position.array[i+1]+=offset.y;position.array[i+2]+=offset.z;
      }
    }
  };
}

export function trousers(a,b,c,s,waist){
  const {thigh:h,shin,id,skin,pants,cuff}=c,d=h+shin;
  const leg=group(a);
  if(id==='hal'){
    shape(leg,skin,[[-d+4,49,53],[-d+65,57,63],[-d+118,65,73,-6],[-h-110,78,81,-8],
      [-h-69,79,80,-6],[-h-24,79,82],[-h,86,91,3],[-h+31,90,98],[-h+92,99,96],
      [-103,101,115],[-10,95,112]],30,(p,t)=>{t.multiplyScalar(.63+.37*fade(-218,-324,p.y))});
    const guide=cloth(leg,pants,[[-236,134,144,1,0,.87,.64],[-225,147,158,3,0,.85],
      [-144,154,170,4,0,.86],[-75,156,178,1,0,.84],[-35,148,168,1,0,.84],[13,132,136,-8]],null,34);
    cloth(leg,cuff,[[-246,126,142,1,0,.82,.52],[-240,154,163,1,0,.82],
      [-232,157,165,2,0,.82],[-180,158,170,2,0,.82],[-174,151,161,2,0,.82]],null,34);
    khakiPocket(leg,c,guide,s);
    const k=-d+117;
    cloth(leg,canvas,[[k-147,55,55],[k-102,63,70],[k-68,66,75],[k-48,69,77],
      [k-47,69,77],[k-30,69,77],[k-29,69,77],[k-21,69,77],[k-20,69,77],
      [k-13,69,77],[k-12,69,77],[k,68,77],[k+3,60,74]],(p,t,u,v,i)=>{
      if(i===4||i===5||i===8||i===9)t.set(c.shoe);
    });
  }else if(id==='mack'){
    denimLeg(leg,c,s,h,d,cloth,soften);
  }else{
    const width=id==='dot'?1.27:1;
    leg.scale.set(width,1,width);
    shape(leg,skin,[[-d-33,34,37,6],[-d-16,39,43],[-d+6,40,44],[-d+71,38,44,-9],
      [-d+117,42,48,-11],[-h-130,55,62,-14],[-h-105,57,66,-12],[-h-76,53,59,-11],
      [-h-44,48,54,-4],[-h-19,46,51,2],[-h-4,49,52,4],[-h+19,52,54,3],[-h+43,55,62],
      [-h+79,63,69,-8],[-150,81,94,-13],[-61,92,104,-8],[4,91,108,-4],[32,74,90]],30,
    (v,t,x,z)=>t.multiplyScalar((.57+.43*fade(-136,-h,v.y))*(1-.16*fade(-.2,-1,x*s))));
  }
  const piece=stitch(a,'Trousers',id==='nia'||id==='dot'?'skin':'cloth');
  const bend=tailorBend(piece.geometry,a,b,h,Math.min(89,h*.28));
  if(id!=='dot'&&id!=='nia')return bend;
  // Resolve the top of each leg inside the garment in pelvis space.
  // Keep the ankle planted and the knee free below the moving hem.
  const attr=piece.geometry.attributes.position;
  const start=attr.array.slice(),dot=id==='dot';
  const v=a.position.clone(),off=v.clone(),q=a.quaternion.clone(),inv=q.clone();
  return ()=>{
    attr.array.set(start);
    bend();
    inv.copy(waist.quaternion).invert();
    off.copy(a.position).sub(waist.position).applyQuaternion(inv);
    q.copy(inv).multiply(a.quaternion);
    inv.copy(q).invert();
    for(let i=0;i<attr.count;i++){
      v.fromBufferAttribute(attr,i).applyQuaternion(q).add(off);
      const k=fade(dot?-383:-322,dot?-336:-244,v.y);
      if(!k)continue;
      const u=fade(dot?-24:62,dot?-290:-218,v.y);
      const radiusX=dot?201+u*80:96+u*95;
      const radiusZ=dot?154+u*45:70+u*73;
      const boundary=Math.hypot(v.x/radiusX,v.z/radiusZ);
      if(boundary<=1)continue;
      const scale=1+k*(1/boundary-1);
      v.x*=scale;v.z*=scale;
      v.sub(off).applyQuaternion(inv);
      attr.setXYZ(i,v.x,v.y,v.z);
    }
  };
}
export function shoeModel(c){
  const {shoe}=trainers(c,true);
  const w=c.id==='hal'?1.66:c.id==='nia'?1.13:c.id==='mack'?1.42:1.12;
  shoe.scale.set(w*1000,c.ankle*12,-(c.id==='hal'?1240:1090));
  shoe.position.y=-c.ankle;
  shoe.castShadow=true;
  return shoe;
}
