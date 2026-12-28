// The utility building, its pipework and the tank share one cuttable shell.
// Work in the original shed coordinates, with the park entrance facing +Z.
import * as T from 'three/webgpu';
import {PI,half,TAU,Surface,group,mesh,mat,metal,box,ball,cyl,rod,ring,tube,tex,rng} from './lib.js';
import {surfaceMaps} from './surfaces.js';

const cream=0xffedcf,stone=0xdac8aa,shadow=0x9a8d7e,ink=0x183640;
const teal=0x13696d,verdigris=0x378b88,iron=metal(0x526467),brass=metal(0xd8a257);
const westWall=-2.7,left=-2.46,right=2.7,front=2.285,ridge=(left+right)/2,peak=4.54,pitch=.465;

// Running bond with lime joints, a light arris and a little color variation
// between bricks. The shared relief map has five stretchers in twelve rows.
function brickwork(){
  const map=tex(512,512,(g,w,h)=>{
    const r=rng(4175),bw=w/5,bh=h/12;
    g.fillStyle='#d9b699';g.fillRect(0,0,w,h);
    for(let j=0;j<12;j++)for(let i=0;i<5;i++){
      const x=((j%2)*.5+i)*bw,y=j*bh;
      const tint=r.pick(['#b46243','#ce7650','#bf6845','#b45c3f','#c56f48','#c87650']);
      for(const u of x+bw>w?[x,x-w]:[x]){
        g.fillStyle=tint;g.fillRect(u+1,y+1.5,bw-2,bh-3);
        g.fillStyle='#ffdea655';g.fillRect(u+1,y+1.5,bw-2,1.5);
        g.fillStyle='#742e2d66';g.fillRect(u+1,y+bh-3,bw-2,1.5);
      }
    }
    for(let i=0;i<4800;i++){
      g.fillStyle=i%2?'#fff4dc13':'#612f2812';
      g.fillRect(r()*w,r()*h,r.range(.8,6),r.range(.7,2.5));
    }
  },true);
  const {normal,roughness}=surfaceMaps('brick');
  return mat(0xffffff,.92,0,{map,normalMap:normal,roughnessMap:roughness,vertexColors:true});
}

// Lettering, the face of the pressure gauge and the reflected horizon all
// fit on one small sheet. No transparent overlays or separate glass passes.
function enamel(){
  const map=tex(768,384,(g,w,h)=>{
    g.fillStyle='#0e4954';g.fillRect(0,0,w,h);
    g.strokeStyle='#edc580';g.lineWidth=5;g.beginPath();g.roundRect(14,13,740,116,11);g.stroke();
    g.fillStyle='#fff1ce';g.font='bold 87px Arial, sans-serif';g.textAlign='center';
    g.fillText('WATER WORKS',384,103,663);
    const glass=g.createLinearGradient(0,152,0,h);
    for(const [v,c] of [[0,'#4586ab'],[.47,'#a6d0df'],[.49,'#526f79'],[1,'#193347']])glass.addColorStop(v,c);
    g.fillStyle=glass;g.fillRect(0,152,512,232);
    g.fillStyle='#ffffff26';
    for(const [x,d] of [[111,13],[138,66],[443,32]]){
      g.beginPath();g.moveTo(x,154);g.lineTo(x+d,154);g.lineTo(x+d-85,384);g.lineTo(x-85,384);g.fill();
    }
    g.translate(643,267);
    g.fillStyle='#ffefc7';g.fillRect(-118,-117,236,234);
    for(let j=0;j<=24;j++){
      g.save();g.rotate((j-12)*.19);g.fillStyle=j>19?'#b8302d':'#133b49';
      g.fillRect(-2,-94,4,j%4?10:21);g.restore();
    }
    g.fillStyle='#184657';g.font='bold 23px Arial, sans-serif';g.fillText('PSI',0,50);
    g.rotate(.63);g.fillStyle='#c5361f';g.fillRect(-4,-77,8,95);
    g.beginPath();g.arc(0,0,11,0,TAU);g.fill();
  });
  return mat(0xffffff,.34,.13,{map});
}
function label(p,paint,x,y,z,w,h,[u,v,du,dv],round=false){
  const shape=round?new T.CircleGeometry(w/2,20):new T.PlaneGeometry(w,h);
  const uv=shape.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,(u+du*uv.getX(i))/768,1-(v+dv*(1-uv.getY(i)))/384);
  mesh(p,shape,paint,x,y,z);
}
function disk(p,c,x,y,z,r,h,n=16){cyl(p,c,x,y,z,r,h,n).rotation.x=half}

function walls(p){
  const brick=brickwork(),s=new Surface(),top=peak-pitch*(right-ridge);
  // The front and rear gables are part of the same solid as the walls.
  for(const d of [-1,1]){
    const a=d>0?left:right,b=d>0?right:left;
    const corner=(x,y,z)=>s.vert(x,y,z,x/1.725,y/1.54,y<.4?.76:1);
    const i=corner(a,.18,d*front);
    corner(b,.18,d*front);corner(b,top,d*front);corner(a,top,d*front);corner(ridge,peak,d*front);
    s.quad(i,i+1,i+2,i+3);s.tri(i+3,i+2,i+4);
    const end=(x,y,z)=>s.vert(x,y,z,z/1.725,y/1.54,y<.4?.73:1);
    const j=end(b,.18,front*d);
    end(b,.18,-front*d);end(b,top,-front*d);end(b,top,front*d);
    s.quad(j,j+1,j+2,j+3);
    const cap=(x,y,z)=>s.vert(x,y,z,x/1.725,z/1.54);
    const k=cap(b,top,-front*d);
    cap(ridge,peak,-front*d);cap(ridge,peak,front*d);cap(b,top,front*d);
    s.quad(k,k+1,k+2,k+3);
  }
  const bottom=(x,z)=>s.vert(x,.18,z,x,z);
  s.quad(bottom(left,-front),bottom(right,-front),bottom(right,front),bottom(left,front));
  s.finish(p,brick);
  box(p,shadow,ridge,.11,0,5.29,.28,4.74);
  box(p,stone,ridge,.29,0,5.34,.105,4.79);
  box(p,stone,ridge,3.087,0,5.23,.105,4.67);
  box(p,cream,ridge,3.19,0,5.25,.112,4.76);
  // Retain the old west facade on either side of a recess for the leg.
  // Each bay has its own drip cap under the edge of the main roof.
  for(const [a,b] of [[-2.28,-1.112],[-.16,2.28]]){
    const z=(a+b)/2,w=b-a;
    const bay=new T.BoxGeometry(.265,2.836,w);
    const {position,normal,uv}=bay.attributes;
    for(let i=0;i<uv.count;i++){
      const side=Math.abs(normal.getX(i))>.5,cap=Math.abs(normal.getY(i))>.5;
      uv.setXY(i,(side?z+position.getZ(i):position.getX(i))/1.725,
        cap?position.getZ(i):(position.getY(i)+1.68)/1.54);
    }
    mesh(p,bay,brick,westWall+.1325,1.68,z);
    box(p,shadow,-2.561,.111,z,.37,.282,w);
    box(p,stone,-2.567,.29,z,.394,.102,w+.019);
    box(p,stone,-2.58,3.092,z,.36,.129,w+.019);
    box(p,teal,-2.651,3.195,z,.401,.065,w+.064).rotation.z=.163;
  }
  for(const x of [westWall+.144,right-.056])for(const z of [-2.19,2.19]){
    box(p,stone,x,.235,z,.435,.46,.484);
    box(p,cream,x,.449,z,.468,.082,.51);
    box(p,0x9a4935,x,1.731,z,.333,2.507,.398);
    box(p,0xd58057,x,1.731,z,.275,2.508,.416);
    box(p,stone,x,2.959,z,.386,.135,.437);
    box(p,cream,x,3.044,z,.425,.1,.467);
  }
}

function roof(p){
  const slope=Math.atan(pitch);
  // The original flat deck survives as the loft floor. Old strokes near
  // the middle of the roof can still replay at their saved local height.
  box(p,stone,ridge,3.455,0,4.364,.11,4.556);
  for(const d of [-1,1]){
    // Keep the west drip edge inside the 18 cm gap at the nearest leg.
    const run=d<0?2.61:2.775,length=run/Math.cos(slope);
    const side=group(p,ridge,peak,0);side.rotation.z=-d*slope;
    const x=d*length/2;
    box(side,ink,x,.032,0,length,.112,5.206);
    box(side,0x257473,x,.102,0,length,.054,5.24);
    for(let i=-6;i<=6;i++)box(side,0x4a9690,x,.146,i*.408,length,.052,.032);
    for(const j of [-1,1]){
      box(side,cream,x,-.026,j*2.565,length,.181,.129);
      box(side,teal,x,.092,j*2.629,length,.105,.052);
    }
    const edge=ridge+d*run,y=peak-pitch*run;
    box(p,cream,edge,y-.02,0,.106,.17,5.19);
    rod(p,teal,[edge+.062*d,y-.033,-2.59],[edge+.062*d,y-.033,2.59],.068,10);
    for(const z of [-2.27,-1.53,-.76,0,.76,1.53,2.27])
      box(p,stone,edge-.054*d,y-.11,z,.173,.157,.093);
    const z=d<0?-1.78:1.786,u=(d<0?westWall:right)+d*.09;
    tube(p,teal,[[edge+.062*d,y-.033,z],[u,3.08,z],[u,2.73,z],[u,.49,z],[u+d*.056,.238,z],[u+d*.288,.143,z]],.063,16,8);
    for(const h of [.5,2.66])cyl(p,brass,u,h,z,.077,.048,9);
    box(p,stone,u+.316*d,.036,z,.58,.104,.364);
  }
  rod(p,verdigris,[ridge,peak+.15,-2.677],[ridge,peak+.15,2.677],.119,10);
  for(const z of [-2.664,2.664])disk(p,brass,ridge,peak+.15,z,.111,.037,10);
  // A short flashed exhaust stack with a flared rain hood, on the east pitch.
  const x=1.716,z=.598,y=peak-pitch*(x-ridge);
  box(p,iron,x,y+.173,z,.714,.093,.774).rotation.z=-slope;
  cyl(p,iron,x,y+.266,z,.253,.43,16,.184);
  cyl(p,0xb0c5bd,x,y+.572,z,.171,.436,16);
  cyl(p,ink,x,y+.836,z,.155,.185,16);
  for(let i=0;i<3;i++)cyl(p,0xb1c6be,x,y+.784+.061*i,z,.187,.022,16);
  cyl(p,verdigris,x,y+.988,z,.252,.129,16,.098);
}

function windowFrame(p,paint,x,y,z,w,h,cols,slats=false){
  const q=group(p,x,y,z);
  box(q,ink,0,0,.021,w+.128,h+.128,.071);
  for(const d of [-1,1]){
    box(q,cream,d*(w+.061)/2,0,.089,.074,h+.094,.107);
    box(q,cream,0,d*(h+.055)/2,.087,w+.142,.081,.117);
  }
  box(q,stone,0,-h*.5-.102,.08,w+.294,.112,.272);
  box(q,cream,0,h*.5+.119,.064,w+.234,.13,.196);
  if(slats){
    const count=Math.ceil(h/.122);
    for(let j=1;j<=count;j++)box(q,j%2?0x65968d:0x77a398,0,-h/2+(j-.5)*h/count,.125,w,.039,.157).rotation.x=.597;
    box(q,cream,0,0,.21,.056,h+.038,.053);
  }else{
    label(q,paint,0,0,.06,w,h,[5,156,494,221]);
    for(let i=1;i<cols;i++)box(q,cream,w*(i/cols-.5),0,.092,.044,h,.055);
    box(q,cream,0,0,.092,w,.045,.069);
  }
}

function entrance(p,paint){
  const q=group(p,-.72,0,front);
  box(q,ink,0,1.315,.026,2.01,2.453,.069);
  for(const d of [-1,1]){
    const leaf=group(q,d*.468,0,0);
    box(leaf,teal,0,1.298,.08,.922,2.336,.072);
    box(leaf,ink,0,1.846,.119,.722,.939,.031);
    label(leaf,paint,0,1.846,.141,.656,.861,[d===1?269:8,156,235,221]);
    for(const sign of [-1,1]){
      box(leaf,verdigris,.36*sign,1.846,.145,.053,.94,.046);
      box(leaf,verdigris,0,1.846+.456*sign,.147,.771,.054,.051);
    }
    box(leaf,teal,0,1.846,.154,.038,.89,.054);
    box(leaf,teal,0,1.846,.155,.68,.038,.052);
    box(leaf,ink,0,.812,.116,.709,.851,.023);
    box(leaf,0x268080,0,.812,.136,.641,.788,.049);
    box(leaf,brass,0,.26,.123,.843,.14,.026);
    for(const y of [.525,1.227,2.144])cyl(leaf,brass,d*.468,y,.128,.026,.172,8);
    const x=-d*.319;
    box(leaf,iron,x,1.206,.173,.098,.316,.048);
    for(const y of [1.105,1.298])disk(leaf,brass,x,y,.227,.029,.099,8);
    cyl(leaf,brass,x,1.204,.273,.023,.234,9);
    box(q,cream,d*1.023,1.269,.09,.137,2.5,.217);
  }
  box(q,verdigris,0,1.293,.135,.047,2.341,.065);
  box(q,cream,0,2.509,.112,2.278,.135,.254);
  box(q,iron,0,.142,.114,2.062,.08,.288);
  box(q,teal,0,2.811,.072,2.123,.392,.166);
  label(q,paint,0,2.811,.158,2.106,.38,[2,2,764,138]);
  for(const d of [-1,1])disk(q,brass,d*.972,2.811,.165,.022,.021,8);

  const lamp=group(p,.536,2.285,front);
  disk(lamp,iron,0,0,.058,.112,.123);
  tube(lamp,iron,[[0,0,.08],[0,.091,.236],[0,.084,.389],[0,-.053,.434]],.027,9,7);
  cyl(lamp,teal,0,-.121,.434,.189,.142,16,.062);
  cyl(lamp,brass,0,-.191,.434,.196,.029,16);
  ball(lamp,0xffda84,0,-.211,.434,.095,.127,.095,10);
}

// A relief of the same sunset and three waves painted on the town's tank.
function seal(p){
  const q=group(p,ridge,3.728,front);
  disk(q,teal,0,0,.04,.453,.133,32);
  disk(q,cream,0,0,.115,.406,.04,32);
  ring(q,brass,0,0,.128,.41,.026,30,5);
  disk(q,0xffa02a,0,.041,.144,.209,.051,24);
  box(q,cream,0,-.1,.166,.437,.25,.024);
  for(let i=0;i<3;i++)box(q,teal,0,.012-.081*i,.19,.627-.083*i,.046,.035);
}

function controls(p,paint){
  // Flanged return, shut-off wheel and gauge below the front air intake.
  const q=group(p,1.536,0,front+.319);
  tube(q,teal,[[-.56,.015,0],[-.56,.392,0],[-.497,.583,0],[-.268,.635,0],
    [.307,.635,0],[.477,.583,0],[.54,.396,0],[.54,.016,0]],.103,18,10);
  for(const x of [-.56,.54]){
    cyl(q,iron,x,.114,0,.174,.116,12);
    for(const y of [.269,.321])cyl(q,verdigris,x,y,0,.144,.042,12);
    cyl(q,brass,x,.294,0,.137,.022,12);
  }
  const x=-.183;
  ball(q,verdigris,x,.635,0,.192,.158,.167);
  disk(q,brass,x,.635,.181,.072,.193);
  disk(q,iron,x,.635,.306,.064,.08,6);
  ring(q,0xd64227,x,.635,.299,.237,.031,22,6);
  for(let i=0;i<5;i++){
    const a=TAU*i/5;
    rod(q,0xcf4025,[x,.635,.299],[x+.237*Math.cos(a),.635+.237*Math.sin(a),.299],.022,6);
  }
  cyl(q,brass,.282,.87,0,.049,.379,8);
  disk(q,iron,.282,1.064,0,.156,.149,20);
  disk(q,brass,.282,1.064,.072,.14,.046,20);
  label(q,paint,.282,1.064,.098,.245,.245,[533,157,220,220],true);
  // Electrical service on the east wall with conduit and a glass meter.
  const board=group(p,right,0,.05,half);
  for(const x of [-.218,.218])cyl(board,iron,x,.554,.104,.042,1.07,8);
  box(board,iron,0,1.303,.114,.742,.871,.223);
  box(board,0x98aaa1,0,1.308,.23,.697,.818,.048);
  box(board,0xb6c4b7,0,1.765,.145,.794,.062,.33);
  disk(board,iron,0,1.438,.293,.184,.148);
  disk(board,0x477381,0,1.438,.375,.15,.05);
  box(board,cream,0,1.429,.404,.171,.062,.014);
  for(let j=0;j<3;j++)box(board,iron,0,1.045+.057*j,.266,.348,.018,.032);
}

function approach(p){
  // The last three flags bridge to the existing park walk. Embed the
  // footing below the turf, keeping the public route flush and unobstructed.
  box(p,shadow,0,.006,.39,5.79,.081,5.82);
  box(p,stone,-.72,.066,2.923,2.349,.13,1.212);
  box(p,shadow,-1.461,.003,4.112,3.871,.055,1.27);
  for(let i=0;i<4;i++){
    box(p,[0xd8cfb9,0xd1c7b5,0xdcd2bd,0xd2c8b4][i],-2.913+.968*i,.024,4.112,.949,.054,1.241);
    for(const z of [3.437,4.789])if(i<2||z>4)
      for(let j=-1;j<=1;j++)box(p,0xb57250,-2.913+.968*i+j*.321,.022,z,.311,.065,.121);
  }
  // A drainage grate, protective bollards and a small bed of daylilies.
  box(p,iron,1.567,.048,2.961,1.322,.043,.197);
  for(let j=-7;j<=7;j++)box(p,ink,1.567+j*.081,.071,2.961,.039,.009,.138);
  for(const x of [.668,2.471]){
    cyl(p,iron,x,.085,3.016,.15,.119,12);
    cyl(p,0xe99a27,x,.468,3.016,.092,.729,12);
    for(const y of [.615,.756])cyl(p,cream,x,y,3.016,.095,.064,12);
    ball(p,0xf9ae34,x,.829,3.016,.092,.054,.092,10);
  }
  box(p,0x916048,-2.404,.067,2.905,.866,.093,.957);
  const r=rng(8225);
  for(let i=0;i<5;i++){
    const x=-2.419+r.range(-.226,.226),z=2.584+i*.148,h=r.range(.357,.62);
    for(let j=0;j<6;j++){
      const a=j*TAU/6+i,d=r.range(.126,.262);
      rod(p,r.pick([0x4b7a39,0x82a742,0x658e32]),[x,.084,z],
        [x+d*Math.sin(a),h*r.range(.75,1),z+d*Math.cos(a)],.056,4,.004);
    }
    rod(p,0x50823d,[x,.097,z],[x,h+.032,z],.013,5);
    for(let j=0;j<4;j++)ball(p,i%2?0xffb032:0xff773c,x+.051*Math.sin(half*j),h+.027,z+.051*Math.cos(half*j),.057,.04,.057,6);
    ball(p,0xffda52,x,h+.062,z,.043,.038,.043,6);
  }
}

export function pumpHouse(tower){
  const p=group(tower,3.47,0,6.05),paint=enamel();
  walls(p);roof(p);entrance(p,paint);seal(p);
  windowFrame(p,paint,1.531,1.99,front,1.31,1.047,0,true);
  const east=group(p,right,0,0,half),west=group(p,westWall,0,0,-half),back=group(p,0,0,-front,PI);
  for(const x of [-1.107,1.107])windowFrame(east,paint,x,2.028,0,.975,1.138,2);
  windowFrame(west,paint,1.087,2.026,0,1.027,1.172,2);
  windowFrame(back,paint,-1.11,1.982,0,1.326,1.235,3);
  windowFrame(back,paint,1.022,1.982,0,1.077,.964,0,true);
  controls(p,paint);approach(p);
}
