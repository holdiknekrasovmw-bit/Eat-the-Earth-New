import * as T from 'three/webgpu';
import { PI, half, TAU, V, rng, group, box, ball, cyl, shade, mat, enamel, metal, mix, clamp, fade, Surface, tint, cache } from './lib.js';
import { pathZ, walkZ, lipZ, front } from './plan.js';
import { food } from './static.js';
import { fence } from './fence.js';
import { PlantBuffer } from './plant-buffer.js';
import { addTree, addBush, addFlowers } from './grove.js';

const mature=[
  [[-6.8,5.97,9.5,'maple'],[1.52,10.87,8,'birch']],
  [[-8.47,10.92,8.99,'maple'],[.95,5.25,5.12,'dogwood']],
  [[-4.47,5.36,9.95,'oak'],[-.76,10.87,7.7,'maple']],
  [[-7.56,10.94,8.54,'birch'],[.81,6.06,5.75,'blush']],
  [[-5.26,10.91,10.35,'oak'],[1.72,5.94,7.3,'birch']],
  [[-6.06,5.08,9.95,'maple'],[.3,10.91,9.1,'oak']],
  [[-5.38,10.91,9.13,'maple'],[.67,5.5,5,'blush']],
  [[-7.12,4.27,10,'oak'],[-.7,10.96,8.7,'birch']]
];
const cacheGrass=cache();
// Reuse broad, hand-shaped tufts across a lot. Positions wrap within a
// one-metre tile, then nonuniform scale and quarter turns break up repetition.
function grassTufts(lite){
  return cacheGrass(lite,()=>{
    const r=rng(2325),s=new Surface();
    const blade=[0x729e41,0xa4bc56,0x62923a,0x86a34b,0x57833c,0xafbc5d,0xabc96c,0x689341];
    for(let i=0;i<(lite?71:186);i++){
      const patch=i%4?i%9:i%53;
      const x=Math.sin(patch*19.16)*.325+(r()-.5)*.36,z=Math.cos(patch*8.53)*.32+(r()-.5)*.35,dir=r()*TAU;
      const height=r.range(.046,.121)*(i%23===0?1.34:1);
      for(let j=0;j<4;j++){
        const a=dir+j*2.34+r.range(-.62,.63);
        const u=Math.sin(a),v=Math.cos(a),d=r.range(.026,.078);
        const m=r.range(.009,.021);
        const base=tint(r.pick(blade),r.range(.47,.78)),tip=tint(r.pick(blade),r.range(1.15,1.48));
        const n=[.24*u,.97,.24*v];
        const X=x+u*d*.22,Z=z+v*d*.22;
        const b=s.vert(X-m*v,-.013,Z+m*u,0,0,base,n);
        s.vert(X+m*v,-.013,Z-m*u,0,0,base,n);
        s.vert(X+u*d+.006,height*r.range(.69,1.05),Z+v*d,0,0,tip,n);
        s.tri(b,b+2,b+1);
      }
    }
    const geo=s.geometry();
    geo.deleteAttribute('uv');
    const m=new T.MeshLambertMaterial({color:0xfdfff3,vertexColors:true});
    return {geo,m};
  });
}
function lawnDepth(parent,q,lite){
  const {geo,m}=grassTufts(lite);
  const r=rng(651+q.id*1902),patches=[];
  // The fringe is already triangulated, with explicit blade normals.
  const capacity=lite?6000:14000;
  const edge=new PlantBuffer(capacity,capacity),col=new T.Color();
  const palette=[0x6e9134,0x86a946,0x548131,0x8ba949].map(c=>new T.Color(c));
  function tile(x0,z0,x1,z1){
    const n=Math.ceil((x1-x0)/1.24),d=Math.ceil((z1-z0)/1.12);
    for(let i=0;i<n;i++)for(let j=0;j<d;j++){
      const w=(x1-x0)/n,depth=(z1-z0)/d;
      const turn=r.int(0,3),pos=V(x0+w*(i+.5),-.001,z0+depth*(j+.5));
      const scale=V(turn%2?depth:w,r.range(.73,1.12),turn%2?w:depth);
      const rot=new T.Quaternion().setFromAxisAngle(V(0,1,0),turn*half);
      patches.push(new T.Matrix4().compose(pos,rot,scale));
    }
  }
  function edgeLine(x0,z0,x1,z1){
    const l=Math.hypot(x1-x0,z1-z0);
    for(let j=0;j<l*(lite?8:19);j++){
      const f=r(),x=mix(x0,x1,f),z=mix(z0,z1,f);
      const h=r.range(.031,.105);
      for(let k=0;k<r.int(2,4);k++){
        const a=r()*TAU,u=Math.sin(a),v=Math.cos(a),nx=u*.13,nz=v*.13;
        const w=r.range(.011,.022),bx=x+u*.015,bz=z+v*.015;
        col.copy(r.pick(palette)).multiplyScalar(r.range(.65,.84));
        const i=edge.point(bx-w*v,-.016,bz+w*u,nx,.984,nz,col,0,0);
        edge.point(bx+w*v,-.016,bz-w*u,nx,.984,nz,col,0,0);
        edge.point(bx+u*.035,h*r.range(.64,1.22),bz+v*.035,nx,.984,nz,col.multiplyScalar(1.6),0,0);
        edge.tri(i,i+2,i+1);
      }
    }
  }
  for(const [lo,hi] of [[-9.98,-3.01],[-1.39,3.29],[7.91,9.98]]){
    tile(lo,.32,hi,pathZ-.02);
    edgeLine(lo,pathZ-.022,hi,pathZ-.022);
    for(const x of [lo,hi])if(Math.abs(x)<9.91)edgeLine(x,.3,x,pathZ-.02);
  }
  for(const [lo,hi] of [[-9.91,2.43],[8.78,9.91]]){
    tile(lo,walkZ+.01,hi,lipZ-.206);
    for(const z of [walkZ+.021,lipZ-.22])edgeLine(lo,z,hi,z);
  }
  edgeLine(3.26,walkZ,2.42,lipZ-.22);
  edgeLine(7.94,walkZ,8.8,lipZ-.22);
  const fringe=new T.Mesh(edge.geometry(),m);
  fringe.name='Fringe grass';fringe.receiveShadow=true;
  parent.add(fringe);
  // All parcels share blade data but have an independent draw range.
  const field=new T.BufferGeometry();
  for(const [name,data] of Object.entries(geo.attributes))field.setAttribute(name,data);
  field.setIndex(geo.index);
  const clumps=new T.InstancedMesh(field,m,patches.length);
  const tones=[1.04,1,1.03,.93,.99,.97,1.08,.89];
  for(let i=0;i<patches.length;i++){
    clumps.setMatrixAt(i,patches[i]);
    clumps.setColorAt(i,tint(0xffffff,tones[q.id]*r.range(.93,1.04)));
  }
  clumps.receiveShadow=true;clumps.castShadow=false;
  clumps.name='Cut lawn';clumps.computeBoundingSphere();parent.add(clumps);
}
// Build a raised earth patch using an irregular border in plan.
function plantingBed(p,m,x,z,w,d,r,edge='none',height=.071){
  const bed=group(p,0,0,0,0,'Planting bed');
  food(bed,'bed',{flavor:'cocoa'});
  const soil=new Surface(),n=32;
  const y=r()*TAU;
  const points=[];
  for(let i=0;i<n;i++){
    const a=i*TAU/n,k=1+.052*Math.sin(3*a+y)+.038*Math.cos(5*a);
    points.push([x+Math.sin(a)*w*.5*k,z+Math.cos(a)*d*.5*k]);
  }
  const center=soil.vert(x,height+.024,z,x,-z,.8);
  for(const [dx,dz] of points){
    soil.vert(mix(x,dx,.86),height,mix(z,dz,.86),mix(x,dx,.86),-mix(z,dz,.86),r.range(.85,1.12));
    soil.vert(dx,-.007,dz,dx,-dz,.56);
  }
  const base=soil.vert(x,-.008,z,x,-z,.58);
  for(let i=0;i<n;i++){
    const a=i*2+1,b=(i+1)%n*2+1;
    soil.tri(base,b+1,a+1);
    soil.tri(center,a,b);soil.quad(a,a+1,b+1,b);
    if(edge==='stones'){
      const [dx,dz]=points[i];
      const c=r.pick([0x988476,0xc5b5a0,0x867469,0xb5a798,0x9e9782]);
      const pebble=group(p,0,0,0,0,'Garden stone');
      food(pebble,'detail',{flavor:i%2?'caramel':'vanilla'});
      const stone=ball(pebble,tint(c,r.range(.86,1.06)),dx,r.range(.02,.05),dz,r.range(.079,.129),r.range(.062,.103),r.range(.086,.132),7);
      stone.rotation.y=TAU*r();stone.rotation.z=r.range(-.31,.37);
    }
  }
  soil.finish(bed,m.mulch,false);
}
function hedges(p,q,map,r){
  const style=[0,1,0,2,1,0,0,2][q.id];
  const pos=q.side*(q.mirror?-1:1),outer=q.center*pos===-30;
  const options={height:.956,style:style===2?'rail':'picket',seed:85+q.id,color:style===2?0xcaa37a:0xfffbec};
  function run(x0,z0,x1,z1,opt){
    const f=fence(p,[x0,z0],[x1,z1],opt);
    f.foodTag.blocks.push(map.rect(p,x0-.046,z0-.046,x1+.046,z1+.046));
  }
  if(style){
    const edge=outer?-8.33:-9.24;
    for(const [x0,x1] of [[edge,-3.21],[-1.20,3.08]])run(x0,7.38,x1,7.38,options);
    run(edge,1.77,edge,7.217,options);
    if(style===1){
      for(const x of [-3.21,-1.20]){
        const cap=group(p,0,0,0,0,'Fence cap');
        food(cap,'detail',{flavor:'vanilla'});
        cyl(cap,0xf5eee1,x,1.028,7.38,.083,.079,12);
        ball(cap,enamel(0xfff9ea),x,1.114,7.38,.079,.095,.079);
      }
    }
  }
  // Align the outside cedar posts with the rear fence inside the walk.
  {
    const a=(q.center===30?8.38:9.934)*pos;
    run(a,-14.64,a,r.range(1.6,3.2),{style:'cedar',color:q.id%2?0xb08661:0xc9986b,height:1.88,low:true,seed:q.id*115});
  }
  if(q.center===-30){
    const a=-8.38*pos;
    run(a,-14.64,a,1.53,{style:'cedar',color:0xbb8961,height:1.77,low:true,seed:q.id*115});
  }
  if(!style||q.id===3){
    const a=outer?-7.55:-8.89;
    for(let j=0;j<4;j++){
      addBush(p,a,r.range(1.72,1.88)+j*1.41,1.36,r.range(1.16,1.51),1.85,r.int(13,1e7),'hedge');
    }
    map.rect(p,a-.5,1.25,a+.5,6.66);
  }
}
export function gardens(p,q,map,m,lite){
  const r=rng(3871+q.id*1467),b=rng(617+q.id*551);
  const edge=q.center*q.side*(q.mirror?-1:1);
  for(const [x,z,h,type] of mature[q.id]){
    const t=addTree(p,x,z,h,r.int(1,1e8),type);
    t.foodTag.blocks.push(map.disk(p,x,z,h*(type==='birch'?.014:.022)));
    const radius=z>9?1.53:1.78;
    plantingBed(p,m,x,z,radius,radius*.94,b,z<9&&q.id%3===1?'stones':'none',.052);
  }
  const bushes=[
    [-7.8,1.27,1.8,1.48,1.5,'shrub'],[-6.2,1.42,1.65,1.18,1.4,'flowering'],
    [-4.94,1.49,1.31,.93,1.29,'shrub'],[-3.92,2.64,1.26,.85,1.06,'flowering'],
    [.20,2.92,1.18,1.07,1.16,'shrub'],[1.35,2.62,1.54,.92,1.24,'flowering'],[2.6,1.49,1.18,1.38,1.38,'shrub'],
    [edge===30?8.08:8.81,.85,edge===30?.66:1.42,1.71,1.24,'hedge']
  ];
  for(const [x,z,w,h,d,type] of bushes){
    addBush(p,x,z,w,h*b.range(.88,1.12),d,r.int(1,1e7),type);
    p.children.at(-1).foodTag.blocks.push(map.disk(p,x,z,.35*Math.min(w,d)));
  }
  for(const a of [[-6.8,2.22,2.48,.64],[-4.4,3.49,2.25,.51],[1.13,3.48,3.38,.58]])addFlowers(p,...a,r.int(1,1e7),r.pick(['purple','pink','mixed','daisy','yellow']));
  for(const a of [[-6.43,1.31,5.86,2.98],[-4.53,2.82,2.98,2.43],[.75,2.73,4.34,2.75],[2.38,1.37,1.69,2.58]])plantingBed(p,m,...a,b);
  hedges(p,q,map,b);
  if([0,1,2,4,7].includes(q.id)){
    const x=[-2.1,1.94,-3.89,0,-1.68,0,0,-3.61][q.id];
    plantingBed(p,m,x,11.09,1.62,1.44,b,q.id===4?'stones':'none');
    addFlowers(p,x,10.94,1.36,.96,b.int(3,1e6),q.id===1?'daisy':b.pick(['pink','mixed','yellow']));
  }
  if([1,3,4,7].includes(q.id)){
    for(const [x,width] of [[.96,3.25],edge===-30?[-7.38,1.61]:[-8.01,1.84]]){
      plantingBed(p,m,x,7.72,width+.13,.79,b);
      addFlowers(p,x,7.75,width,.42,b.int(3,1e6),q.id===1?'pink':b.pick(['purple','daisy','mixed']));
    }
  }
  if(q.id===2||q.id===5){
    addBush(p,-6.81,7.15,2.85,.88,1.14,r.int(24,1e6),'flowering');
    p.children.at(-1).foodTag.blocks.push(map.disk(p,-6.81,7.15,.49));
    addFlowers(p,-6.74,7.86,2.92,.45,r.int(23,1e6),'yellow');
  }
  lawnDepth(p,q,lite);
}
