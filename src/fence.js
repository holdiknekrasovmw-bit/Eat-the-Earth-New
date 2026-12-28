import * as T from 'three/webgpu';
import { TAU, PI, half, group, box, cyl, ball, shade, mat, rng, Surface, tint, metal, tex } from './lib.js';

import {food} from './static.js';

let grain;
export function timber(c){
  if(!grain){
    const r=rng(7494);
    grain=tex(256,512,(g,w,h)=>{
      g.fillStyle='#f2f2f2';g.fillRect(0,0,w,h);
      for(let i=0;i<510;i++){
        const x=r()*w,y=r()*h;
        g.lineWidth=.23+2*r()**2;
        g.strokeStyle=i%2?'rgba(255,255,255,.29)':'rgba(62,36,20,.06)';
        g.beginPath();g.moveTo(x,y-193);g.bezierCurveTo(x-6,y-55,x+4,y-9,x,y+223);g.stroke();
      }
      for(let i=0;i<9;i++){
        const x=r()*w,y=r()*h;
        g.strokeStyle='rgba(53,34,28,.095)';
        for(let j=1;j<=3;j++){g.beginPath();g.ellipse(x,y,j*1.6,j*5,0,0,TAU);g.stroke()}
      }
    },true);
  }
  return mat(c,.87,0,{map:grain});
}

// A painted rail and its darker lower strip are one piece of wood.
// Meet at one edge without a second face inside the rail. Otherwise the
// two colours fight for depth as the fork bends and separates the trim.
const railSides=new Map();
function joinRail(mesh,side){
  if(!railSides.has(side)){
    const g=mesh.geometry.clone();
    g.clearGroups();
    g.setIndex(Array.from(g.index.array).filter(i=>g.attributes.normal.getY(i)!==side));
    railSides.set(side,g);
  }
  mesh.geometry=railSides.get(side);
}

// A fence runs along the segment from a to b. The boards face local +Z.
export function fence(p,a,b,{style='picket',height=1.02,color=0xfff8e8,seed=522,postSpacing=2.02,low=false}={}){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  const g=group(p,a[0],0,a[1],-Math.atan2(dz,dx),'Garden fence');
  food(g,'fence',{length:len});
  const r=rng(seed),n=Math.max(1,Math.round(len/postSpacing)),bay=len/n;
  const surface=new Surface(),m=timber(color),solid=style==='cedar',ranch=style==='rail';
  const beamC=tint(color,solid?.77:.89);
  const st=solid?.128:.132;
  const timberData=g.foodTag.timber={bay,bays:n,st,height,low,solid,ranch,rails:[],post:[]};
  for(let i=0;i<=n;i++){
    const x=i*bay;
    function post(paint,y,width,h){
      box(g,paint,x,y,0,width,h,width);
      if(!i)timberData.post.push([y,width*.5,h*.5]);
    }
    post(m,height*.504-.014,st,height*1.015+.028);
    if(low)continue;
    post(m,height*1.018,st*1.21,.038);
    cyl(g,m,x,height*1.018+.045,0,st*.835,.06,4,.017).rotation.y=PI*.25;
    if(!solid&&!ranch){
      post(beamC,height*.926,st+.016,.023);
      post(m,height*.89,st+.009,.012);
      shade(g,x,.008,0,.5,.55,.41);
    }
  }
  for(const y of (ranch?[.23,.546,.853]:[.195,.69])){
    const center=height*y;
    if(ranch||low){
      const h=ranch?.127:.082,d=ranch?.052:.055;
      box(g,m,len/2,center,-.014,len,h,d);
      timberData.rails.push([center,h*.5,d*.5]);
    }
    else{
      joinRail(box(g,m,len/2,center+.00225,-.014,len,.0775,.055),-1);
      joinRail(box(g,beamC,len/2,center-.042,-.014,len,.011,.055),1);
      timberData.rails.push([center-.00325,.04425,.0275]);
    }
  }
  if(ranch)return g;
  const count=Math.max(2,Math.round((bay-st-.031)/(solid?.173:.177)));
  const pw=(bay-st-.012)/count,h=solid?height*.982:height*.915;
  const dw=(solid?.484:.295)*pw;
  // Keep the actual plank outlines for cuts. On a long fence the
  // silhouette cache can be wider than the gap between two boards.
  const panels=[];
  Object.assign(timberData,{pw,count,panels});
  const wood=new T.Color(color);
  const fastener=metal(0xa6a4a0);
  for(let i=0;i<n;i++)for(let j=0;j<count;j++){
    const x=bay*i+st*.5+.006+pw*(j+.5),b=(j+.5)/count;
    const y=h+r.range(-.014,.012)-(solid?0:Math.sin(PI*b)*.072);
    const z=solid?.02:.03;
    const off=r(),shift=r.range(-.002,.003),tone=wood.clone().multiplyScalar(r.range(solid?.81:.936,1.01));
    const edge=solid?.035:.105;
    const poly=[[-dw,.037],[dw,.037],[dw+shift,y-edge],[solid?dw*.43:0,y],...solid?[[-dw*.43,y]]:[],[-dw+shift,y-edge]];
    panels.push({x,poly});
    function pt(v,depth,f,du=0,dv=0){
      const s=poly[v];
      return surface.vert(x+s[0],s[1],depth,(s[0]+du)*3+off,s[1]+dv,tone.clone().multiplyScalar(f*(s[1]<.1?.66:1)));
    }
    const N=poly.length;
    for(const front of [true,false]){
      const k=surface.pos.length/3;
      for(let v=0;v<N;v++)pt(front?v:N-1-v,front?z+.022:z-.014,front?1:.92);
      for(let v=1;v<N-1;v++)surface.tri(k,k+v,k+v+1);
    }
    for(let v=0;v<N;v++){
      const w=(v+1)%N;
      // Unfold each edge from the front at the same grain density.
      // The old side faces stretched one line of texels over the depth.
      const dx=poly[w][0]-poly[v][0],dy=poly[w][1]-poly[v][1],k=.036/Math.hypot(dx,dy);
      surface.quad(pt(v,z+.022,.82),pt(v,z-.014,.84,dy*k,-dx*k),
        pt(w,z-.014,.88,dy*k,-dx*k),pt(w,z+.022,.87));
    }
    if(!low&&!solid)for(let y of [.195,.69])cyl(g,fastener,x,height*y,z+.023,.0064,.004,5).rotation.x=half;
  }
  const boards=m.clone();boards.color.set(0xffffff);boards.vertexColors=true;
  surface.finish(g,boards);
  return g;
}
