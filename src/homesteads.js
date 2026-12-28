import {scenery} from './scenery.js';
import {windmill} from './mill.js';
import {farmPaint} from './farm-paint.js';
import {barn,silo} from './barn.js';
import {farmhouse,sash} from './farmhouse.js';
import {tractor} from './farm-equipment.js';
import {TAU} from './lib.js';
const {abs,sin,cos,PI}=Math;
const red=0xce3824,navy=0x25374d,blue=0x34687c,tile=0x49607b,glaze=0x183247,cream=0xfff0cd,white=0xfff9e6;
// Valley coordinates in draw order-independent groups. Keep the broad
// setbacks for trees and harvesting, and fit the low plants around the
// actual walls, porch steps and parked implements within each yard.
const barnLots=[[-8.15,-8.016,-.35],[-18.342,7.553,-1.467,.716],[29.098,-12.53,1.58,.973,.029]];
const siloLots=[[-6.962,-8.628,-.12],[-19.292,9.968,.47,.766],[29.78,-13.688,1.9,.83]];
const houses=[
  [-10.13,-7.82,-.816,.953],[-17.76,9.57,-1.51,1.053],[19.972,-.18,1.109,.748],
  [-24.712,-39.79,2.756,.882],[.352,41.411,.279,.811],[28.265,47.30,-.356,.791,.022]
];
const tractors=[[-7.99,-6.616,-.627,.941,0],[-17.147,8.188,1.88,.81,0]];
const light=[26.56,47.91,0,1,0],mill=[-31.72,-14.213,-.939,1.038,0];
// These field boundaries also seed the original tree and crop layout.
const sites=[
  [-8.65,-7.52,3.03,2.15],[-17.94,9.16,1.92,1.57],
  [19.92,-.14,1.4,1.19],[29.42,-12.55,1.83,1.4],[-24.76,-39.83,1.24,1.01],
  [26.56,47.91,2.36,1.81],[.37,41.35,1.39,.89],[-31.72,-14.213,1.71,2.14]
];
export function reserved(x,z,pad=0){
  for(const [u,v,w,d] of sites)if(abs(x-u)<w+pad&&abs(z-v)<d+pad)return true;
  return false;
}
function footprint(lots,width,depth,offset=0){
  return lots.map(([x,z,a,s=1])=>{
    const c=cos(a),t=sin(a);
    return {x:x-t*offset*s,z:z+c*offset*s,c,t,w:width*s,d:depth*s};
  });
}
const footprints=[
  ...footprint(houses,.84,.55),...footprint(houses,.50,.26,.72),
  ...footprint(barnLots,.68,.92),...footprint(siloLots,.41,.41),
  ...footprint(tractors,.20,.29),...footprint([light,mill],.82,.82)
];
export function nearBuilding(x,z,pad=0){
  // Roof overhangs and the north end of the west barn extend into
  // the headland outside the older vegetation mask.
  if(!reserved(x,z,pad+1))return false;
  for(const lot of footprints){
    const u=x-lot.x,v=z-lot.z;
    if(abs(u*lot.c+v*lot.t)<lot.w+pad&&abs(v*lot.c-u*lot.t)<lot.d+pad)return true;
  }
  return false;
}

// A clipped hedge has a dense core, with brighter shoots curling over
// the edge. Keep the core in the building's batch and random sequence.
function boxwood(p,x,z,w,h,d,paint){
  const y=p.base(x,z),phase=x*17+z*91;
  p.clump(x,y+h*.337,z,w*.638,h*.714,d*.647,paint);
  for(let j=0;j<13;j++){
    const a=phase+2.4*j,u=cos(a),v=sin(a),t=j/13;
    const reach=(1-.536*t*t)*(.963+.134*sin(j*7.491));
    const point=(r,b,rise)=>[x+w*(u*r-v*b),y+h*(.22+.631*t+rise),z+d*(v*r+u*b)];
    const base=point(.084,0,-.107),tip=point(reach,0,.194+.264*t);
    const mid=point(.53*reach,.221,.425),other=point(.591*reach,-.223,.383);
    p.polygon([base,mid,tip],paint,.82+t*.491);
    p.polygon([tip,other,base],paint,1.19+t*.511);
  }
}
function cottage(p,paint=0xffce84,roof=0xb93e27,shutters=blue){
  const done=p.structure('Cottage','lemon',.43,.907,true);
  farmhouse(p,paint,roof,shutters);
  for(const side of [-1,1])for(let k=0;k<3;k++){
    const x=side*(.532+.125*k);
    boxwood(p,x,.596,.146,.13,.127,k===1?0x80ac35:0x449045);
  }
  done();
}
function lighthouse(p,keeper){
  const done=p.structure('Headland light','velvet',.48,3.91,true);
  const {box,lathe,child,beam,rail}=p;
  const brass=0xe6a03c,iron=0x34485a;
  // Each course wraps around the taper. Share the existing farm atlas
  // and close just the two ends, so the stripes have no interior floors.
  const radius=y=>.541-.085*y;
  lathe(0,0,[[-.32,.817,.54],[.08,.817],[.091,.786,.74],[.126,.748],
    [.139,.748,.82],[.153,.714],[.189,.703],[.197,.683]],0xbcb6a9,16);
  lathe(0,0,[[.18,.613],[.214,.627],[.23,.612],[.284,.614],[.319,.551]],navy,20);
  const stops=[.299,.9,1.437,1.98,2.51,2.927];
  const wall=(i,y)=>[sin(i*TAU/24)*radius(y),y,cos(i*TAU/24)*radius(y)];
  const rim=y=>Array.from({length:24},(_,i)=>wall(i,y));
  p.polygon(rim(stops[0]).reverse(),navy);
  p.polygon(rim(stops.at(-1)),white);
  for(let j=1;j<stops.length;j++){
    const a=stops[j-1],b=stops[j];
    for(let i=0;i<24;i++){
      const u=i%8/8,v=u+.125;
      p.panel('wood',j%2?white:0xf23926,[
        [...wall(i,a),u,0,.91],[...wall(i+1,a),v,0,.91],
        [...wall(i+1,b),v,1,1.09],[...wall(i,b),u,1,1.09]
      ]);
    }
    const f=child(0,0,.56+j*PI/2);
    const y=(a+b)/2;
    sash(f,0,y,radius(y),.094,.16,navy);
  }
  const door=child(0,0,-.54);
  door.box(0,.503,.492,.262,.421,.097,navy);
  door.box(0,.507,.55,.196,.397,.046,red);
  door.box(0,.622,.582,.139,.101,.021,glaze);
  door.panel('glass',white,[[-.061,.579,.594,0,0],[.061,.579,.594,1,0],
    [.061,.665,.594,1,1],[-.061,.665,.594,0,1]]);
  door.box(0,.622,.598,.011,.091,.009,cream);
  door.box(0,.622,.598,.124,.01,.009,cream);
  door.box(0,.725,.569,.371,.068,.187,navy);
  door.box(0,.76,.569,.386,.012,.197,iron);
  for(const s of [-1,1]){
    door.box(.042*s,.443,.574,.063,.159,.008,0xa72e24);
    door.box(.042*s,.443,.579,.049,.142,.009,red);
    door.beam([.135*s,.609,.503],[.135*s,.703,.631],.023,.025,iron);
    door.beam([.155*s,.208,.806],[.155*s,.416,.806],.019,.019,iron);
    door.beam([.155*s,.416,.806],[.155*s,.534,.46],.021,.024,brass);
  }
  door.lathe(.077,.587,[[.491,.008],[.5,.017],[.511,.014],[.516,.007]],brass,8);
  for(let j=0;j<4;j++)door.box(0,.164+.039*j,.795-.06*j,.345,.082,.09,j%2?0xccbb98:0xe1d3ae);
  door.box(-.195,.592,.47,.046,.119,.069,iron);
  door.lathe(-.195,.512,[[.542,.028],[.557,.039],[.621,.039],[.642,.03]],0xffcd5c,8);
  door.lathe(-.195,.512,[[.632,.051],[.651,.052],[.688,.013]],navy,8);
  lathe(0,0,[[2.837,.331],[2.931,.452],[2.965,.569],[3.047,.572]],navy,20);
  lathe(0,0,[[3.044,.542],[3.077,.539]],cream,20);
  for(let i=0;i<16;i++){
    const f=child(0,0,i*TAU/16);
    for(const y of [3.168,3.296])f.beam([-.106,y,.52],[.106,y,.52],.022,.027,y>3.2?brass:navy);
    f.box(.104,3.191,.519,.023,.262,.026,navy);
    f.box(.104,3.324,.519,.034,.02,.034,brass);
    if(i%2===0){
      f.beam([0,2.771,.291],[0,2.974,.489],.043,.052,navy);
      f.beam([0,2.857,.296],[0,2.874,.405],.024,.022,iron);
      f.beam([0,3.678,.442],[0,3.882,.257],.019,.016,0xff6b38);
      f.beam([0,3.882,.257],[0,3.994,.046],.019,.016,0xff6b38);
    }
  }
  lathe(0,0,[[3.068,.323],[3.154,.323],[3.166,.346],[3.184,.346]],navy,12);
  // Stepped amber lens with a bright waist and dark cast-iron mullions.
  const lens=[[3.179,.291,.82]];
  for(let i=0;i<7;i++){
    const y=3.194+i*.065,light=1.3+.55*Math.cos((i-3)*.83);
    lens.push([y,.281,.7*light],[y+.032,.304,light],[y+.052,.298,light*1.44]);
  }
  lens.push([3.656,.291,1.16]);
  lathe(0,0,lens,0xffc250,12);
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    box(.306*cos(a),3.421,.306*sin(a),.033,.524,.033,navy);
  }
  for(const y of [3.298,3.552])lathe(0,0,[[y,.314],[y+.013,.314]],iron,12);
  lathe(0,0,[[3.635,.342],[3.682,.415]],navy,16);
  lathe(0,0,[[3.677,.441],[3.764,.367],[3.88,.258],[3.993,.043]],0xd82b1c,16);
  lathe(0,0,[[3.95,.052],[4.02,.051],[4.229,.012]],navy,8);
  lathe(0,0,[[4.013,.034],[4.044,.061],[4.079,.059],[4.117,.029]],brass,10);
  done();
  cottage(keeper,white,0xc73825,navy);
  for(let j=0;j<17;j++){
    const a=j*.3927,x=1.79*cos(a),z=1.526*sin(a);
    if(a<.23||a>4.1)continue;
    boxwood(p,x,z,.244,.221,.238,j%3?0x528737:0x95b332);
  }
  rail([-.89,1.081],[1.515,1.088],.359,cream);
  rail([1.515,1.088],[2.72,.49],.361,cream);
  rail([-1.701,.161],[-1.11,1.005],.37,cream);
  rail([-1.71,.068],[-1.405,-1.233],.37,cream);
}
export function homesteads(scene,land){
  const build=scenery(land,72031),{place,height,rand}=build;
  const paint=farmPaint(build.surface);
  const at=(x,z,a,s=1,dy=.034)=>paint.decorate(place(x,z,a,s,height(x,z)+dy));
  // The first farm is visible just across the road from Sycamore Lane.
  barn(at(...barnLots[0]));
  silo(at(...siloLots[0]),1.426,.323);
  cottage(at(...houses[0]));
  tractor(at(...tractors[0]));
  const fence=at(-8.64,-7.533,0);
  fence.rail([-2.823,-1.36],[-2.823,1.631]);
  fence.rail([-2.823,1.631],[.797,1.631]);
  fence.rail([-2.782,-1.671],[2.58,-1.671]);
  fence.rail([2.58,-1.671],[2.58,1.671]);
  fence.rail([2.58,1.671],[1.985,1.671]);
  for(let i=0;i<27;i++){
    const x=rand.range(-2.7,.68),z=rand.range(1.27,1.60);
    boxwood(fence,x,z,.135,.096,.132,rand.pick([0x507c29,0x62a03c,0xe1bc43,0x447528,0x8eb93e]));
  }
  // Leave the approach to each half of the west farm open. Keep the same
  // landmark order for cut replay and cooperative sessions.
  cottage(at(...houses[1]),cream,tile,red);
  barn(at(...barnLots[1]),0x8f3328);
  tractor(at(...tractors[1]),0x82ab37);
  silo(at(...siloLots[1]),1.267,.359,0xc7d5d8);
  cottage(at(...houses[2]),0xe3bc81,red,blue);
  barn(at(...barnLots[2]),0xb6412c);
  silo(at(...siloLots[2]),1.399,.341);
  cottage(at(...houses[3]),0xad7446,navy,white);
  cottage(at(...houses[4]),0xf9f3d7,red,blue);
  lighthouse(at(...light),at(...houses[5]));
  windmill(at(...mill));
  build.finish(scene,'Lemon paving',paint.finish());
}
