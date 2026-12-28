import * as T from 'three/webgpu';
import {V,clamp} from './lib.js';
import {nearTriangles} from './ray-sections.js';

// Use authored footprints to find nearby objects. Only the actual triangles
// between the shins and the top of the head stop the player. A roof, crown
// or mirror can no longer put an invisible wall around the entire object.
export function walkingSurfaces(map,tags,rigs){
  const blocks=[],ranges=new WeakMap(),bodyRadius=.201;
  const a=V(),b=V(),c=V(),u=V(),v=V();
  const world=new T.Box3();
  let used=0;
  const shins=new T.Box3(),head=new T.Box3(),lower=new T.Box3(),upper=new T.Box3();
  const binSize=3,nearby=new Map(),key=(x,z)=>x*1024+z;
  for(const tag of tags){
    if(!tag.blocks.length)continue;
    for(const row of tag.blocks){
      row.surface=tag;
      const [x,z,X,Z]=row,round=row.length===3;
      const pad=1.32+(round?X:0);
      for(let i=Math.floor((x-pad)/binSize);i<=Math.floor(((round?x:X)+pad)/binSize);i++)
        for(let j=Math.floor((z-pad)/binSize);j<=Math.floor(((round?z:Z)+pad)/binSize);j++){
          const id=key(i,j);
          if(!nearby.has(id))nearby.set(id,new Set());
          nearby.get(id).add(tag);
        }
    }
  }
  // A geometry can be shared by consecutive cuts. Cache only object-local
  // bounds and let the weak keys expire with the last undo snapshot.
  function spans(g,start,end){
    let cache=ranges.get(g);
    if(!cache){cache=new Map();ranges.set(g,cache)}
    const old=cache.get(start);
    if(old?.end===end)return old;
    const p=g.attributes.position.array,ix=g.index.array,list=[];
    for(let first=start;first<end;first+=288){
      const last=Math.min(first+288,end),box=new T.Box3();
      const {min,max}=box;
      for(let j=first;j<last;j++){
        const k=3*ix[j],x=p[k],y=p[k+1],z=p[k+2];
        if(x<min.x)min.x=x;if(y<min.y)min.y=y;if(z<min.z)min.z=z;
        if(x>max.x)max.x=x;if(y>max.y)max.y=y;if(z>max.z)max.z=z;
      }
      list.push({first,last,box});
    }
    list.end=end;cache.set(start,list);
    return list;
  }
  function add(mesh,tag,start=0,end=mesh.geometry.index.count,original=mesh.geometry){
    const g=mesh.geometry;
    if(!mesh.visible||!end||mesh.material.transparent&&!mesh.material.depthWrite)return;
    // After a root is eaten the whole crown can settle around the player.
    // Allow large bodies to brush through the needles. Keep the actual
    // bark and branches solid, including the cut faces across the trunk.
    // Loose filling is in the tree's own coordinates, even when it falls.
    let stem=0;
    if(tag.kind==='tree'&&tag.h&&map.bodySize>=2.1){
      if(mesh.material.filling)stem=tag.h*(tag.type==='pine'?.032:.052);
      else if(!mesh.material.userData.trunk)return;
    }
    // One reusable entry per nearby region, irrespective of how many
    // individual triangle blocks it contains.
    const row=blocks[used]??={bounds:new T.Box3(),inv:new T.Matrix4()};
    row.bounds.copy(world).applyMatrix4(row.inv.copy(mesh.matrixWorld).invert());
    if(g.boundingBox&&!g.boundingBox.intersectsBox(row.bounds))return;
    row.chunks=spans(original,start,end);row.matrix=mesh.matrixWorld;
    row.p=g.attributes.position.array;row.ix=g.index.array;row.stem=stem;
    row.bark=mesh.earthLayer==='detail'&&mesh.material.name==='Painted foliage'?g.attributes.uv?.array:null;
    used++;
  }
  // Growing under a crown brings the head into a dense cluster of leaf
  // triangles. Test the trunk at large scales so those leaves can brush
  // past the player without trapping them between opposing faces.
  function inCrown(tag,frame,x,z){
    if(tag.kind!=='tree'||map.bodySize<2.1||!tag.h)return false;
    const e=frame.elements;
    if(Math.abs(e[5])<.85)return false;
    const core=.53+tag.h*.049;
    return lo>e[13]+tag.h*.41||(x-e[12])**2+(z-e[14])**2>core*core;
  }
  // Valley structures share the terrain cutter, not the street's prop
  // list. Their baked vertices and every new cut patch are in world space.
  // Query the existing picking hierarchy, preserving the original bounds
  // through masking and Undo while reading the currently visible indices.
  let landscape,details;
  const detail={kind:'landmark'},area=new T.Box3();
  move.landscape=ground=>{
    landscape=ground;
    details=ground.shells.filter(f=>f.kind==='detail');
    area.makeEmpty();
    for(const f of details)area.union(f.box);
    area.expandByScalar(2);
  };
  move.inValley=(x,z)=>x>=area.min.x&&x<=area.max.x&&z>=area.min.z&&z<=area.max.z;
  function field(mesh,original=mesh.geometry){
    if(!mesh.visible||!mesh.geometry.index?.count)return;
    nearTriangles(mesh.geometry,world,0,mesh.walkEnd??mesh.geometry.index.count,(start,end)=>add(mesh,detail,start,end,original));
  }
  function collect(x,z){
    used=0;
    const tagsAt=nearby.get(key(Math.floor(x/binSize),Math.floor(z/binSize)));
    if(tagsAt)for(const t of tagsAt){
      if(t.rigs||inCrown(t,t.frame,x,z))continue;
      for(const {mesh,slot,start,end} of t.regions)if(slot>=0)add(mesh,t,start,end);
    }
    for(const rig of rigs)if(!rig.tag.served&&rig.tag.blocks.length){
      if(inCrown(rig.tag,rig.root.matrixWorld,x,z))continue;
      for(const part of rig.group)for(const mesh of part.root.children)add(mesh,rig.tag);
    }
    if(!landscape?.root.visible)return;
    if(area.intersectsBox(world))for(const f of details)if(f.box.intersectsBox(world))field(f.o,f.original);
    for(const patch of landscape.along(world))for(const mesh of patch.children){
      if(mesh.tile||mesh.earthLayer==='detail'||mesh.earthLayer==='prop')field(mesh);
    }
  }

  let ox,oz,x,z,lo,hi,r,deep,pushX,pushZ;
  const low=[],high=[];
  function edge(ax,az,bx,bz){
    const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz;
    const t=l>1e-14?clamp(((x-ax)*dx+(z-az)*dz)/l,0,1):0;
    let nx=x-ax-t*dx,nz=z-az-t*dz;
    const d2=nx*nx+nz*nz,vx=ox-x,vz=oz-z;
    if(d2>=r*r)return;
    const d=Math.sqrt(d2);
    // A moving fragment can already be inside the margin. Let the player
    // step away freely, without snapping the eye outside its bounding box.
    let depth;
    if(d2<1e-14||vx*nx+vz*nz<=0){
      // Growth can leave us closer to the face than one substep. If
      // the segment crossed it, retain the side we started on instead
      // of mistaking the first step through the wall for a retreat.
      const side=(ox-ax)*dz-(oz-az)*dx,sweep=vx*dz-vz*dx;
      if(!sweep||side*sweep<=0||Math.abs(side)>Math.abs(sweep))return;
      const along=((ox-ax-vx*side/sweep)*dx+(oz-az-vz*side/sweep)*dz)/l;
      if(along<0||along>1)return;
      const k=Math.sign(side)/Math.sqrt(l);
      nx=dz*k;nz=-dx*k;
      depth=sweep*k;
    }else{
      nx/=d;nz/=d;
      depth=Math.min(r-d,vx*nx+vz*nz);
    }
    if(depth<=deep)return;
    deep=depth;pushX=nx*depth;pushZ=nz*depth;
    const into=nx*vx+nz*vz;
    // On a near head-on approach stop at the surface. Projecting every
    // tiny motion onto a curved post otherwise walks you around the post.
    if(into>0&&into*into>.82*(vx*vx+vz*vz)){
      pushX=vx*depth/into;pushZ=vz*depth/into;
    }
  }
  function clip(a,b){
    if(a.y>b.y){const t=a;a=b;b=t}
    if(b.y<lo||a.y>hi)return;
    let p=a,q=b;
    if(a.y<lo){
      p=u.lerpVectors(a,b,(lo-a.y)/(b.y-a.y));
      low.push(p.x,p.z);
    }
    if(b.y>hi){
      q=v.lerpVectors(a,b,(hi-a.y)/(b.y-a.y));
      high.push(q.x,q.z);
    }
    edge(p.x,p.z,q.x,q.z);
  }
  function resolve(){
    deep=pushX=pushZ=0;
    const scale=Math.min(2.35,map.bodySize),threshold=hi-.205*map.bodySize;
    // A full sprint substep is at most .05 * min(size,10) metres.
    // Keeping the shin radius larger prevents tunnelling through a wall
    // even if it is a single sheet and well below the player's eye.
    const narrow=.061*Math.min(10,map.bodySize),wide=Math.max(narrow,bodyRadius*scale);
    shins.min.set(x-narrow,lo,z-narrow);shins.max.set(x+narrow,hi,z+narrow);
    head.min.set(x-wide,lo,z-wide);head.max.set(x+wide,hi,z+wide);
    for(let i=0;i<used;i++){
      const {chunks,matrix,p,ix,stem,bounds,inv,bark}=blocks[i];
      // A knee-high bike can have thousands of spoke and tread faces
      // inside the wide head bounds. Reject whole runs against the
      // narrower body below eye level, recomputing after each correction.
      lower.copy(shins).expandByScalar(1e-8).applyMatrix4(inv);
      upper.copy(head).expandByScalar(1e-8).applyMatrix4(inv);
      const e=matrix.elements;
      for(const chunk of chunks){
        if(!chunk.box.intersectsBox(bounds))continue;
        const {min,max}=chunk.box;
        const highest=e[1]*(e[1]<0?min.x:max.x)+e[5]*(e[5]<0?min.y:max.y)+e[9]*(e[9]<0?min.z:max.z)+e[13];
        const body=highest<threshold-1e-8?lower:upper;
        if(!chunk.box.intersectsBox(body))continue;
        const {x:left,y:minY,z:front}=body.min,{x:right,y:maxY,z:back}=body.max;
        for(let j=chunk.first;j<chunk.last;j+=3){
          if(ix[j]===ix[j+1]||bark&&!timber(bark,ix[j]))continue;
          const i=3*ix[j],k=3*ix[j+1],l=3*ix[j+2];
          if(p[i]<left&&p[k]<left&&p[l]<left||p[i]>right&&p[k]>right&&p[l]>right||
             p[i+2]<front&&p[k+2]<front&&p[l+2]<front||p[i+2]>back&&p[k+2]>back&&p[l+2]>back||
             p[i+1]<minY&&p[k+1]<minY&&p[l+1]<minY||p[i+1]>maxY&&p[k+1]>maxY&&p[l+1]>maxY)continue;
          a.fromArray(p,i);b.fromArray(p,k);c.fromArray(p,l);
          if(stem&&(Math.min(a.x,b.x,c.x)>stem||Math.max(a.x,b.x,c.x)<-stem||
              Math.min(a.z,b.z,c.z)>stem||Math.max(a.z,b.z,c.z)<-stem))continue;
          a.applyMatrix4(matrix);b.applyMatrix4(matrix);c.applyMatrix4(matrix);
          const bottom=Math.min(a.y,b.y,c.y),top=Math.max(a.y,b.y,c.y);
          if(bottom>hi||top<lo)continue;
          // You can lean over a low sill or planter while keeping your
          // head clear of glass, paint and trim at eye level.
          r=top<threshold?narrow:wide;
          if(Math.min(a.x,b.x,c.x)>x+r||Math.max(a.x,b.x,c.x)<x-r||
             Math.min(a.z,b.z,c.z)>z+r||Math.max(a.z,b.z,c.z)<z-r)continue;
          if(bottom>=lo&&top<=hi){
            edge(a.x,a.z,b.x,b.z);edge(b.x,b.z,c.x,c.z);edge(c.x,c.z,a.x,a.z);
          }else{
            low.length=high.length=0;
            clip(a,b);clip(b,c);clip(c,a);
            if(low.length===4)edge(low[0],low[1],low[2],low[3]);
            if(high.length===4)edge(high[0],high[1],high[2],high[3]);
          }
        }
      }
    }
  }
  // The forest atlas packs trunks and forks in its upper-right panel.
  // Let the player brush past the leaves as they do in town.
  function timber(uv,i){return uv[2*i]>.69&&uv[2*i+1]>.4}
  function move(nx,nz,p,feet,terrain){
    ox=p.x;oz=p.z;x=nx;z=nz;
    if(Math.abs(x-ox)+Math.abs(z-oz)<1e-8)return [x,z];
    const ground=terrain??Math.max(map.floor(ox,oz),map.floor(x,z),feet??-Infinity);
    const s=map.bodySize||1;
    // A slowly growing player can take dozens of bites under a porch.
    // The eye drops when crouching, so the crown must clear the roof
    // too. A standing-height minimum used to trap even a lowered head.
    const torso=Math.max(.24*s,p.y-ground);
    // While airborne the soles must clear a roof before crossing it.
    lo=ground+(feet!=null?.003:Math.min(.213*s,torso*.82));
    hi=ground+torso+clamp(.084*torso,.082,.105*s);
    const pad=.272*Math.min(2.35,s);
    world.min.set(x-pad,lo,z-pad);world.max.set(x+pad,hi,z+pad);
    collect(x,z);
    for(let i=0;i<3;i++){
      resolve();
      if(deep<.000001)break;
      x+=pushX;z+=pushZ;
      if((x-ox)**2+(z-oz)**2<1e-10)break;
    }
    // A discarded cut can release its geometry even while standing still.
    for(let i=0;i<used;i++){
      const row=blocks[i];row.chunks=row.matrix=row.p=row.ix=row.bark=null;
    }
    return [x,z];
  }
  // Sweep only the space crossed by the top of the head or the soles.
  // Reuse the walking grid and its local triangle bounds, including
  // after a prop has been cut or tipped onto its side.
  const ray=new T.Ray(),hit=V();
  move.rayHeight=(px,pz,bottom,top,down=true)=>{
    lo=bottom;hi=top;
    world.min.set(px,lo,pz);world.max.set(px,hi,pz);
    collect(px,pz);
    ray.origin.set(px,down?top:bottom,pz);
    ray.direction.set(0,down?-1:1,0);
    let nearest=null;
    for(let i=0;i<used;i++){
      const row=blocks[i],{chunks,matrix,p,ix,stem,bounds,bark}=row;
      for(const chunk of chunks){
        if(!chunk.box.intersectsBox(bounds))continue;
        for(let j=chunk.first;j<chunk.last;j+=3){
          if(ix[j]===ix[j+1]||bark&&!timber(bark,ix[j]))continue;
          a.fromArray(p,3*ix[j]);b.fromArray(p,3*ix[j+1]);c.fromArray(p,3*ix[j+2]);
          if(stem&&(Math.min(a.x,b.x,c.x)>stem||Math.max(a.x,b.x,c.x)<-stem||
              Math.min(a.z,b.z,c.z)>stem||Math.max(a.z,b.z,c.z)<-stem))continue;
          a.applyMatrix4(matrix);b.applyMatrix4(matrix);c.applyMatrix4(matrix);
          if(ray.intersectTriangle(a,b,c,false,hit)&&hit.y>=lo&&hit.y<=hi){
            nearest=hit.y;
            if(down)lo=nearest;else hi=nearest;
          }
        }
      }
      row.chunks=row.matrix=row.p=row.ix=row.bark=null;
    }
    return nearest;
  };
  return move;
}
