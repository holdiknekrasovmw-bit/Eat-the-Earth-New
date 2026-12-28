import * as T from 'three/webgpu';
import { G, front, walkZ, pathZ, lipZ, gutterZ, apron, crossZ, courtEntry } from './plan.js';
import { Surface, PI, half, rng, mix, fade, clamp, group, box, mesh, cache, cyl, shade, mat, tint } from './lib.js';

const concreteScale=3.65;
export function groundMaterials(tex){
  const make=(map,bumpScale,roughness=.86)=>new T.MeshStandardMaterial({map,bumpMap:map,bumpScale,roughness,vertexColors:true});
  const road=make(tex.road,.44,.92),stone=make(tex.pavement,.38,.89);
  const grass=make(tex.turf,.39,.97),mulch=make(tex.bark,.47,.98);
  return {road,stone,grass,mulch};
}
function grid(s,x0,z0,x1,z1,y,nx,nz,size,albedo,off=0){
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const x=mix(x0,x1,i/nx),z=mix(z0,z1,j/nz);
    const col=typeof albedo==='function'?albedo(x,z):albedo;
    const k=s.vert(x,typeof y==='number'?y:y(x,z),z,x/size+off,-z/size+off*.4,col);
    if(i&&j)s.quad(k-nx-2,k-1,k,k-nx-1);
  }
}
// Keep a small spoon cut local. With one 120 m triangle the cutter has
// to keep dividing the whole curb on both sides of a tiny mouthful.
const curbShapes=cache();
function longCurb(parent,x,y,z,w,h,d){
  const geometry=curbShapes(w,()=>new T.BoxGeometry(1,1,1,Math.ceil(w/.85),1,1));
  const edge=mesh(parent,geometry,0xa69f92,x,y,z,false);
  edge.scale.set(w,h,d);
}
export function roadways(scene,m){
  const base=box(scene,0x6d6857,0,-.116,0,120,.145,180);
  base.castShadow=false;base.name='Subgrade';
  const s=new Surface(),r=rng(789);
  const band=(x,z)=>{
    const edge=fade(3.32,3.745,Math.abs(x));
    const lane=Math.abs(x+Math.sin(z*.15)*.083);
    const wear=Math.exp(-(((lane-1.02)/.39)**2))+.92*Math.exp(-(((lane-2.72)/.36)**2));
    const vignette=fade(42.4,37.9,Math.abs(z));
    return (1+.021*Math.sin(.72*x+z*.74)+.016*Math.cos(.91*x-.34*z)+r.range(-.014,.014))
      *(1-vignette*(.14*edge+wear*.05));
  };
  grid(s,-3.74,-42.4,3.74,42.4,0,48,230,6.72,band);
  for(const side of [-1,1]){
    const a=side*crossZ;
    // At the outer curb the 34 cm concrete gutter owns the surface.
    // Both meshes meet on the same Float32 boundary, without an
    // asphalt layer underneath it fighting for depth or a second bite.
    const seam=4.1-.34;
    grid(s,-60,a-(side<0?seam:4.1),60,a+(side>0?seam:4.1),0,142,14,4.15,()=>r.range(.90,1.03));
    for(const d of [-1,1]){
      grid(s,d<0?-60:3.74,side<0?-42.4:39.8,d<0?-3.74:60,side<0?-39.8:42.4,-.012,52,3,4.15,.95);
    }
  }
  s.finish(scene,m.road,false).name='Road surface';
  // Close the centimetres of raised lawn at the rim of the housing plot.
  // The four roads meet the country lanes at exactly y=0.
  const verge=new Surface();
  function lip(x,z,dx,dz,n){
    for(let i=0;i<=n;i++){
      const k=verge.vert(x+dx*i/n,-.058,z+dz*i/n,i,0,.51);
      verge.vert(x+dx*i/n,.137,z+dz*i/n,i,.24,.91);
      if(i)verge.quad(k-2,k-1,k+1,k);
    }
  }
  for(const sign of [-1,1]){
    lip(-60*sign,90*sign,120*sign,0,120);
    lip(60*sign,90*sign,0,-39.4*sign,40);
    lip(60*sign,42.4*sign,0,-84.8*sign,85);
    lip(60*sign,-50.6*sign,0,-39.4*sign,40);
  }
  verge.finish(scene,m.grass,false).name='Matcha turf';
  // Curbs and sidewalks returning into the two cross streets.
  for(const side of [-1,1]){
    const z=side*crossZ;
    const other=group(scene,0,0,z+side*4.1);
    other.rotation.y=side>0?PI:0;
    const far=new Surface();
    grid(far,-60,-.2,60,0,.144,80,1,concreteScale,.85);
    grid(far,-60,-3.80,60,-2.19,.144,80,3,concreteScale,.92);
    grid(far,-60,0,60,.34,0,80,1,concreteScale,.75);
    far.finish(other,m.stone,false).name='Lemon paving';
    longCurb(other,0,.059,-.088,120,.163,.176);
    const turf=new Surface();
    grid(turf,-60,-39.4,60,-3.8,G-.006,128,36,3.7,()=>r.range(.74,.94));
    grid(turf,-60,-2.2,60,-.20,G-.006,140,2,2.4,.87);
    turf.finish(other,m.grass,false).name='Matcha turf';
    for(const sign of [-1,1]){
      const sect=group(scene,sign*6.70,0,side*39.8);
      sect.scale.set(sign,1,side);
      const strip=new Surface(),lawn=new Surface();
      // Radius 2.60 m at the asphalt. Use a smaller radius for the inside of the turn.
      for(let i=0;i<=22;i++){
        const t=half*i/22;
        const pt=(radius,y,c)=>{
          const x=-Math.cos(t)*radius,z=Math.sin(t)*radius;
          return strip.vert(x,y,z,x/2.8,z/2.8,c);
        };
        const k=pt(2.96,0,.74);pt(2.6,-.012,.49);pt(2.6,.113,.65);pt(2.575,.14,1);pt(2.42,.14,.88);
        if(i)for(let j=0;j<4;j++)strip.quad(k-5+j,k+j,k+j+1,k-4+j);
      }
      grid(strip,0,2.6,53.3,2.94,-.002,40,1,2.8,.73);
      // End the straight concrete at the tangent. Running it across the
      // mouth of each court exposed a square corner through the turn.
      const {cx,halfRoad,bend}=courtEntry,middle=cx-6.7,radius=halfRoad+bend;
      const runs=sign===side?[[0,middle-radius],[middle+radius,53.3]]:[[0,53.3]];
      for(const [a,b] of runs){
        grid(strip,a,2.42,b,2.6,G,Math.ceil((b-a)/1.34),1,2.8,.91);
        longCurb(sect,(a+b)/2,.061,2.51,b-a,.155,.175);
        grid(strip,Math.max(a,1.25),-1.25,b,.35,G+.004,Math.ceil((b-a)/.9),1,2.8,.91);
      }
      grid(lawn,1.25,-1.26,53.3,2.44,G-.018,128,5,2.8,.81);
      grid(lawn,-2.42,-1.26,1.25,2.42,G-.02,9,8,2.7,.97);
      // Cut the grass back to the arc so it never spills into the road.
      for(let j=0;j<lawn.pos.length;j+=3){
        const dx=Math.min(0,lawn.pos[j]),dz=Math.max(0,lawn.pos[j+2]),len=Math.hypot(dx,dz);
        // Preserve the straight portion of either coordinate. A rounding
        // error at z=2.416 used to fold an entire row back to x=0.
        if(len>2.416){
          const trim=2.416/len-1;
          lawn.pos[j]+=dx*trim;lawn.pos[j+2]+=dz*trim;
        }
      }
      lawn.finish(sect,m.grass,false).name='Matcha turf';
      // The return geometry is mirror-imaged to make four corners.
      const corner=strip.finish(sect,m.stone,false);
      corner.name='Lemon paving';corner.material=m.corner??=m.stone.clone();
      m.corner.side=T.DoubleSide;
    }
  }
}
function slab(s,x0,z0,x1,z1,y,scale=1,seed=0,depth=.016){
  const corner=.005,b=.026;
  const ring=(inset,dy,col)=>{
    const x=x0+inset,X=x1-inset,z=z0+inset,Z=z1-inset;
    const k=s.pos.length/3;
    for(const [a,c] of [[x,z],[x,Z],[X,Z],[X,z]]){
      const u=a/concreteScale+seed*.36,v=-c/concreteScale-seed*.71;
      s.vert(a,y+dy,c,u,v,col*scale);
    }
    return k;
  };
  const join=(a,k)=>{for(let i=0;i<4;i++)s.quad(a+i,a+(i+1)%4,k+(i+1)%4,k+i)};
  const outer=ring(corner,-depth,.27),edge=ring(b,0,1.055);
  join(outer,edge);
  const inner=ring(.082,.0004,.94);
  join(edge,inner);
  s.quad(inner,inner+1,inner+2,inner+3);
}
function stones(parent,s,m){const a=s.finish(parent,m.stone,false);a.name='Lemon paving';return a}
function curb(p,s,r,last){
  // A cast concrete gutter with a rounded nose and a curb cut at the driveway.
  const profile=[
    [lipZ-.19,0,.81],[lipZ-.026,0,1],[lipZ-.009,-.009,.99],
    [lipZ,-.026,.87],[lipZ,-G-.009,.55],[lipZ+.053,-G-.007,.54],
    [gutterZ-.013,-G-.002,.71],[gutterZ,-G,.45]
  ];
  for(let i=0;i<10;i++){
    const start=-10+2*i,end=start+2;
    let lo=Math.max(start,last.min),hi=Math.min(end,last.max);
    if(hi-lo<.01)continue;
    const cuts=[lo,lo+.014,...[2.44,3.27,7.93,8.76].filter(x=>x>lo+.02&&x<hi-.02),hi-.014,hi];
    const color=r.range(.85,.99);
    for(let j=0;j<cuts.length;j++){
      const x=cuts[j],a=apron(x),seam=j===0||j===cuts.length-1;
      const k=s.pos.length/3;
      for(let t=0;t<profile.length;t++){
        const [z,h,v]=profile[t];
        const dy=t<4?h*(1-.66*a)-.124*a:h;
        s.vert(x,dy-(seam?.003:0),z,x/2.6,t*.09,v*color*(seam?.68:1));
        if(j&&t)s.quad(k-8+t-1,k-8+t,k+t,k+t-1);
      }
    }
  }
}
export function parcelPaving(p,q,m){
  const s=new Surface(),r=rng(99+q.id*4343);
  const dir=q.side*(q.mirror?-1:1);
  const min=q.center*dir===-30?-9.8:-10,max=q.center*dir===30?9.8:10;
  curb(p,s,r,{min,max});
  // Sidewalk joints and the expansion seams down the drive.
  const y=.007;
  for(let i=0;i<12;i++){
    const x=i*20/12-10;
    slab(s,x,pathZ,x+20/12,walkZ,y,r.range(.9,1.025),i+q.id*17);
  }
  const seamColor=0x827568;
  box(p,seamColor,0,-.043,9.048,20,.07,1.60).castShadow=false;
  for(let i=0;i<5;i++){
    const z=i*pathZ/5;
    slab(s,-3,z,-1.4,z+pathZ/5,y,r.range(.88,1.02),i+5);
  }
  box(p,seamColor,-2.2,-.044,pathZ/2,1.6,.074,pathZ).castShadow=false;
  for(let j=0;j<3;j++)for(let i=0;i<2;i++){
    const z=j*pathZ/3,x=3.3+i*2.3;
    slab(s,x,z,x+2.3,z+pathZ/3,y,r.range(.855,.965),j*2+i);
  }
  box(p,seamColor,5.6,-.043,pathZ/2,4.6,.074,pathZ).castShadow=false;
  for(let i=0;i<4;i++){
    for(let j=0;j<=8;j++){
      const v=j/8;
      for(let k=0;k<=6;k++){
        const u=(i+k/6)/4;
        const x=5.6+(u-.5)*(4.6+1.72*v);
        const z=mix(walkZ,lipZ-.189,v);
        const h=mix(y,-.124*apron(x),v);
        const n=s.vert(x,h,z,x/concreteScale,z/concreteScale,k===0||k===6?.7:.89);
        if(k&&j)s.quad(n-8,n-1,n,n-7);
      }
    }
  }
  stones(p,s,m);
}
export function baseLawn(p,q,m){
  const g=new Surface(),r=rng(845+q.id*31);
  const hue=tint([0xf2ffe0,0xfaffdd,0xeaffed,0xfaffed,0xe4fff8,0xfffff2,0xf6ffeb,0xf5fff1][q.id],1.05);
  function field(x0,z0,x1,z1,verge){
    const nx=Math.ceil((x1-x0)*4),nz=Math.ceil((z1-z0)*4);
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      const t=i/nx,v=j/nz;
      const x=mix(x0,x1,t)+(verge?v*(x1>7&&x0>7?.86:-.86)*(x0>7?(1-t):t):0);
      const z=mix(z0,z1,v),edge=Math.min(i,nx-i,j,nz-j);
      let c=.94+.048*Math.sin(x*4.5+q.id)+.03*Math.sin(1.53*z+q.id+Math.sin(x))+.04*Math.cos(2*x+z)+r.range(-.026,.026);
      if((j===0||j===nz||i===0||i===nx)&&Math.abs(x)<9.999)c*=.76;
      if(!verge)c*=.67+.33*fade(0,1.75,z);
      const y=edge===0?-.009:-.001+r.range(-.004,.003);
      const k=g.vert(x,y,z,x/4.61,-z/4.61,hue.clone().multiplyScalar(c));
      if(i&&j)g.quad(k-nx-2,k-1,k,k-nx-1);
    }
  }
  field(-10,0,-3,pathZ,false);field(-1.4,0,3.30,pathZ,false);field(7.90,0,10,pathZ,false);
  field(-10,walkZ,3.3,lipZ-.19,true);field(7.9,walkZ,10,lipZ-.19,true);
  grid(g,-10,-43.8,10,0,-.013,38,18,3.1,()=>r.range(.62,.82));
  g.finish(p,m.grass,false).name='Matcha turf';
}
