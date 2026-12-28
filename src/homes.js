// Eight houses share a kit of trim profiles, window units and cladding, but have
// individual rooflines, porches, entry details, palettes and floor plans.
// +Z is the street. The local origin sits at grade under the front wall.
import {group,box,beam,sheet,quad,finish,masonry,clap,ridgeRoof,hipRoof,drain,half,PI} from './homes-forms.js';
import {plain,metal,randFrom} from './homes-surfaces.js';
import {windowUnit,doorway,garageDoor,vent,flue,service} from './homes-detail.js';
import {porch,flowerbox} from './homes-porch.js';
import {workshop} from './homes-workshop.js';
import {gardenEntry,backWindows,roofFittings} from './homes-rear.js';

import {food} from './static.js';
const cream=0xfff7e9;
const houses=[
  // Pacific blue Craftsman bungalow
  {wall:0x89bfe4,trim:cream,roof:0x536883,shutter:0x475e7a,door:0x225966,entry:'lite',garage:0xfff4df,cushion:0xe9795a,flower:0xff7f78,
   deck:.59,back:-9.02,eave:3.94,slope:.626,garageSlope:.478,
   portico:{left:-4.557,right:.149,depth:2.237,top:3.492,kind:'craft',gable:.531,truss:true,planks:true,sideRails:true}},
  // Butter yellow Cape Cod
  {wall:0xffd884,trim:cream,roof:0x506281,shutter:0x4d6581,door:0x316450,entry:'lite',garage:0xfff6e3,cushion:0x459394,flower:0xff7173,
   deck:.531,back:-9.113,eave:3.975,slope:.873,dormers:[-5.72,1.256],garageSlope:.602,
   portico:{left:-3.71,right:-.69,depth:1.826,top:3.526,kind:'round',gable:.613,pediment:0xfff5df}},
  // Sage two-storey, offset front gable
  {wall:0xa9cca5,trim:cream,roof:0x515f78,shutter:0x416379,door:0x355370,entry:'lite',garage:0xfff6e6,cushion:0xf57751,flower:0xf97061,
   deck:.664,back:-9.596,eave:6.36,slope:.594,wing:4.018,upstairs:true,garageSlope:.62,
   portico:{left:-3.625,right:2.417,depth:2.2,top:3.534,kind:'brace',porchRoof:0x596d88,sideRails:true,planks:true}},
  // Apricot ranch
  {wall:0xffbd8a,trim:cream,roof:0x586580,shutter:0x445573,door:0x2e5965,entry:'lite',garage:0xfff1db,cushion:0x53afb2,flower:0xffc052,
   deck:.504,back:-8.732,eave:3.965,slope:.498,hip:true,garageHip:true,garageSlope:.493,
   portico:{left:-3.895,right:2.418,depth:2.016,top:3.466,kind:'post',porchRoof:0x5d6d86}},
  // Dusty rose Georgian
  {wall:0xe6b0ac,trim:cream,roof:0x4b5c7a,shutter:0x435876,door:0x3d536d,entry:'solid',garage:0xfff6e3,cushion:0x42709a,flower:0xff6b74,
   deck:.556,back:-9.431,eave:6.48,slope:.6,hip:true,upstairs:true,garageSlope:.55,
   portico:{left:-3.755,right:-.645,depth:1.708,top:3.476,kind:'round',gable:.336,pediment:0xf9eedb}},
  // Sea-glass cottage
  {wall:0x81c8c1,trim:cream,roof:0x596d89,shutter:0x3e536d,door:0x344f6a,entry:'lite',garage:0xfff5df,cushion:0xffac49,flower:0xff7777,
   deck:.573,back:-9.381,eave:4.159,slope:.681,dormers:[-2.693],garageSlope:.478,garageHip:true,
   portico:{left:-7.143,right:2.283,depth:2.297,top:3.488,kind:'craft',sideRails:true,planks:true}},
  // Terra-cotta brick Cape
  {wall:0xeab28e,trim:cream,roof:0x536480,shutter:0x425772,door:0x285c53,entry:'solid',garage:0xfff4e4,cushion:0x557fab,flower:0xf77a54,
   deck:.68,back:-9.454,eave:4.109,slope:.906,dormers:[-5.545,-2.232,1.084],brick:0xd18d76,brickMain:true,garageSlope:.687,
   portico:{left:-3.768,right:-.632,depth:1.827,top:3.587,kind:'post',gable:.493,pediment:0xeedbb9}},
  // Periwinkle with a double-height projecting wing
  {wall:0xb1b5d8,trim:cream,roof:0x56637d,shutter:0x485d77,door:0x375878,entry:'lite',garage:0xfff4e4,cushion:0x679ebe,flower:0xff8190,
   deck:.581,back:-8.86,eave:6.327,slope:.674,wing:3.756,upstairs:true,garageSlope:.643,
   portico:{left:-3.787,right:2.295,depth:2.117,top:3.497,kind:'post',porchRoof:0x4d6080,sideRails:true,planks:true}},
];
const left=-7.668,right=2.984,center=(left+right)/2,width=right-left,doorX=-2.2;
function body(p,w,front,back,h,theme,options={}){
  const {wall,trim,deck,brick,brickMain}=theme;
  const {rise=0,ends=0,omitLeft=false,omitRight=false,omitBack=false,omitFront=false}=options;
  const z=(front+back)*.5,d=front-back,base=options.base??deck-.067;
  const bg=options.bg??0x745f54;
  const brickFace=options.masonry??brickMain;
  const hiddenTop=h-.065;
  if(brickFace)masonry(p,0,hiddenTop*.5,z,w,hiddenTop,d,brick);
  else {
    box(p,0,base*.5,z,w+.012,base,d+.01,0xc2b6aa);
    box(p,0,(hiddenTop+base)*.5,z,w-.005,hiddenTop-base,d-.005,bg);
    box(p,0,base-.021,z,w+.081,.072,d+.067,trim);
  }
  for(let s of [-1,1]){
    const x=w*.5*s;
    const side=group(p,x,0,z,half*s),end=group(p,0,0,z+s*d*.5,s===1?0:PI);
    if((s>0?!omitRight:!omitLeft)&&(!brickFace||ends))clap(side,d,brickFace?h-.148:base,h,wall,ends);
    if((s>0?!omitFront:!omitBack)&&(!brickFace||rise))clap(end,w,brickFace?h-.148:base,h,wall,rise);
    if(!brickFace)for(let e of [-1,1]){
      box(p,x-s*.036,(h+base-.083)*.5,z+e*(d*.5-.026),.153,h-base-.083,.141,trim);
    }
  }
}
function dormer(p,x,w,t){
  const {wall,trim,eave,slope,roof}=t,front=-.918;
  const floor=eave-front*slope-.038,top=floor+1.498,attic=t.style===5;
  const pitch=attic?.354:.633,back=front-(1.598+w*.5*pitch)/slope-.287;
  const q=group(p,x,0,0);
  box(q,0,(floor+top-.043)*.5,(back+front)*.5,w-.007,top-floor-.043,front-back-.013,0xc7b89b);
  clap(group(q,0,0,front),w,floor,top,attic?wall:trim,w*.5*pitch,.229);
  for(let s of [-1,1]){
    clap(group(q,w*.5*s,0,(front+back)*.5,s*half),front-back,floor,top,wall,0,.235);
    box(q,(w*.5-.024)*s,(floor+top-.074)*.5,front,.1,top-floor-.074,.097,trim);
  }
  windowUnit(q,0,floor+.685,attic?w-.427:w-.458,1.035,t,{count:attic?3:1,glass:t.nextGlass(),z:front,small:true});
  ridgeRoof(q,w,back,front+.271,top,pitch,.177,roof,trim);
}
function bay(p,x,y,z,w,h,t,coll){
  const q=group(p,x,0,z),hw=w*.5,fw=hw*.553,proj=.526;
  const a=[-hw,0],b=[-fw,proj],c=[fw,proj],d=[hw,0];
  const edges=[[a,b],[b,c],[c,d]],top=y+h*.5+.175,lower=y-h*.5-.184;
  const shell=sheet(),cap=sheet(),foot=sheet();
  const at=(xz,height,pad=0)=>[xz[0]+pad*Math.sign(xz[0]),height,xz[1]+pad];
  for(const [i,j] of edges){
    const n=[(i[0]+j[0])*.5,(i[1]+j[1])*.5],span=Math.hypot(j[0]-i[0],j[1]-i[1]);
    const part=group(q,n[0],0,n[1],Math.atan2(i[1]-j[1],j[0]-i[0]));
    windowUnit(part,0,y,span-.126,h,t,{count:span>1.453?2:1,glass:t.nextGlass(),small:true});
    quad(shell,at(i,.217),at(j,.217),at(j,top),at(i,top));
    quad(foot,at(i,lower-.121,.126),at(j,lower-.121,.126),at(j,lower,.126),at(i,lower,.126));
    quad(foot,at(i,top-.047,.214),at(j,top-.047,.214),at(j,top+.022,.214),at(i,top+.022,.214));
    const tip=v=>[v[0]*(v[1]===0?1.142:.889),top+.339,-.131];
    quad(cap,at(i,top+.029,.226),at(j,top+.029,.226),tip(j),tip(i));
    beam(q,at(i,top+.03,.223),tip(i),.029,.032,t.shutter);
    box(part,0,(.19+lower)*.5,.013,span-.143,lower-.318,.043,t.wall);
  }
  quad(shell,at(d,.217),at(c,.217),at(b,.217),at(a,.217));
  quad(foot,at(d,top-.048,.214),at(c,top-.048,.214),at(b,top-.048,.214),at(a,top-.048,.214));
  finish(q,shell,plain(t.trim));finish(q,cap,metal(t.shutter));finish(q,foot,plain(t.trim));
  coll.walls.push([x-hw,z-.013,x+hw,z+proj+.212]);
}
function wing(p,t,coll) {
  const w=t.wing, x=left+w*.5, y=t.eave, rise=t.style===2?.726:.885,front=t.style===2?.683:.509;
  const q=group(p,x,0,0);
  body(q,w,front,-.09,y,t,{rise:w*.5*rise,omitBack:true});
  clap(group(q,0,0,front-.108),w,y-.217,y,t.wall,w*.5*rise);
  // Close the cheeks where a cross-gable interrupts the principal roof.
  const back=-(w*.5*rise+.41)/t.slope;
  ridgeRoof(q,w,back,front+.497,y,rise,.376,t.roof,t.trim);
  box(q,0,y-.248,front+.073,w+.182,.183,.245,t.trim);
  if(t.style===2){
    for(let k of [-1,1])beam(q,[0,y-.174,front+.128],[w*.257*k,y+.541,front+.128],.103,.09,t.trim);
    box(q,0,y+w*rise*.237,front+.123,.117,w*rise*.51,.102,t.trim);
  } else vent(q,0,y+.554,front+.05,.78,.637,t.trim,true);
  windowUnit(q,0,4.821,2.183,1.529,t,{glass:t.nextGlass(),z:front,shutters:t.style===7?.438:false,count:2});
  bay(p,x,t.deck+1.396,front,3.024,1.576,t,coll);
  coll.walls.push([left,-.05,left+w,front]);
}
function garage(p,t,coll) {
  const x=5.576,w=5.193,z=.276,back=-7.152,q=group(p,x,0,0),eave=3.24,sl=t.garageSlope;
  const brick=t.style===6;
  if(t.style===3&&!t.scenery)workshop(q,w,eave,z,back,t.brick,4.15);
  else body(q,w,z,back,eave,t,{rise:t.garageHip?0:w*.5*sl,masonry:brick,base:.224,omitLeft:true});
  garageDoor(p,x,0,z,4.15,t);
  if(t.garageHip){
    const hip=group(q,0,0,(back+z)*.5,half);
    hipRoof(hip,0,z-back,-w*.5,w*.5,eave,sl,.366,t.roof,t.trim);
  }else{
    ridgeRoof(q,w,back-.343,z+.469,eave,sl,.358,t.roof,t.trim,{skipGutter:-1});
    vent(q,0,eave+.254,z+.05,t.style===0?1.07:.8,.463,t.trim,t.style===1||t.style===7);
    box(q,0,eave-.172,z+.063,w+.136,.164,.181,t.trim);
    if(t.style===0||t.style===2||t.style===7){
      for(let s of [-1,1]){
        const off=w*.34*s;
        box(q,off,eave-.161,z+.255,.132,.189,.493,t.trim);
        beam(q,[off,eave-.556,z+.12],[off,eave-.189,z+.409],.094,.075,t.trim);
      }
    }
  }
  const outer=group(q,w*.5,0,z,half);
  for(let i of [2.616,4.174])windowUnit(outer,i,1.818,1.025,.991,t,{glass:1,small:true});
  coll.walls.push([x-w/2,back,x+w/2,z+.172]);
  if(!t.scenery)drain(outer,.438,eave-sl*.358,.424,t.trim,1);
  gardenEntry(group(q,0,0,back,PI),t,eave);
}
function sideWalls(p,t){
  const z=t.back*.5;
  for(const s of [-1,1]){
    const q=group(p,s===1?right:left,0,z,s*half);
    if(s===-1){
      for(let off of [-2.83,.276,2.647])windowUnit(q,off,1.972,1.195,1.392,t,{glass:t.nextGlass()});
    }
    if(t.upstairs)for(let off of [-2.846,.147,2.78])windowUnit(q,off,4.837,1.149,1.393,t,{glass:t.nextGlass(),small:true});
    else if(t.dormers)windowUnit(q,0,t.eave+1.037,1.484,1.336,t,{glass:t.nextGlass(),count:2,small:true});
    if(!t.hip&&!t.dormers)vent(q,0,t.eave+1.19,.04,.79,.577,t.trim,true);
  }
  backWindows(group(p,center,0,t.back,PI),t);
}
function facade(p,t,coll,number,mirror) {
  const {style,deck,wing:offset}=t, y=deck+1.391;
  const craft=style===0||style===2||style===5,colonial=style===1||style===4||style===6;
  if(offset)wing(p,t,coll);
  if(!offset){
    if(style===3)bay(p,-5.744,y,0,3.137,1.543,t,coll);
    else{
      const x=style===0?-6.006:-5.663,w=style===0?2.255:colonial?1.956:2.387;
      windowUnit(p,x,y,w,1.554,t,{count:craft?3:2,glass:t.nextGlass(),shutters:colonial?.417:false});
      if(!t.scenery&&(style===0||style===1||style===6))flowerbox(p,x,y-1.104,w,t);
    }
  }
  const rx=style===0?1.555:1.129,rw=style===0?2.081:style===3?2.237:1.896;
  windowUnit(p,rx,y,rw,1.562,t,{count:2,glass:t.nextGlass(),shutters:colonial?.417:false});
  if(!t.scenery&&(style===0||style===4))flowerbox(p,rx,y-1.107,rw,t);
  if(t.upstairs){
    const above=offset?[doorX,1.094]:[-5.645,doorX,1.116];
    for(const x of above){
      const w=x===doorX?1.328:1.818;
      const lowEaves=style===2||style===7;
      const y=lowEaves?4.896:x===doorX?4.987:4.892;
      windowUnit(p,x,y,w,lowEaves?1.319:x===doorX?1.352:1.512,t,{count:w>1.5?2:1,glass:t.nextGlass(),shutters:style===4?.389:false});
    }
  }
  const z=t.portico,extension=z.gable?Math.max(.188,(z.top+(z.right-z.left)*.5*z.gable-t.eave+.302)/t.slope):0;
  doorway(p,doorX,deck,t,number,mirror,style===0||style===4||style===3);
  porch(p,t,coll,{...z,deck,extension});
}

function roofDetails(p,t) {
  const {style,trim,slope,eave,back,scenery}=t;
  const lip=eave-slope*.458;
  const q=group(p,center);
  const craftsman=style===0;
  const span=width+.121;
  box(q,0,lip-.156,.198,span,.093,.483,trim);
  box(q,0,lip-.226,.083,span+.04,.078,.123,trim);
  if(craftsman&&!scenery) {
    for(let x=-width*.5+.213;x<width*.5;x+=1.171){
      box(q,x,lip-.214,.203,.133,.161,.415,trim);
      beam(q,[x,lip-.388,.071],[x,lip-.265,.253],.116,.087,trim);
    }
  }
  // Drain heads land immediately below the front roof's rolled gutter lip.
  if(scenery)return;
  if(!t.wing)drain(p,left+.039,lip,.529,trim,-1);
  else {
    const w=t.wing,x=left+w*.5,y=t.eave,s=style===2?.726:.885,z=style===2?.683:.509;
    const corner=group(p,left,0,z,-half);
    drain(corner,-.184,y-.376*s,.445,trim,1);
    for(let i of [-1,1]) {
      const dx=i*w*.324,yo=y+s*(w*.5-Math.abs(dx))-.167;
      box(p,x+dx,yo,z+.221,.129,.124,.421,trim);
      beam(p,[x+dx,yo-.334,z+.046],[x+dx,yo,z+.335],.076,.081,trim);
    }
  }
  drain(group(p,0,0,back,PI),-right+.103,lip,.533,trim,-1);
}
export function buildHome(parent,{id=0,style=0,number=112,scenery=false}={}){
  const p=group(parent),coll={walls:[],floors:[]},s=style%houses.length;
  p.name='House '+number;
  const r=randFrom(50432+id*437+s*617);
  const t={style:s,brick:0xe4af86,porch:0xd4bcab,...houses[s],scenery,nextGlass:()=>Math.floor(r()*9)};
  parent.updateWorldMatrix(true,false);
  const mirror=parent.matrixWorld.determinant()<0;
  const {trim,eave,slope,back,roof}=t;
  const core=group(p,center);
  body(core,width,0,back,eave,t,{ends:t.hip?0:-back*slope*.5});
  if(t.hip)hipRoof(p,center,width,back,0,eave,slope,.473,roof,trim);
  else ridgeRoof(group(p,center,0,back*.5,half),-back,-width*.5-.401,width*.5+.401,eave,slope,.458,roof,trim);
  coll.walls.push([left,back,right,.113]);
  if(t.dormers)for(const x of t.dormers)dormer(p,x,s===5?3.863:1.46,t);
  garage(p,t,coll);
  facade(p,t,coll,number,mirror);
  sideWalls(p,t);
  roofDetails(p,t);
  service(p,t);
  if(s!==3){
    const x=[-5.81,-6.986,.637,0,-5.933,.392,1.983,-5.918][s];
    const z=back*.5+[1.11,-.687,-.715,0,-.916,.738,-.912,-.817][s];
    const h=eave+slope*(-back*.5)+[1.053,1.119,.753,0,.813,.933,.826,1.132][s];
    flue(p,x,z,h,0xb37968,s===4||s===6,s);
    if(s!==4){
      const q=group(p,x,eave+slope*(-back*.5-Math.abs(z-back*.5))+.058,z);
      box(q,0,0,0,s===6?1.341:1.075,.074,1.354,metal(0x716157)).rotation.x=Math.atan(slope*Math.sign(z-back*.5));
    }
  }
  roofFittings(p,t);
  coll.tag=food(p,'house',{style:s,number,eave,back,slope,hip:t.hip,garageSlope:t.garageSlope});
  return coll;
}
