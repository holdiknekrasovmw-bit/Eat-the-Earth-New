// Village-scale shapes share one indexed surface and the same bite clipping as
// the hills. Coordinates and rotations in the horizontal plane follow the map.
import * as T from 'three/webgpu';
import {Surface,V,rng,TAU} from './lib.js';
const {cos,sin}=Math;
export function scenery(land,seed=7911){
  const surface=new Surface(),rand=rng(seed),height=land.altitude;
  const {pos,idx}=surface;
  const structures=[];
  const rgba=new T.Color();
  function place(x=0,z=0,a=0,scale=1,y=height(x,z),bank=0,slope=0){
    const c=cos(a)*scale,s=sin(a)*scale;
    const point=(u,v)=>[x+c*u-s*v,z+s*u+c*v];
    // Record each tall assembly separately. It shares a draw until hit,
    // then the regular support solver takes over and severed pieces fall.
    function structure(name,flavor,radius,high,enclosed=false){
      const start=idx.length;
      return ()=>structures.push({name,flavor,start,end:idx.length,x,z,y:height(x,z),radius:radius*scale,h:high*scale,enclosed});
    }
    const base=(u,v)=>(height(x+c*u-s*v,z+s*u+c*v)-y)/scale;
    const vertex=(u,h,v,color,l=1)=>{
      const X=x+c*u-s*v,Y=y+scale*(h+bank*u+slope*v),Z=z+s*u+c*v;
      return surface.vert(X,Y,Z,(X-Z)*.69,(Y+.27*(X+Z))*.59,rgba.set(color).multiplyScalar(l));
    };
    const child=(u,v,b=0,s=1,h=0)=>place(...point(u,v),a+b,s*scale,y+scale*h);
    function polygon(p,color,l=1){
      const k=pos.length/3;
      for(const xyz of p)vertex(...xyz,color,l);
      for(let i=2;i<p.length;i++)idx.push(k,k+i-1,k+i);
    }
    function join(k,n,top=true){
      for(let j=0;j<n;j++){
        const a=k+j,b=k+(j+1)%n;
        surface.quad(a,b,b+n,a+n);
      }
      if(top)for(let j=2;j<n;j++)surface.tri(k+n,k+n+j-1,k+n+j);
    }
    function cap(k,n){
      for(let j=2;j<n;j++)surface.tri(k,k+j,k+j-1);
    }
    function box(u,h,v,w,dy,d,color,bottom=true){
      const k=pos.length/3;
      for(const side of [-1,1]){
        const t=h+dy*.5*side,l=side===1?1:.79;
        vertex(u-w/2,t,v-d/2,color,l);vertex(u-w/2,t,v+d/2,color,l);
        vertex(u+w/2,t,v+d/2,color,l);vertex(u+w/2,t,v-d/2,color,l);
      }
      join(k,4);if(bottom)cap(k,4);
    }
    function beam(A,B,w,d,color,solid=true){
      const along=V().fromArray(B).sub(V().fromArray(A));
      if(along.lengthSq()<1e-10)return;
      along.normalize();
      const dir=V().crossVectors(along,Math.abs(along.y)>.985?V(0,0,1):V(0,1,0)).normalize();
      const across=V().crossVectors(dir,along).multiplyScalar(.5*d);dir.multiplyScalar(.5*w);
      const k=pos.length/3;
      for(const [u,h,v] of [A,B])for(const [i,j] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
        vertex(u+dir.x*i+across.x*j,h+dir.y*i+across.y*j,v+dir.z*i+across.z*j,color,j>0?1:.88);
      }
      join(k,4,solid);if(solid)cap(k,4);
    }
    // A profile is a sequence of [height,radius,light] rings.
    function lathe(x,z,p,color,n=12,phase=0,aspect=1,bottom=true){
      let k=pos.length/3;
      for(let i=0;i<p.length;i++){
        const [y,r,l=1]=p[i];
        for(let j=0;j<n;j++){
          const a=phase+TAU*j/n;
          vertex(x+r*cos(a),y,z-aspect*r*sin(a),color,l);
        }
        if(i)join(k-n,n,i===p.length-1);else if(bottom)cap(k,n);
        k+=n;
      }
    }
    function clump(u,h,v,w,dy,d,color,n=6){
      const k=pos.length/3,a=TAU*rand(),tilt=rand.range(-.24,.24);
      for(let j=0;j<n;j++){
        const t=a+j*TAU/n,f=rand.range(.79,1.16);
        vertex(u+cos(t)*w*f,h+rand.range(-.33,.07)*dy,v-sin(t)*d*f,color,rand.range(.59,.96));
      }
      for(let j=0;j<n;j++){
        const t=a+(j+.46)*TAU/n,f=rand.range(.53,.86);
        vertex(u+(cos(t)*f+tilt)*w,h+rand.range(.44,.82)*dy,v-sin(t)*d*f,color,rand.range(.92,1.3));
      }
      join(k,n,false);
      const top=vertex(u+w*tilt,h+dy,v,color,1.32),foot=vertex(u,h-dy,v,color,.34);
      for(let j=0;j<n;j++){
        const a=k+j,b=k+(j+1)%n;
        surface.tri(a+n,b+n,top);surface.tri(b,a,foot);
      }
    }
    let posts;
    function rail(start,end,step=.42,paint=0xffefc7,rise=.153,post=.038){
      const [u,v]=start,[p,q]=end,dx=p-u,dz=q-v;
      const count=Math.ceil(Math.hypot(dx,dz)/step);
      posts??=new Set();
      let A;
      for(let j=0;j<=count;j++){
        const x=u+dx*j/count,z=v+dz*j/count,t=base(x,z);
        // A corner is one chamfered post shared by the joining runs.
        const key=Math.round(x*1e4)+','+Math.round(z*1e4);
        if(!posts.has(key)){
          posts.add(key);
          const r=post*Math.SQRT1_2;
          lathe(x,z,[[t-.24*rise,r,.65],[t+1.08*rise,r,1],
            [t+1.12*rise,r*.76,1.13]],paint,4,Math.PI/4);
          const u=Math.abs(dx)>Math.abs(dz)?0:post,w=u?0:post;
          for(const f of [.38,.87]){
            const h=t+rise*f;
            beam([x-u*.54,h,z-w*.54],[x+u*.54,h,z+w*.54],post*.127,post*.127,0x77604d);
          }
        }
        if(A)for(const f of [.38,.87]){
          const lift=rise*f;
          beam([A[0],A[1]+lift,A[2]],[x,t+lift,z],post*.67,post*.85,paint,false);
        }
        A=[x,t,z];
      }
    }
    return {base,point,child,structure,vertex,join,cap,polygon,box,beam,lathe,clump,rail};
  }
  function finish(scene,name='Lemon paving',extra={}){
    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,flatShading:true,side:T.DoubleSide,...extra});
    if(structures.length){
      const loose=[],retained=[],regions=[];
      let previous=0;
      for(const part of structures){
        const {x,y,z,h,radius,flavor,name}=part;
        const tag={kind:'landmark',type:'truss',name,h,flavor,enclosed:part.enclosed,blocks:[[x,z,radius]],
          frame:new T.Matrix4().makeTranslation(x,y,z),regions:[]};
        for(let i=previous;i<part.start;i++)retained.push(idx[i]);
        const start=loose.length;
        for(let i=part.start;i<part.end;i++)loose.push(idx[i]);
        const region={tag,slot:0,start,end:loose.length};
        tag.regions.push(region);regions.push(region);
        previous=part.end;
      }
      for(let i=previous;i<idx.length;i++)retained.push(idx[i]);
      surface.idx=loose;
      const m=surface.finish(scene,mat);
      m.name='Hillside details';m.regions=regions;
      for(const r of regions)r.mesh=m;
      surface.idx=retained;
    }
    const m=surface.finish(scene,mat);
    if(m)m.name=name;
    return m;
  }
  return {place,finish,surface,rand,height};
}
