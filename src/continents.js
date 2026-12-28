import * as T from 'three/webgpu';
import {terrainOrder} from './terrain-order.js';
import {V,PI,fade,indexedNormals} from './lib.js';
import {R,B,center,geographic,fieldUnit,onEarth} from './earth-space.js';

const direction=V();
// The local builder and the transferred meshes share draw order, shadow
// flags and layer membership. Geometry is already in world coordinates.
export function addContinent(parent,geometry,material){
  const m=new T.Mesh(geometry,material);
  m.name='Continental icing';m.layers.enable(1);m.earthLayer='globe';
  m.receiveShadow=m.castShadow=true;
  parent.add(m);
}
// Palettes wrap in longitude. Only triangles straddling the date line
// need an extra vertex, to keep interpolation on the short path.
function scratch(points){
  // Each vertex can have one date-line duplicate. Reuse the same scratch
  // space for all nine patches. Only longitude, radial normals and blend
  // weights need double precision after a point has been sampled.
  return {pos:new Float32Array(6*points),normal:new Float64Array(6*points),
    color:new Float32Array(6*points),uvs:new Float64Array(4*points),weight:new Float64Array(2*points)};
}
function patch(parent,material,points,{pos,normal,color,uvs,weight}){
  const index=points*2>65535?new Uint32Array(6*points):new Uint16Array(6*points),duplicates=new Map();
  let length=0,count=0;
  function point(p,u=.5,v=.5,amount=1){
    const i=length++,j=i*3;
    pos[j]=p.x;pos[j+1]=p.y;pos[j+2]=p.z;
    const radius=direction.subVectors(p,center).length();
    direction.multiplyScalar(1/radius);
    weight[i]=amount*(1-.86*fade(1,22,radius-R));
    normal[j]=direction.x;normal[j+1]=direction.y;normal[j+2]=direction.z;
    direction.applyQuaternion(geographic);
    uvs[i*2]=.5+Math.atan2(-direction.z,direction.x)/(2*PI);
    uvs[i*2+1]=.5+Math.asin(direction.y)/PI;
    color[j]=u;color[j+1]=v;color[j+2]=amount;return i;
  }
  function shift(i){
    if(uvs[i*2]>.5)return i;
    if(duplicates.has(i))return duplicates.get(i);
    const id=length++,j=i*3;
    for(const arr of [pos,normal,color])arr.copyWithin(id*3,j,j+3);
    weight[id]=weight[i];
    uvs[id*2]=uvs[i*2]+1;uvs[id*2+1]=uvs[i*2+1];duplicates.set(i,id);return id;
  }
  function tri(i,j,k,reverse){
    const u=uvs[2*i],v=uvs[2*j],w=uvs[2*k];
    if(Math.max(u,v,w)-Math.min(u,v,w)>.5){i=shift(i);j=shift(j);k=shift(k)}
    index[count++]=i;index[count++]=reverse?k:j;index[count++]=reverse?j:k;
  }
  const order=terrainOrder();
  let previous,y=0;
  function row(n,get){
    const next=[];
    for(let i=0;i<=n;i++)next.push(get(i/n));
    if(previous){
      const ratio=(previous.length-1)/n;
      for(let i=0;i<n;i++){
        order.mark(i,y,count);
        const j=i*ratio;
        // Every face follows the same oriented cube grid. Positive radial
        // displacements preserve winding, including where the step doubles.
        tri(previous[j],next[i],next[i+1],true);
        for(let l=j;l<j+ratio;l++)tri(previous[l],previous[l+1],next[i+1],false);
      }
      y++;
    }
    previous=next;
  }
  function finish(){
    const g=new T.BufferGeometry();
    for(const [name,values,step] of [['position',pos,3],['color',color,3],['uv',uvs,2]]){
      g.setAttribute(name,new T.Float32BufferAttribute(values.subarray(0,length*step),step));
    }
    const indices=index.subarray(0,count);
    g.setIndex(new T.BufferAttribute(length>65535?indices:new Uint16Array(indices),1));
    // Shade the actual mountain facets, not a flat radial normal.
    // Blend the lower, open sea back to a perfectly round globe.
    indexedNormals(g);
    g.index.array=order.arrange(g.index.array);
    const normals=g.attributes.normal.array;
    for(let i=0,j=0;i<length;i++,j+=3){
      const w=weight[i];
      if(w<=0)continue;
      const x=normals[j]+(normal[j]-normals[j])*w;
      const y=normals[j+1]+(normal[j+1]-normals[j+1])*w;
      const z=normals[j+2]+(normal[j+2]-normals[j+2])*w;
      const s=1/(Math.sqrt(x*x+y*y+z*z)||1);
      normals[j]=x*s;normals[j+1]=y*s;normals[j+2]=z*s;
    }
    addContinent(parent,g,material);
  }
  return {point,row,finish};
}
export function continents(parent,geo,material){
  const {N}=geo.land;
  const corner=B/fieldUnit,n=N/2,rows=408;
  // The 66 foothill rows are split evenly across the two spacings.
  const nearRows=33,sidePoints=nearRows*(N+1)+(nearRows+rows)*(n+1),facePoints=(n+1)**2;
  const p=V(),space=scratch(Math.max(sidePoints,facePoints));
  function earthPoint(x,y,z){
    return p.set(x,y,z).setLength(R+geo.continent(x,y,z)).add(center);
  }
  function coordinates(side,u,d){
    const x=(2*u-1)*d;
    if(side===0)return [x,-d];
    if(side===1)return [d,x];
    if(side===2)return [-x,d];
    return [-d,-x];
  }
  for(let side=0;side<4;side++){
    const inner=patch(parent,material,sidePoints,space);
    function ring(d,count,j){
      inner.row(count,t=>{
        const [x,z]=coordinates(side,t,d);
        const weight=geo.plateau(x,z);
        const h=j!==null?geo.rim.ring[geo.rim.count*j+Math.round((side+t)*N)%geo.rim.count]*(1-weight):0;
        const plateau=weight*geo.continent(x*fieldUnit,B,z*fieldUnit);
        onEarth(x,h+plateau/fieldUnit,z,p);
        return inner.point(p,(side+t)*.25,1-(j??65)/geo.rim.rows,weight);
      });
    }
    for(let j=0;j<=65;j++)ring(geo.rim.radii[j],j<nearRows?N:n,j);
    // Keep roughly square cells at every scale. A fixed step across
    // this gap used to jump straight from a headland into open ocean.
    for(let j=1;j<=rows;j++)ring(j===rows?corner:geo.outer*(corner/geo.outer)**(j/rows),n,null);
    inner.finish();
    const face=patch(parent,material,facePoints,space);
    for(let j=0;j<=n;j++)face.row(n,t=>{
      const [x,z]=coordinates(side,t,1);
      return face.point(earthPoint(x,1-2*j/n,z));
    });
    face.finish();
  }
  const bottom=patch(parent,material,facePoints,space);
  for(let j=0;j<=n;j++)bottom.row(n,t=>bottom.point(earthPoint(t*2-1,-1,2*j/n-1)));
  bottom.finish();
}
