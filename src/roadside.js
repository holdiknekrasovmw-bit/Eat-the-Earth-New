import {scenery} from './scenery.js';
import {trafficCar} from './cars-traffic.js';
import {trafficPaint} from './cars-traffic-paint.js';
import {roadCurves} from './watershed.js';
const ivory=0xfff0cb,cream=0xffefce,navy=0x243952,brass=0xe9a64d;

function lantern({lathe,box},x,z){
  lathe(x,z,[[1.395,.046],[1.442,.042],[1.466,.024],[1.591,.015],[1.608,.049]],navy,8);
  for(const y of [1.456,1.584])lathe(x,z,[[y,.027],[y+.012,.027]],brass,8);
  box(x,1.609,z,.101,.014,.101,navy);
  box(x,1.661,z,.078,.096,.078,0xffcb72);
  for(const i of [-1,1])for(const j of [-1,1])box(x+i*.04,1.661,z+j*.04,.009,.101,.009,navy);
  lathe(x,z,[[1.704,.082],[1.716,.082],[1.761,.025]],navy,4,Math.PI/4);
  lathe(x,z,[[1.759,.018],[1.777,.017],[1.786,.005]],brass,8);
}

// Follow the same spline tangents as the painted lanes. On tight bends
// the arrows point back towards the road from either direction. On the
// gentler stretches, short guide stones carry a pair of amber reflectors.
function waystones(kit){
  const {uv}=kit.surface,first=uv.length;
  for(const [route,points] of roadCurves().entries()){
    const verge=route<3?.337:.207;
    for(let i=1;i<points.length-1;i++){
      const [x,z]=points[i],[a,b]=points[i-1],[c,d]=points[i+1];
      // The viaduct has its own rails. Leave the junctions open.
      if(route===2&&[2,3,5].includes(i)||route===1&&i===4||route===0&&i===7)continue;
      const heading=Math.atan2(d-b,c-a);
      const turn=Math.atan2((x-a)*(d-z)-(z-b)*(c-x),(x-a)*(c-x)+(z-b)*(d-z));
      const sign=turn>0?-1:1,sharp=Math.abs(turn)>.42;
      const X=x-sign*verge*Math.sin(heading),Z=z+sign*verge*Math.cos(heading);
      const {lathe,beam,box}=kit.place(X,Z,heading);
      const r=sharp?.037:.018,h=sharp?.122:.079;
      lathe(0,0,[[-.042,r*1.11,.6],[.013,r*1.11,.79],[.019,r],[h,r],[h+.007,r*.76]],
        cream,4,Math.PI/4);
      lathe(0,0,[[.019,r*1.02],[.028,r*1.02]],navy,4,Math.PI/4);
      lathe(0,0,[[h-.026,r*1.02],[h-.006,r*1.02]],sharp?0xa6472a:navy,4,Math.PI/4);
      for(const side of [-1,1]){
        if(!sharp){
          box(side*.0135,h-.016,0,.003,.012,.013,0xffa21f);
          continue;
        }
        box(side*.027,.066,0,.004,.052,.049,0xf6a117);
        for(const e of [-1,1])beam([side*.029,.066+e*.018,sign*.009],
          [side*.029,.066,-sign*.01],.0028,.009,navy);
      }
    }
  }
  uv.fill(.84,first);
}

// The intrados (curved underside) and the outer ring share the same
// angles. Water, shadows and the fork all pass through the opening.
function viaduct(kit){
  const {rand:r,surface:{uv}}=kit;
  const stoneUV=[];
  const angle=-Math.atan2(.111,1),p=kit.place(12.3,-3.6733,angle,1,0);
  // A vault is nearly twelve metres deep. Trace both walls of the span
  // instead of stopping at the back of a thin decorative block.
  const done=p.structure('Five Arches','caramel',.212,1.13,true);
  const {box,beam,lathe,polygon}=p;
  const width=.394,span=1.558,start=-2.5*span;
  const stone=[0xc7a477,0xcda77f,0xc29b73,0xc49e77,0xc9a483];
  const steps=15;
  const course=[0xe4be8b,0xe8c893,0xedc590,0xe2b77e,0xdab68b];
  for(let j=0;j<5;j++){
    const x=(j-2)*span;
    const point=(i,v,r=.621)=>[x-r*Math.cos(i*Math.PI/steps),.224+r*Math.sin(i*Math.PI/steps),v];
    for(let i=0;i<steps;i++){
      const A=point(i,-width),B=point(i+1,-width);
      polygon([A,B,point(i+1,width),point(i,width)],i%2?0x986e51:0xa0795e,.79);
      const key=i===7;
      const outer=key?.799:.749;
      const base=r.pick(stone),c=key?0xffe2a5:r.pick(course);
      for(const side of [-1,1]){
        const v=side*width,front=v+side*(key?.073:.043);
        const a=point(i,v),b=point(i+1,v);
        // Both faces must wind outwards so a scoop from either bank
        // enters the wall. Share one set of stone courses across seams.
        const wall=[a,b,[b[0],1.056,v],[a[0],1.056,v]];
        if(side<0)wall.reverse();
        stoneUV.push([uv.length,x,wall]);
        polygon(wall,base);
        const ring=d=>[point(i+.024,d),point(i+.976,d),
          point(i+.976,d,outer),point(i+.024,d,outer)];
        const face=ring(front),back=ring(v-side*.003);
        const draw=(pts,shade)=>polygon(side>0?pts:pts.reverse(),c,shade);
        draw(face.slice(),1);draw(back.slice().reverse(),.68);
        for(let k=0;k<4;k++){
          const m=(k+1)%4;
          draw([back[k],back[m],face[m],face[k]],k===0?.66:k===2?1:.82);
        }
      }
    }
    // Fine joins, darker than the raised voussoirs.
    for(const side of [-1,1])for(let k=-1;k<=1;k++){
      const v=side*(width+.009);
      box(x+k*.318,.986,v,.309,.105,.031,r.pick(stone));
    }
  }
  for(let j=0;j<=5;j++){
    const x=start+j*span;
    box(x,.493,0,.316,1.117,2*width,0xba976f);
    box(x,.147,0,.313,.299,.872,0xd3a671);
    for(const side of [-1,1]){
      const v=side*.424;
      const c=r.pick(stone);
      lathe(x,v,[[-.112,.186,.47],[.088,.195,.56],[.137,.197,.92],[.32,.191],[.37,.14],
        [.707,.113],[.936,.127],[1.062,.164]],c,6,.523);
      lathe(x,v,[[.239,.21],[.284,.21]],0xe6c59a,6,.523);
      for(const [y,radius] of [[.374,.148],[.684,.124],[.93,.137]]){
        lathe(x,v,[[y-.027,radius-.009,.75],[y-.016,radius],[y+.014,radius],[y+.019,radius-.007]],0xe6c59a,6,.523);
      }
      lathe(x,v,[[.998,.146,.81],[1.022,.176],[1.073,.181]],cream,6,.523);
    }
  }
  const length=5*span+.311;
  box(0,1.052,0,length,.054,.873,0x744c3c);
  box(0,1.096,0,length+.016,.056,.918,0xf3d79e);
  box(0,1.133,0,length,.019,.712,0x696578);
  for(let i=-7;i<=7;i++)box(i*.526,1.143,0,.236,.003,.013,0xffda77);
  for(const side of [-1,1]){
    const across=side*.37;
    box(0,1.143,.245*side,length,.003,.01,ivory);
    box(0,1.145,across,length,.078,.137,0xffddad);
    box(0,1.191,across,length,.057,.096,0xc2472e);
    for(let j=0;j<=5;j++){
      const x=start+j*span;
      box(x,1.218,across,.125,.265,.123,0xd39b62);
      box(x,1.344,across,.152,.058,.154,cream);
      box(x,1.389,across,.111,.038,.112,0xa23720);
      box(x,1.304,across,.137,.015,.138,0xa23720);
      if(j===1||j===4)lantern(p,x,across);
      if(!j)continue;
      const a=x-span;
      for(const y of [1.219,1.332])beam([a,y,across],[x,y,across],.045,.038,y<1.3?0x94372a:0xe24d2b);
      box(a+span/2,1.352,across,span-.14,.009,.036,brass);
      for(let k=1;k<9;k++)box(a+k*span/9,1.272,across,.021,.132,.023,0xad3729);
      for(let k=1;k<=8;k+=2){
        const middle=a+(k+.5)*span/9;
        beam([middle-.086,1.239,across],[middle+.086,1.313,across],.013,.014,0xaf382a);
        beam([middle+.086,1.239,across],[middle-.086,1.313,across],.013,.014,0xaf382a);
        box(middle,1.276,across,.031,.031,.032,brass);
      }
    }
  }
  uv.fill(.84);
  for(const [start,x,wall] of stoneUV){
    let k=start;
    for(const [u,h] of wall){
      uv[k++]=(364+(u-x)*198)/512;uv[k++]=(16+(h-.224)*247)/512;
    }
  }
  trafficCar(kit,...p.point(-.871,.124),angle,'hatch',0xdd3829,null,1.1425);
  trafficCar(kit,...p.point(1.052,-.128),angle+Math.PI,'camper',0x1d8195,null,1.1425);
  done();
}
export function roadside(scene,land){
  // Keep the bridge and its two vehicles in their original landmark.
  // Give the rest a smooth finish without copying them into the bridge.
  const bridge=scenery(land,37918),road=scenery(land);
  viaduct(bridge);
  bridge.finish(scene,'Lemon paving',{map:trafficPaint(true)});
  const vehicles=[
    [-5.613,-3.219,-.01,'wagon',0xfc8f29],
    [-10.432,3.508,-.376,'pickup',0x35aebb],
    [6.626,-3.026,-.087,'hatch',0xd8422e],
    [22.896,2.25,1.489,'wagon',0xebe5c9],
    [25.79,13.062,.39,'pickup',0x286e99],
    [-12.53,7.415,-1.55,'hatch',0xc2352d],
    [-21.223,-3.18,.02,'wagon',0x5ba566]
  ];
  for(const [i,args] of vehicles.entries())trafficCar(road,...args,i);
  waystones(road);
  road.finish(scene,'Lemon paving',{flatShading:false,roughness:.333,map:trafficPaint()});
}
