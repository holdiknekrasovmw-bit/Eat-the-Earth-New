import {melon} from './melon.js';
import {pizza} from './pizza.js';
import {icecream} from './icecream.js';
import {whisk} from './whisk.js';
import {star} from './star.js';
import {golden} from './golden.js';
import {Surface,TAU,PI,V,fade,mix} from './lib.js';

// All dimensions use the maker's frame in flatware.js. Work from the
// leading lip (y=0) towards the hand. The shank grows at the socket,
// so every model still sits in the same grip at the same gauge.
const sample=(n,fn)=>Array.from({length:n},(_,i)=>fn(i/(n-1),i));
const rows=fn=>[-1,-.22,.22,1].map((x,i)=>sample(13,t=>fn(t,x,i)));
const {cos,sin,pow,abs,sqrt,max,min,exp}=Math;
const bell=x=>exp(-x*x);
const start=-143;

// Pressed steel with an elliptical ferrule, a flatter waist and a
// pronounced central rib where the neck starts to bear weight.
function neck({steel,loft,base},end,wide,thick,offset,curve=0,tilt=0){
  const line=sample(31,t=>[
    mix(base,end,t),10.94+1.98*sin(PI*t)-2.81*sin(PI*t)**2+(wide-10.94)*t**4,
    5.1+(thick-5.1)*t**3-.66*sin(PI*t),.68-.22*t]);
  loft(steel,line,(y,x,z,u,v)=>{
    const t=(y-base)/(end-base),crease=bell((abs(u)-.68)*9)*sin(PI*t);
    const depth=offset*fade(0,1,t)-curve*sin(PI*t)**2;
    return {x,z:z+depth+v*(.83*(1-u*u)-crease*.45)+tilt*(y-end)*t*t,c:1-.14*crease};
  },48);
}
function knife({steel,loft,base}){
  const a=[ [base,10.9,5.2,0],[-151,9.8,4.5,.4],[-135,9.9,4.1,1],
    [-127,11.2,3.8,.4],[-120,15.6,3.1,-3],[-112,20.7,2.75,-7.2],
    [-99,24.4,2.4,-9],[-82,26.7,2.2,-9.8],[-53,28.5,2.04,-9.3],
    [-39,28.8,1.9,-8.4],[-27,27.7,1.83,-7],[-19,26.1,1.73,-5.8],
    [-12,23.2,1.65,-4.4],[-7,19.2,1.57,-3.5],[-3.2,13.5,1.41,-2.4],
    [-1.3,8.4,1.22,-1.6],[-.43,4.8,.85,-1.1],[-.12,1.35,.62,-.8] ];
  const center=new Map(a.map(([y,,,x])=>[y,x]));
  const bend=y=>5*fade(-139,-21,y);
  loft(steel,a.map(([y,w,h])=>[y,w,h,.38]),(y,x,z,u)=>{
    const k=fade(-143,-107,y),grind=.72*fade(-.46,-1,u)*k;
    const edge=bell((u+.531)*33)*k;
    return {x:x+center.get(y),z:bend(y)+z*(1-grind+.19*k*u),c:1-.13*edge-.1*grind};
  },80);
  return rows((t,k)=>{
    const y=mix(-61,-2,t);
    return V(k*(21-13*t**5)-mix(9,1.5,t),y,bend(y));
  });
}
function server(kit){
  const {steel,loft}=kit;
  // Offset neck and a full-width shoulder behind the ground edge.
  neck(kit,-149,20,3.45,15.9,6.42);
  const bend=y=>16+.000342*(y+149)**2;
  const shape=[[-157,16.35,4.23],[-150,24,3.68],[-144,47,3.21],[-138,67,2.9],
    [-133,74,2.69],[-128,77.4,2.57],[-123,77.8,2.5],[-119,77.1,2.47],
    [-112,73.7,2.39],[-91,61.2,2.32],[-71,48.2,2.17],[-48,34.2,2.06],
    [-25,20,1.89],[-10,10.44,1.69],[-5.4,7.3,1.61],[-2.3,5.2,1.47],[-.84,3.3,1.2],[-.19,1.31,.66]];
  loft(steel,shape.map(([y,w,h])=>[y,w,h,.333]),(y,x,z,u,v)=>{
    const edge=fade(.83,1,abs(u))*fade(-150,-108,y);
    const crease=.46*bell((abs(u)-.745)*27)*fade(-145,-122,y)*fade(-21,-72,y);
    return {x,z:bend(y)+z*(1-.53*edge)+.0007*x*x-crease*v,c:1-.146*crease};
  },88);
  return rows((t,k)=>{
    const y=mix(-79,-1.65,t),x=k*(2.3-.554*y);
    return V(x,y,bend(y)+.0007*x*x);
  });
}

// The inner and outer surfaces are one continuous turning. The rim
// curls over onto a narrower back, leaving a fine polished highlight.
// Rails are analytic samples of the same bowl, including the rolled lip.
function bowl(kit,ladle){
  const {steel}=kit;
  const [rx,ry,h,z,pitch,depth]=ladle?[133,87,76,27,-25,1.325]:[56.4,60,26.5,14.8,5.16,.951];
  const cy=-ry-1.22,wide=v=>rx*(ladle?1:1+.196*v);
  const lip=(u,v)=>z+pitch*v+(ladle?9:3.6)*(u*u+v*v);
  const k=sin(depth),c=cos(depth);
  const mid=r=>-h*(sqrt(max(0,1-(r*k)**2))-c)/(1-c);
  const surface=(u,v)=>V(wide(v)*u,cy+ry*v,lip(u,v)+mid(Math.hypot(u,v)));
  const profile=sample(32,t=>[sin(depth*t)/k,0,0,.858+.142*t]);
  const dz=ladle?1.37:1;
  profile.push([1,.11,.85],[1,.42,1.58],[1,1.29,1.82],[1,2.21,1.49],[1,2.68,.77],[1,2.9,-.068]);
  for(let j=31;j>=0;j--){
    const r=profile[j][0];profile.push([r,2.9*r,-2.7*dz,.913+.087*r]);
  }
  const count=112;
  let last;
  for(const [r,b,dz0,color] of profile){
    const begin=steel.pos.length/3;
    for(let j=0;j<count;j++){
      const angle=j*TAU/count,a=cos(angle),b2=sin(angle);
      const u=r*a,v=r*b2;
      const p=surface(u,v);
      steel.vert(p.x+a*b,p.y+b2*b*.75,p.z+dz0,j/count,0,color);
      if(last!==undefined){
        const n=(j+1)%count;
        steel.quad(last+j,begin+j,begin+n,last+n);
      }
    }
    last=begin;
  }
  const back=surface(0,-1);
  neck(kit,back.y+1.7,ladle?27:18,ladle?6.7:4.36,back.z-4.6,ladle?7:4.6,ladle?-.64:-.12);
  return rows((t,x)=>{
    const v=mix(ladle?.235:-.246,.986,t);
    const u=x*.77*sqrt(max(.001,1-v*v));
    return surface(u,v);
  });
}

function carvingFork(kit){
  const {steel,loft}=kit;
  const yoke=[ [kit.base,11.6,5.38],[-234,11,5.46],[-215,10.83,5.75],[-195,11.2,6.23],
    [-177,12.2,6.83],[-165,15.3,7.1],[-158,20.6,7.49],[-151,26.8,7.5],
    [-145,30.5,7.24],[-142,30.82,6.99],[-139,27.73,6.41],[-137,20.46,5.2] ];
  const bend=y=>-8.9*fade(-229,-143,y)+17*fade(-162,-24,y)+12.7*fade(-109,-1,y)**2;
  loft(steel,yoke.map(([y,w,h])=>[y,w,h,.69]),(y,x,z,u,v)=>{
    const t=fade(-200,-141,y);
    return {x,z:bend(y)+z+v*(1-abs(u))*t*1.1};
  },60);
  const forkAt=y=>17.98+13.9*fade(-159,-119,y)-6.61*fade(-85,0,y);
  for(const side of [-1,1]){
    const sections=[[-151,9.31,6.9],[-147,9.6,7.12],[-143,9.42,7.21],[-139,8.98,7],
      ...sample(35,t=>[mix(-136,-9,t),8.43-6.37*t**1.37,6.83-5.12*t**1.33]),
      [-5.3,1.54,1.46],[-2,1.08,1.01],[-.89,.71,.65],[-.38,.39,.35],[-.08,.153,.14]];
    loft(steel,sections.map(([y,w,h])=>[y,w,h,.71]),(y,x,z,u,v)=>{
      const edge=fade(-9,-117,y);
      return {x:side*forkAt(y)+x,z:bend(y)+z+edge*v*(1-u*u)*.7,
        c:.93+.07*fade(-146,-121,y)};
    },42);
  }
  return rows((t,x,i)=>{
    const y=mix(-90,-2.3,t);
    return V(Math.sign(x)*forkAt(y)+(i%2?1:-1)*(.48+2.2*fade(-7,-80,y)),y,bend(y));
  });
}

// Spring jaws pivot at the joint in the shank. Form each scalloped
// contact pad by widening the same sheet, including its inner ridges.
function tongs(kit){
  const {steel,loft,moving}=kit;
  const base=-235;
  neck(kit,base+7,14.6,8.7,1.3);
  const hub=V(0,base,1.3);
  function pin(z,r,h){
    const n=48,levels=sample(13,t=>[r*sin(PI*t),z-h*cos(PI*t)]);
    let last;
    for(const [rad,depth] of levels){
      const begin=steel.pos.length/3;
      for(let i=0;i<n;i++){
        const t=TAU*i/n;
        steel.vert(rad*cos(t),base+rad*sin(t)*.71,depth,i/n,0,1);
        if(last!==undefined){
          const k=(i+1)%n;
          steel.quad(last+i,last+k,begin+k,begin+i);
        }
      }
      last=begin;
    }
  }
  pin(1.3,16.55,11);pin(10.91,7.18,2.72);
  const spread=y=>8.65+35.8*fade(-234,-72,y)-29*fade(-61,2,y);
  const lift=y=>1.5+12*fade(-165,-13,y);
  const pad=y=>fade(-100,-56,y)*fade(1,-23,y);
  for(const sign of [-1,1]){
    const sheet=new Surface();
    moving.push({s:sheet,side:sign,pivot:hub});
    const layers=sample(102,t=>{
      const y=mix(base-4,-.16,t);
      const f=pad(y),scallop=(.5+.5*cos(.397*y))*fade(-90,-66,y);
      const tip=1-.61*fade(-15,0,y);
      return [y,(4.97-1.81*t)*tip,(5.95+8*t+f*(21.9-3.6*scallop))*tip,.57];
    });
    loft(sheet,layers,(y,x,z,u,v)=>{
      const crown=pad(y),bite=bell((abs(v)-.76)*24);
      const ribs=bell(sin(y*.392)*3)*fade(-55,-30,y)*fade(0,-8,y);
      const inward=fade(.34,.9,-u*sign);
      return {x:sign*(spread(y)-crown*(10.86*v*v+1.6*bite)-1.7*ribs*inward)+x,z:lift(y)+z,
        c:1-.13*inward*ribs-.115*crown*bite};
    },42);
  }
  return rows((t,x,i)=>{
    const y=mix(-73,-1.7,t),sign=Math.sign(x);
    return V(sign*(spread(y)-1.96*pad(y)),y,lift(y)+(i%2?1:-1)*(2.47+9*pad(y)));
  });
}

// A folded steel turner and a pressed digging blade. Raised shoulders
// on the shovel retain the load. The blade and its underside share a
// thin ground bevel around the cutting edge.
function wideBlade(kit,spade){
  const {steel,loft}=kit;
  const wide=spade?165:112,heel=spade?226:187;
  const bend=(x,y)=>{
    const u=abs(x/wide),v=fade(-heel,-heel*.48,y);
    const edge=spade?(37*u**3.74+14*u**9)*(1-.71*fade(-74,-1,y)):1.87*u*u;
    const rib=spade?bell(u*7.5)*10*fade(-.16*heel,-.77*heel,y):0;
    return (spade?12:23)+edge+rib+(spade?21:5.5)*fade(-.61*heel,0,y)**2+(1-v)*(spade?13:3);
  };
  const half=y=>{
    const a=fade(-heel-18,-heel*.775,y);
    const t=fade(-heel*.54,0,y);
    const outer=spade?(.915+.085*fade(-heel,-.47*heel,y)-.073*t*t):1;
    const bottom=spade?1-.72*fade(-32,1,y)**1.76:1-.088*fade(-17,0,y)**2;
    return (17.5+(wide*outer-17.5)*a)*bottom;
  };
  const top=-heel-14;
  const sheet=(y,x,z)=>{
    const u=abs(x/half(y));
    const edge=fade(.89,1,u)*fade(-heel,-heel*.65,y);
    const grind=fade(-14,0,y);
    const swage=spade?.9*bell((abs(x/wide)-.76)*51):.72*bell((abs(x/wide)-.888)*47);
    return {x,z:bend(x,y)+z*(1-.40*edge)*(1-.63*grind)-swage,c:1-.116*swage-.063*edge};
  };
  const thick=y=>(spade?3.24:2.28)+1.8*fade(-heel*.63,top,y);
  const out=(a,b,n)=>sample(n,t=>{
    const y=mix(a,b,t);
    return [y,half(y),thick(y),.24];
  });
  neck(kit,top+21,spade?24:21,spade?9.55:4.2,bend(0,top)-4,spade?-3.4:12.6,spade?-.049:-.141);
  if(spade){
    loft(steel,out(top,-.42,72),sheet,108);
    // The ferrule flares onto the heel and is pressed into a long
    // triangular socket. Two shallow ribs run into the dished face.
    const socket=sample(34,t=>[mix(top-33,-108,t),15+15*sin(PI*t)**2-12*t**3,5+2*sin(PI*t)-4.72*t**2,.65]);
    loft(steel,socket,(y,x,z,u,v)=>({x,z:bend(x,y)+z-4+6*fade(top,-170,y)+.56*v*(1-u*u)}),46);
  }else{
    // Three true through-slots. Share the front and back vertices
    // before and after each slot so that steel reflections continue
    // across the heel and the tip without transverse ghost seams.
    const a=-126,b=-41;
    const centers=[-54,0,54],r=8.94;
    const aperture=y=>r*sqrt(max(0,1-(max(0,1-min(y-a,b-y)/8.4))**2));
    const lines=[...sample(31,t=>mix(top,a,t)),...sample(13,t=>a+8.4*(1-cos((1+t*12)*PI/26))),
      ...sample(13,t=>b-8.4*(1-sin(t*12*PI/26))),...sample(18,t=>mix(b,-.18,t))];
    const steps=[0,.013,.044,.09,.18,.29,.40,.50,.60,.71,.82,.91,.956,.987,1];
    let prev;
    for(const y of lines){
      const gap=aperture(y),w=half(y),h=thick(y);
      const row=[];
      for(let i=0;i<4;i++){
        const left=i===0?-w:centers[i-1]*w/wide+gap;
        const right=i===3?w:centers[i]*w/wide-gap;
        const bars=steps.map((t,j)=>{
          if(i&&!j&&!gap)return row.at(-1).at(-1);
          const x=mix(left,right,t);
          const outer=!i&&t<.5||i===3&&t>.5;
          const edge=fade(.038,0,min(t,1-t))*(outer?1:fade(.001,.87,gap));
          const end=1-.55*fade(-1.86,-.18,y);
          const v=sign=>{
            const q=sheet(y,x,sign*(1-.38*edge)*end*h);
            return steel.vert(x,y,q.z,0,0,q.c*(1-.09*edge));
          };
          return [v(1),v(-1)];
        });
        row.push(bars);
        for(let j=1;j<bars.length;j++){
          const [c,d]=bars[j-1],[e,f]=bars[j];
          if(!prev)steel.quad(c,d,f,e);
          else{
            const [g,h]=prev[i][j-1],[k,m]=prev[i][j];
            steel.quad(g,k,e,c);steel.quad(h,d,f,m);
          }
          if(y===lines.at(-1))steel.quad(c,e,f,d);
        }
        if(prev){
          for(const side of [0,-1]){
            const [u,v]=prev[i].at(side),[p,q]=bars.at(side);
            if(!gap&&!aperture(prev.y)&&(side===0?i>0:i<3))continue;
            if(!side)steel.quad(u,p,q,v);else steel.quad(u,v,q,p);
          }
        }
      }
      row.y=y;
      prev=row;
    }
  }
  return rows((t,k,i)=>{
    const y=mix(spade?-84:-76,-1.66,t);
    const x=spade?k*half(y)*.7:Math.sign(k)*((i===0||i===3)?82:27);
    return V(x,y,bend(x,y));
  });
}

const advancedHeads={melon,pizza,icecream,whisk,star,golden};
export function kitchenHead(item,loft,band){
  const steel=new Surface(),moving=[];
  const {id}=item,extension=(item.length-187)/.57;
  const kit={steel,moving,loft,base:start-extension};
  const rails=advancedHeads[id]?advancedHeads[id](kit):id==='mint'?knife(kit):id==='cherry'||id==='tide'?bowl(kit,id==='tide'):
    id==='honey'?server(kit):id==='plum'?carvingFork(kit):id==='tongs'?tongs(kit):wideBlade(kit,id==='ember');
  // The straight rolled collar on the original fork stays fixed.
  for(let j=1;j<steel.pos.length;j+=3)steel.pos[j]+=extension;
  for(const v of rails.flat())v.y+=extension;
  band(steel,-136.6,13.48,9.68,11.7,1.54);
  band(steel,-129.4,12,8.78,3.3,.98);
  const pieces=[{geometry:steel.geometry(),pivot:V(),name:item.name}];
  for(const {s,pivot,side,axis,spin,sweep,name} of moving){
    const g=s.geometry().translate(-pivot.x,-pivot.y,-pivot.z);
    pieces.push({geometry:g,pivot:pivot.clone().add(V(0,extension,0)),name:name||'Spring jaw',side,axis,spin,sweep});
  }
  for(const {geometry:g} of pieces){g.computeBoundingBox();g.computeBoundingSphere()}
  return {rails,pieces};
}
