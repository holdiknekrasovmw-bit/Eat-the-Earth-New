import {Box3,Matrix4,Ray,StaticDrawUsage,Mesh} from 'three/webgpu';

// The surface patches keep their triangle order when they lose a bite.
// Keep the hierarchy in that same order so coplanar targets still resolve
// exactly like an ordinary Mesh.raycast, including after an Undo.
const ranges=new WeakMap();
const leafSize=3*64;
const threshold=3*1024;

// Links between a mutable index mask and the geometry before the first cut.
// A zeroed index can put a vertex on the opposite side of the Earth. That
// would make most of the bounds useless and omit faces restored by Undo.
const originals=new WeakMap();
export function maskedSurface(geometry,original){
  originals.set(geometry,original);
}

function sections(geometry){
  const source=originals.get(geometry)??geometry;
  const cached=ranges.get(source);
  if(cached)return cached;
  const list=[],p=source.attributes.position.array,index=source.index.array;
  // Rendering stops at 1,024 triangles. Keep only that part of the tree
  // as objects. Store the small picking boxes in one dense buffer, before
  // any of the triangles can be masked and restored by Undo.
  const NumberArray=p instanceof Float32Array?Float32Array:Float64Array;
  const detail=list.detail=new NumberArray(Math.ceil(index.length/leafSize)*6);
  function bounds(box,start,end){
    for(let first=start;first<end;first+=leafSize){
      const last=Math.min(first+leafSize,end);
      let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
      for(let i=first;i<last;i++){
        const j=3*index[i],u=p[j],v=p[j+1],w=p[j+2];
        x=Math.min(u,x);y=Math.min(v,y);z=Math.min(w,z);
        X=Math.max(u,X);Y=Math.max(v,Y);Z=Math.max(w,Z);
      }
      const k=first/leafSize*6;
      detail[k]=x;detail[k+1]=y;detail[k+2]=z;
      detail[k+3]=X;detail[k+4]=Y;detail[k+5]=Z;
      const {min,max}=box;
      min.x=Math.min(min.x,x);min.y=Math.min(min.y,y);min.z=Math.min(min.z,z);
      max.x=Math.max(max.x,X);max.y=Math.max(max.y,Y);max.z=Math.max(max.z,Z);
    }
  }
  function build(start,end){
    const box=new Box3(),span=end-start;
    const node={box,start,end,skip:0,leaf:span<=threshold};
    list.push(node);
    if(node.leaf)bounds(box,start,end);
    else{
      let step=threshold;
      while(step*4<span)step*=4;
      for(let i=start;i<end;i+=step)box.union(build(i,Math.min(end,i+step)));
    }
    node.skip=list.length;
    return box;
  }
  build(0,index.length);
  ranges.set(source,list);
  return list;
}

// A ray, pressure sphere and cut box all query the same fixed blocks.
// The caller does the exact test inside each surviving block in draw order.
const blockBox=new Box3();
export function visitSections(nodes,query,start,end,visit){
  const detail=nodes.detail;
  for(let i=0;i<nodes.length;){
    const node=nodes[i];
    if(node.start>=end)break;
    if(node.end<=start||!query.intersectsBox(node.box)){i=node.skip;continue}
    i++;
    if(!node.leaf)continue;
    const last=Math.min(end,node.end);
    const first=Math.max(node.start,Math.floor(start/leafSize)*leafSize);
    for(let j=first;j<last;j+=leafSize){
      const k=j/leafSize*6;
      blockBox.min.fromArray(detail,k);
      blockBox.max.fromArray(detail,k+3);
      if(query.intersectsBox(blockBox))visit(Math.max(j,start),Math.min(j+leafSize,last));
    }
  }
}

function indexed(g,limit=threshold){
  const attr=g.attributes.position;
  // Loose wires and carried slices change shape. Their original section
  // boxes can be metres above the surface under the next bite.
  return g.index?.count>limit&&attr.usage===StaticDrawUsage&&attr.itemSize===3&&!attr.isInterleavedBufferAttribute&&!attr.normalized;
}

export function prepareSurface(g){
  if(indexed(g))sections(g);
}

// The renderer can use an existing hierarchy without building one in a
// draw callback. Masked triangles still occupy their original index slots.
export function preparedSections(g){
  if(g.attributes.position.usage!==StaticDrawUsage)return;
  return ranges.get(originals.get(g)??g);
}

// A pressure mark is tiny relative to a batched street or continent.
// Traverse the same stable hierarchy without changing its draw ranges.
export function nearTriangles(g,ball,start,end,visit){
  const first=Math.max(g.drawRange.start,start);
  const last=Math.min(g.index.count,g.drawRange.start+g.drawRange.count,end);
  if(!indexed(g)){visit(first,last);return}
  visitSections(sections(g),ball,first,last,visit);
}

// Project the local triangles along the ray onto its two transverse axes.
// A triangle with mixed edge signs cannot cover the origin. Use the same
// dominant axis and shear as Ray.intersectTriangle to keep shared edges
// watertight. Three still computes every hit, including UVs and normals.
export function surfaceRaycast(){
  const local=new Ray(),inverse=new Matrix4();
  const origin=[0,0,0],direction=[0,0,0];
  return function cast(mesh,ray,hits){
    const g=mesh.geometry;
    if(!indexed(g,3*16)||mesh.isInstancedMesh||mesh.isSkinnedMesh||
       mesh.getVertexPosition!==Mesh.prototype.getVertexPosition||g.morphAttributes.position||
       Array.isArray(mesh.material)||g.drawRange.start%3){
      mesh.raycast(ray,hits);
      return;
    }
    local.copy(ray.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    local.origin.toArray(origin);local.direction.toArray(direction);
    const x=Math.abs(direction[0]),y=Math.abs(direction[1]),z=Math.abs(direction[2]);
    const k=x>=y&&x>=z?0:y>=z?1:2,u=(k+1)%3,v=(k+2)%3;
    const ox=origin[u],oy=origin[v],oz=origin[k];
    const sx=direction[u]/direction[k],sy=direction[v]/direction[k];
    const {start,count}=g.drawRange,end=Math.min(g.index.count,start+count);
    const p=g.attributes.position.array,ix=g.index.array;
    const nodes=g.index.count>threshold?sections(g):null;
    let first=-1,last=0;
    function check(from,to){
      for(let j=from;j<to;j+=3){
        const a=3*ix[j],b=3*ix[j+1],c=3*ix[j+2];
        if(a===b||a===c||b===c)continue;
        const az=p[a+k]-oz,bz=p[b+k]-oz,cz=p[c+k]-oz;
        const ax=p[a+u]-ox-sx*az,bx=p[b+u]-ox-sx*bz,cx=p[c+u]-ox-sx*cz;
        if(ax>0&&bx>0&&cx>0||ax<0&&bx<0&&cx<0)continue;
        const ay=p[a+v]-oy-sy*az,by=p[b+v]-oy-sy*bz,cy=p[c+v]-oy-sy*cz;
        const ab=ax*by-bx*ay,bc=bx*cy-cx*by,ca=cx*ay-ax*cy;
        if((ab<0||bc<0||ca<0)&&(ab>0||bc>0||ca>0))continue;
        // Keep the original order and combine adjacent candidates.
        if(first<0)first=j;
        else if(j>last+6){
          g.setDrawRange(first,last-first);
          mesh.raycast(ray,hits);
          first=j;
        }
        last=j+3;
      }
    }
    try{
      if(nodes)visitSections(nodes,local,start,end,check);
      else check(start,end);
      if(first>=0){
        g.setDrawRange(first,last-first);
        mesh.raycast(ray,hits);
      }
    }finally{
      if(first>=0)g.setDrawRange(start,count);
    }
  };
}
