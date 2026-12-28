// All brushes are in the same coordinates as the vertices they cut.
// The country, oceans and every side of Earth use a radial depth test.
import * as T from 'three/webgpu';
import {V,clamp} from './lib.js';
import {R,B,center,outward,radiusAt} from './earth-space.js';
import {scan,portion,activeOffsets,trimLayer,worldGeometry} from './crust.js';
import {crossingRigs,currentRigCut} from './rig-cut.js';
import {surfaceMeasure} from './serving.js';
import {treeAt} from './tree-ranges.js';

export function section(o){
  const g=o.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  const envelopes=o.landmarks?.filter(r=>r.tag.enclosed).map(({start,end})=>[start,end]);
  // A draw can batch a house, a sign and several tree crowns. Keep
  // their index ranges separate. Only houses and cars need the whole
  // column below their roof to fill gaps between different materials.
  // Cut the leaf cards with the brush, but only the solid boughs have
  // an interior. Negative end offsets mark grounded ranges, an empty
  // list denotes purely decorative faces.
  let spans;
  if(Array.isArray(o.regions)){
    spans=[];
    if(!o.material.alphaTest)for(const r of o.regions){
      spans.push(r.tag.kind==='house'||r.tag.kind==='car'?-r.end:r.end);
    }
  }else if(g.index&&(!o.earthLayer||o.earthLayer==='detail'&&(o.treeRows||o.material.name==='Painted foliage')))spans=[g.index.count];
  return {o,box:g.boundingBox.clone().applyMatrix4(o.matrixWorld),mat:o.material,original:g,edge:true,kind:o.earthLayer||'prop',envelopes,spans};
}
// A hillside batch can span the entire street without a single triangle
// on it. Test a padded tile once, using the uncut triangles so that undo
// and subsequent bites can safely reuse the same candidates.
export function streetShells(shells,town){
  const tiles=new Map();
  return tool=>{
    const {min,max}=tool.box;
    if(tool.r>.94||min.y< -2||max.y>2||!tool.box.intersectsBox(town))return shells;
    const x=Math.floor(min.x/8)*8,z=Math.floor(min.z/8)*8;
    if(max.x>x+12||max.z>z+12)return shells;
    const key=x+','+z;
    if(!tiles.has(key)){
      const bounds=new T.Box3(V(x,-2,z),V(x+12,2,z+12));
      tiles.set(key,shells.filter(f=>{
        if(!bounds.intersectsBox(f.box))return false;
        let found=false;
        scan(f,bounds,()=>{found=true});
        return found;
      }));
    }
    return tiles.get(key);
  };
}
const profileN=144;
const invN=1/profileN;
// A scoop at street scale can reach the lawn, a raised sign and a
// treetop at once. Sample the front and back of each region separately.
// Two independent layers above the ground keep the air gaps intact.
// All scratch storage is bounded by the projection grid, independent of
// how many objects or previous scoops fall within the brush.
function raisedVolumes(count){
  const top=new Float32Array(count).fill(-Infinity),bottom=new Float32Array(count).fill(Infinity);
  const touched=new Uint16Array(count),bands=[];
  let n=0;
  function sample(i,h){
    if(top[i]===-Infinity)touched[n++]=i;
    if(h>top[i])top[i]=h;
    if(h<bottom[i])bottom[i]=h;
  }
  function finish(tree=0){
    for(let k=0;k<n;k++){
      const i=touched[k],hi=top[i],lo=bottom[i];
      top[i]=-Infinity;bottom[i]=Infinity;
      // One face is a decal or an open card, never a solid column.
      if(hi-lo<.0001)continue;
      for(let j=0;j<2;j++){
        const band=bands[j]??={data:new Float32Array(count).fill(-Infinity),low:new Float32Array(count).fill(Infinity)};
        const {data,low}=band;
        if(data[i]!==-Infinity&&(hi<low[i]||lo>data[i])){
          if(!j||hi-lo<data[i]-low[i])continue;
          data[i]=hi;low[i]=lo;
        }else{
          if(lo<low[i])low[i]=lo;
          if(hi<=data[i])break;
          data[i]=hi;
        }
        if(tree||band.owners)(band.owners??=new Uint32Array(count))[i]=tree;
        break;
      }
    }
    n=0;
  }
  return {sample,finish,bands};
}

// Town props keep their original draw after the first small cut, with
// zeroed indices. Their real bodies may since have fallen, split, or
// disappeared. Project the original paint only where a body still exists.
// A partial street cut freezes its remainder into a patch. Store just
// that pose and extent, keyed to the set that is replaced on save reload.
const frozenBodies=new WeakMap();
function pose(rig,box){
  const matrix=rig.fixed?null:rig.root.matrixWorld.clone().multiply(rig.tag.frame.clone().invert()).toArray();
  return {min:box.min.toArray(),max:box.max.toArray(),matrix};
}
export function bodyLimits(f,tool,cache){
  if(!f.spans?.length||!Array.isArray(f.o.regions))return;
  let limits;
  const regions=f.o.regions;
  for(let i=0;i<regions.length;i++){
    const {tag}=regions[i];
    if(!tag.rigs)continue;
    let bodies=cache.get(tag);
    if(!bodies){
      bodies=[];
      for(const rig of tag.rigs){
        if(!rig.group||!rig.root||!tag.frame)continue;
        rig.root.updateWorldMatrix(true,false);
        const box=new T.Box3();
        for(const part of rig.group)if(part.bounds)box.union(part.bounds);
        box.applyMatrix4(rig.root.matrixWorld);
        if(box.intersectsBox(tool.box))bodies.push(pose(rig,box));
      }
      for(const body of frozenBodies.get(tag.rigs)||[])if(body.box.intersectsBox(tool.box))bodies.push(body.pose);
      cache.set(tag,bodies);
    }
    (limits??={})[i]=bodies;
  }
  return limits;
}
// A wall can be several layers of siding, window glass and trim. Looking
// only as far as a car is long can mistake the back of the trim for the
// back of the whole building. Keep each enclosed structure separate, even
// though one draw contains all of the farms. Use the original indices so
// later scoops see the same walls, then subtract earlier cuts as usual.
export function structureBounds(f,start,end){
  const cache=f.structureBoxes??=new Map();
  if(cache.has(start))return cache.get(start);
  const g=f.world??=worldGeometry({geometry:f.original,matrixWorld:f.o.matrixWorld});
  const box=new T.Box3(),p=V(),positions=g.attributes.position,ix=g.index.array;
  for(let i=start;i<end;i++)box.expandByPoint(p.fromBufferAttribute(positions,ix[i]));
  cache.set(start,box);
  return box;
}
// A fork at the waterfront is smaller than a single triangle. Sample the
// *actual* icing in a local tangent plane to keep even tiny bites flush to
// roads, tree crowns, steep terrain and the far side of the sphere.
export function profileOf(tool,fields,objects,continuing=false){
  if(tool.r>R*.019||(!fields.length&&!objects.length))return null;
  // A terrain height map fills everything beneath a triangle. That would
  // turn a bite from below a branch inside out, or miss the vertical side
  // of a fence entirely. Project small scenery cuts along the contact
  // normal and retain both faces. Keep soil separate at the foot of a tree.
  let detail=null;
  const structures=[];
  // The old 94 cm transition to a height map could miss every wall
  // between the ground and a high roof. Keep the two-sided projection
  // through farm scale. The town-wide projection also carries paint.
  if((tool.r<=.94||tool.r<=8&&!objects.length)&&fields.some(f=>f.kind==='detail')){
    const details=[];
    for(const f of fields)if(f.kind==='detail'){
      if(f.envelopes?.length){
        let covered=0;
        for(const [start,end] of f.envelopes){
          covered+=end-start;
          const box=structureBounds(f,start,end);
          if(!tool.box.intersectsBox(box))continue;
          const cap=f.freeHeights?.find(([i])=>i===start)?.[2];
          if(cap==null||tool.box.min.y<cap)structures.push({g:f.world,start,end,cap});
        }
        if(covered===f.original.index.count)continue;
      }
      details.push(f);
    }
    if(details.length)detail=projected(tool,details,[],tool.n,true,continuing);
    fields=fields.filter(f=>f.kind!=='detail');
  }
  const ground=fields.length||objects.length?projected(tool,fields,objects,outward(tool.o)):null;
  let profile=detail?{...detail,ground}:ground;
  for(const part of structures){
    const shell=projected(tool,[],[],tool.n,true,false,part);
    if(shell){shell.ground=profile;shell.cap=part.cap;profile=shell}
  }
  return profile;
}

function projected(tool,fields,objects,y,solid=false,continuing=false,building=null){
  const {o,box}=tool;
  const x=V().crossVectors(y,Math.abs(y.z)<.96?V(0,0,1):V(1,0,0)).normalize();
  const z=V().crossVectors(x,y),scale=profileN/(2*tool.max);
  const w=profileN+1,data=new Float32Array(w*w).fill(-Infinity);
  const low=solid?new Float32Array(w*w).fill(Infinity):null;
  // A deep bite may be entirely inside the original car or hay roll.
  // Search along the cut normal for the original walls, but keep the
  // footprint and both the visual and physical cut at their exact size.
  const near=tool.max,reach=6.5; // metres, beyond the full diagonal of the valley pickup
  const above=solid&&!building?new Float32Array(w*w):null,below=solid&&!building?new Float32Array(w*w):null;
  const bounds=solid?box.clone().expandByVector(V(Math.abs(y.x),Math.abs(y.y),Math.abs(y.z)).multiplyScalar(reach)):box;
  const tints=objects.length?new Float32Array(w*w*3).fill(-1):null;
  let tint,cap,raised,limit,transform,hanging=false;
  let tree=0,owners;
  const paintHeight=tints?new Float32Array(w*w).fill(-Infinity):null;
  const a=V(),b=V(),c=V(),p=V();
  let useful=false;
  function project(v,t,k){
    p.fromArray(t,k);
    if(transform)p.applyMatrix4(transform);
    p.sub(o);
    v.set(p.dot(x)*scale+profileN/2,p.dot(y),p.dot(z)*scale+profileN/2);
  }
  function triangle(i,t,m,n,cIndex){
    project(a,t,m);project(b,t,n);project(c,t,cIndex);
    const minX=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)));
    const maxX=Math.min(profileN,Math.floor(Math.max(a.x,b.x,c.x)));
    if(minX>maxX)return;
    const minZ=Math.max(0,Math.ceil(Math.min(a.z,b.z,c.z)));
    const maxZ=Math.min(profileN,Math.floor(Math.max(a.z,b.z,c.z)));
    if(minZ>maxZ)return;
    b.sub(a);c.sub(a);
    const det=b.x*c.z-c.x*b.z;
    if(Math.abs(det)<1e-10)return;
    const su=c.z/det,sv=-b.z/det,tu=-c.x/det,tv=b.x/det;
    for(let j=minZ;j<=maxZ;j++){
      let u=(minX-a.x)*su+(j-a.z)*tu,v=(minX-a.x)*sv+(j-a.z)*tv;
      for(let k=minX;k<=maxX;k++,u+=su,v+=sv){
        if(u<-.00001||v<-.00001||u+v>1.00001)continue;
        const idx=k+j*w;
        let h=a.y+u*b.y+v*c.y;
        if(limit){
          // Bound the silhouette by what survived the earlier cuts.
          const sx=(k-profileN/2)/scale,sz=(j-profileN/2)/scale;
          const px=o.x+x.x*sx+z.x*sz+y.x*h,pz=o.z+x.z*sx+z.z*sz+y.z*h;
          if(px<limit.min[0]||px>limit.max[0]||pz<limit.min[2]||pz>limit.max[2])continue;
          h=clamp(h,(limit.min[1]-o.y-x.y*sx-z.y*sz)/y.y,(limit.max[1]-o.y-x.y*sx-z.y*sz)/y.y);
        }
        if(cap!=null&&t[m+1]+u*(t[n+1]-t[m+1])+v*(t[cIndex+1]-t[m+1])>cap)continue;
        if(building){
          if(h>data[idx])data[idx]=h;
          if(h<low[idx])low[idx]=h;
          useful=true;
          continue;
        }
        if(solid){
          // X cross Y = Z, so det < 0 faces the viewer. Multiple coats
          // on the same side (lamps, grille, decals) are one outer skin.
          // Beyond the brush only the closest crossing on each side
          // counts. Its sign says whether that wall encloses the bite.
          if(h>near){
            if(h<=reach&&(!above[idx]||h<Math.abs(above[idx])))above[idx]=det<0?h:-h;
          }else if(h< -near){
            if(h>=-reach&&(!below[idx]||-h<Math.abs(below[idx])))below[idx]=det>0?-h:h;
          }else if(det<0){
            if(h>data[idx]){
              data[idx]=h;
              if(tree||owners)(owners??=new Uint32Array(w*w))[idx]=tree;
            }
          }else if(h<low[idx]){
            low[idx]=h;
            if(tree&&data[idx]===-Infinity)(owners??=new Uint32Array(w*w))[idx]=tree;
          }
          continue;
        }
        if(hanging)raised.sample(idx,h);
        else if(h>data[idx]){data[idx]=h;useful=true}
        if(tints&&h>paintHeight[idx]){
          paintHeight[idx]=h;
          for(let l=0;l<3;l++)tints[idx*3+l]=tint?tint[m+l]*(1-u-v)+tint[n+l]*u+tint[cIndex+l]*v:-1;
        }
      }
    }
  }
  if(building){
    const {g,start,end}=building,ix=g.index.array,t=g.attributes.position.array;
    for(let i=start;i<end;i+=3)triangle(i,t,3*ix[i],3*ix[i+1],3*ix[i+2]);
    // A single overlapping triangle is a decal, not a closed volume.
    for(let i=0;i<data.length;i++)if(data[i]-low[i]<.0001)data[i]=-Infinity;
  }
  function paint(f,area){
    if(!f.treeRanges)return scan(f,area,triangle);
    // A valley draw contains many trees. Keep their profiles separate
    // and never fill an old canopy back in after its trunk is gone.
    const ranges=f.treeRanges;
    let k=0;
    scan(f,area,(i,t,m,n,cIndex)=>{
      while(k<ranges.length&&ranges[k+1]<=i)k+=3;
      const id=ranges[k]<=i?ranges[k+2]:0;
      if(tree!==id&&hanging)raised.finish(tree);
      tree=id;
      if(!tree||!f.goneTrees?.has(tree))triangle(i,t,m,n,cIndex);
    });
    if(hanging)raised.finish(tree);
    tree=0;
  }
  for(const f of fields){
    // A valley forest is one opaque draw. At large scales retain its
    // lower canopy as well as its top instead of extending it to sea level.
    if(!solid&&f.kind==='detail'&&f.spans?.length){
      hanging=true;
      raised??=raisedVolumes(data.length);
      const column=bounds.clone();
      column.min.y-=20;column.max.y+=20;
      paint(f,column);
      if(!f.treeRanges)raised.finish();
      hanging=false;
      continue;
    }
    // Mixed draws (e.g. boats and dock posts) can contain both solid
    // structures and open rigging. Never let a second, unbounded pass
    // through an enclosed structure recreate a section that fell away.
    const skip=solid&&f.envelopes?.length?f.envelopes:null;
    if(!skip&&!f.freeHeights?.length)paint(f,bounds);
    else scan(f,bounds,(i,t,m,n,k)=>{
      if(skip?.some(([start,end])=>i>=start&&i<end))return;
      cap=f.freeHeights?.find(([start,end])=>i>=start&&i<end)?.[2];
      if(cap==null||cap>box.min.y)triangle(i,t,m,n,k);
    });
    cap=undefined;
  }
  if(above)for(let i=0;i<data.length;i++){
    let front=data[i],back=low[i];
    // The far wall of an open wheel well can be missing at an oblique
    // angle. Only a continuation into an old cut can rely on a single
    // distant wall. A first cut in air needs two enclosing surfaces.
    if(front===-Infinity&&back===Infinity&&!continuing&&!(above[i]>0&&below[i]>0))continue;
    if(above[i]>0)front=above[i];
    else if(continuing&&front===-Infinity&&below[i]>0)front=near;
    if(below[i]>0)back=-below[i];
    if(front===-Infinity||back!==Infinity&&back>front){
      data[i]=-Infinity;
      continue;
    }
    data[i]=front;
    low[i]=back===Infinity?-near:back;
    useful=true;
  }
  // Keep the height of a tree, a roof or a pole even after the fork
  // spans the block. At large scale skip only geometry smaller than
  // a fraction of one sample above street level.
  const top=box.clone(),cache=new Map();top.max.y=40;
  for(const f of objects)if(f.o.visible&&f.box.max.y>.15/scale){
    tint=f.o.geometry.attributes.color?.array;
    const spans=f.spans;
    if(!spans){scan(f,top,triangle);continue}
    if(!spans.length)continue;
    // A high contact still needs the bottom face of the branch, even
    // when that face lies below the tool. scan visits ascending indices.
    top.min.y=Math.min(top.min.y,-1);
    const limits=f.limits||bodyLimits(f,tool,cache);
    let range=-1;
    scan(f,top,(i,t,m,n,k)=>{
      if(range<0||i>=Math.abs(spans[range])){
        if(hanging)raised.finish(tree);
        do{range++}while(i>=Math.abs(spans[range]));
        tree=f.treeRanges?treeAt(f.treeRanges,i):0;
        hanging=spans[range]>0;
        if(hanging)raised??=raisedVolumes(data.length);
      }
      if(!limits?.[range]&&(!tree||!f.goneTrees?.has(tree)))triangle(i,t,m,n,k);
    });
    if(hanging)raised.finish(tree);
    tree=0;
    hanging=false;
    if(limits)for(const [r,bodies] of Object.entries(limits)){
      const start=r>0?Math.abs(spans[r-1]):0,end=Math.abs(spans[r]);
      const id=f.treeRanges?treeAt(f.treeRanges,start):0;
      // The worker has intact indices. Locally read the backup of
      // the masked paint, leaving the live geometry untouched.
      const saved=f.o.regions[r]?.backup,ix=saved||f.world.index.array;
      const t=f.world.attributes.position.array;
      for(limit of bodies){
        if(!limit.matrix&&id&&f.goneTrees?.has(id))continue;
        transform=limit.matrix&&new T.Matrix4().fromArray(limit.matrix);
        hanging=spans[r]>0||!!transform&&limit.min[1]>.3;
        if(hanging)raised??=raisedVolumes(data.length);
        for(let i=saved?0:start,last=i+end-start;i<last;i+=3)triangle(i,t,ix[i]*3,ix[i+1]*3,ix[i+2]*3);
        if(hanging)raised.finish(limit.matrix?0:id);
      }
      hanging=false;transform=limit=null;
    }
  }
  const frame={x:x.toArray(),y:y.toArray(),z:z.toArray(),scale,n:profileN};
  let profile=useful?{...frame,data,low,owners}:null;
  if(raised)for(const band of raised.bands)profile={...frame,...band,ground:profile};
  if(profile)profile.tints=tints;
  return profile;
}

export function profileDepth(geo,tool,profile,surface){
  const {o}=tool;
  const street=tool.box.max.y>-.54&&tool.box.min.y<.44&&
    Math.abs(o.x)<60+tool.max&&Math.abs(o.z)<90+tool.max;
  function base(x,y,z){
    return street&&Math.abs(x)<=60&&Math.abs(z)<=90&&y>-B?surface(x,z)-y:geo.depth(x,y,z);
  }
  if(!profile)return base;
  const {data,scale,x:X,y:Y,z:Z,low,cap}=profile;
  const terrain=profile.ground?profileDepth(geo,tool,profile.ground,surface):base;
  const w=profileN+1;
  return (x,y,z)=>{
    if(cap!=null&&y>cap)return terrain(x,y,z);
    const a=x-o.x,b=y-o.y,c=z-o.z;
    const u=(a*X[0]+b*X[1]+c*X[2])*scale+profileN/2;
    const v=(a*Z[0]+b*Z[1]+c*Z[2])*scale+profileN/2;
    if(u<0||u>=profileN||v<0||v>=profileN)return terrain(x,y,z);
    const i=u|0,j=v|0,f=u-i,g=v-j,t=i+j*w;
    const h=(data[t]*(1-f)+data[t+1]*f)*(1-g)+(data[t+w]*(1-f)+data[t+w+1]*f)*g;
    if(!Number.isFinite(h))return terrain(x,y,z);
    const at=a*Y[0]+b*Y[1]+c*Y[2],d=h-at;
    if(low){
      const back=(low[t]*(1-f)+low[t+1]*f)*(1-g)+(low[t+w]*(1-f)+low[t+w+1]*f)*g;
      // With only one face inside the brush the object continues beyond
      // it. A second, distinct face limits the depth of thin boards.
      const inside=h-back>.00005?Math.min(d,at-back):d;
      return Math.max(terrain(x,y,z),cap==null?inside:Math.min(inside,cap-y));
    }
    return street&&Math.abs(x)<=60&&Math.abs(z)<=90&&y>-B?Math.max(d,surface(x,z)-y):d;
  };
}

function topping(f){
  const m=f.mat;
  if(!m.isNodeMaterial||m.userData.staticIcing)return m;
  return f.topping??=m.userData.staticSkin||new T.MeshLambertMaterial({
    vertexColors:m.vertexColors,side:T.DoubleSide,color:m.color,map:m.map,alphaTest:m.alphaTest});
}
// A forkful can intersect multiple materials, a house and the ground,
// or the seafloor and its older filling. Only commit the intersected
// ranges to the cut log. Untouched paint stays in its original draw.
export function cutShell(outer,props,tool,make,changes,physics,rigBounds){
  const point=V(),diagonal=V(),{r}=tool;
  const edited=new Set();
  function slice(f){
    const {o,box,kind}=f;
    if(!o.visible||!o.geometry.index)return;
    box.getCenter(point);
    const radius=.5*box.getSize(diagonal).length(),d=tool.distance(point.x,point.y,point.z);
    if(d>2.2*radius+.11*r)return;
    const offsets=tool.closed?null:activeOffsets(f,tool);
    if(offsets&&!offsets.length)return;
    const hit=tool.closed?trimLayer(f,tool,changes):portion(f,offsets,tool,changes);
    if(!hit)return;
    if(o.regions){
      // Static batches store ranges in draw order. One search across
      // uncut regions suffices, even when only the last object was hit.
      let start=-1,next=-1;
      for(const region of o.regions)if(!region.tag.rigs){
        if(f.consumed){edited.add(region.tag);continue}
        const first=region.start/3;
        if(start<0||first<start||next>=0&&next<first){
          start=first;
          next=f.hidden?.indexOf(1,first)??-1;
        }
        if(next>=0&&next<region.end/3)edited.add(region.tag);
      }
    }
    const mat=topping(f);
    if(hit.rest)make(hit.rest,kind==='prop'?mat:f.mat,f);
    if(hit.take)make(hit.take,mat).renderOrder=o.renderOrder;
  }
  for(const f of outer)slice(f);
  for(const f of props)slice(f);
  for(const tag of edited)if(!tag.largeCut){
    tag.largeCut=true;changes.push(()=>{tag.largeCut=false});
  }
  // Re-cut a car or fragment that has already fallen. Read its current
  // rigid-body transform before freezing the new cut into the landscape.
  for(const {rig,whole} of crossingRigs(physics?.rigs,tool,rigBounds)){
    // A closed bite carries a single skin. A fallen car completely
    // inside that skin contributes no boundary triangles. Keep the
    // exact body for Undo and avoid rebuilding its discarded pieces.
    if(whole||rig.fixed&&tool.trees?.has(rig.tag.treeId)){
      changes.push(physics.freeze(rig));
      continue;
    }
    const pieces=[];
    let changed=false;
    for(const part of rig.group)for(const o of (part.skin||part.root).children){
      const f=section(o);
      if(rig.fixed)f.treeId=rig.tag.treeId;
      const {rest,take,removed}=currentRigCut(o,tool);
      if(take||removed)changed=true;
      pieces.push({f,take,rest});
    }
    if(!changed)continue;
    let frozen;
    if(rig.tag?.rigs&&rig.tag.frame){
      const box=new T.Box3();
      for(const {rest} of pieces)if(rest){
        if(!rest.boundingBox)rest.computeBoundingBox();
        box.union(rest.boundingBox);
      }
      if(!box.isEmpty()){
        const set=rig.tag.rigs;
        if(!frozenBodies.has(set))frozenBodies.set(set,new Set());
        const bodies=frozenBodies.get(set),body={box,pose:pose(rig,box)};
        bodies.add(body);frozen=()=>bodies.delete(body);
      }
    }
    const restore=physics.freeze(rig);
    changes.push(frozen?()=>{frozen();restore()}:restore);
    for(const {f,take,rest} of pieces){
      if(rest)make(rest,f.mat,f);
      if(take)make(take,topping(f));
    }
  }
}

function* remaining(solids,cells){
  for(const m of solids)if(m.visible)yield m;
  for(const c of cells)if(c.patch)for(const m of c.patch.children){
    if(m.visible&&(m.tile||m.earthLayer==='terrain'||m.earthLayer==='globe'))yield m;
  }
}
export function remainingSurface(solids,cells){
  const children=[...remaining(solids,cells)];
  return children.length?[{root:{children},center}]:[];
}
function outwardFaces(g,finish,visit){
  const v=g.attributes.position,idx=g.index.array;
  const stride=3*Math.max(1,Math.ceil(idx.length/(finish?18000:7500)));
  const a=V(),b=V(),c=V(),n=V(),mid=V();
  for(let i=0;i<idx.length;i+=stride){
    if(idx[i]===idx[i+1])continue;
    a.fromBufferAttribute(v,idx[i]);b.fromBufferAttribute(v,idx[i+1]);c.fromBufferAttribute(v,idx[i+2]);
    mid.copy(a).add(b).add(c).multiplyScalar(1/3).sub(center);
    n.crossVectors(b.sub(a),c.sub(a));
    const surface=n.dot(mid);
    if(surface<=1e-11)continue;
    const radial=mid.length();
    mid.multiplyScalar(1/radial);
    visit(mid,surface,radial,stride);
  }
}
function accumulate(areas,dir,peak,radial,area){
  const key=Math.round(dir.x*13)*1024+Math.round(dir.y*13)*32+Math.round(dir.z*13);
  let bin=areas.get(key);
  if(!bin){
    bin={area:0,peak:0,dir:V()};
    areas.set(key,bin);
  }
  bin.area+=area;
  if(peak>bin.peak){bin.peak=peak;bin.dir.copy(dir);bin.radial=radial}
}

// Store only the part of the foot search independent of the player's
// location. Most street-sized bites occupy one direction at world scale.
// The volume cache tracks both buffers and their versions through Undo.
export function prepareFooting(m){
  if(!(m.tile||m.earthLayer==='terrain'||m.earthLayer==='globe'))return;
  const g=m.geometry,record=surfaceMeasure(g,center);
  if(record.footing)return record.footing;
  const bounds=new T.Box3(),areas=new Map(),peak=V();
  let largest=0;
  function measure(dir,surface){
    if(surface>largest){largest=surface;peak.copy(dir)}
    bounds.expandByPoint(dir);
  }
  const same=g.index.count<=7500;
  outwardFaces(g,true,(dir,surface,radial,stride)=>{
    accumulate(areas,dir,surface,radial,surface*stride);
    if(same)measure(dir,surface);
  });
  if(!same)outwardFaces(g,false,measure);
  return record.footing={bins:[...areas.values()],bounds,largest,peak};
}
// Find a place to put a foot when a bite cuts all the way through.
// Rank real outward-facing triangles. Group them by direction so a tiny
// fleck or a single long triangle cannot outrank a whole remaining piece.
export function edgeOf(solids,cells,up,finish){
  const target=V(),areas=new Map(),candidates=[];
  let best=0,minimum=0;
  const value=(mid,surface)=>surface**.22*(1.033+mid.dot(up))**24;
  function rank(mid,surface){
    const score=value(mid,surface);
    if(score>best){best=score;target.copy(mid)}
  }
  function group(mid,surface,radial,stride){
    accumulate(areas,mid,surface,radial,surface*stride);
  }
  for(const m of remaining(solids,cells)){
    if(m.tile||m.sheet){
      const {bins,bounds,largest,peak}=prepareFooting(m);
      if(finish){
        for(const bin of bins)accumulate(areas,bin.dir,bin.peak,bin.radial,bin.area);
        continue;
      }
      if(!largest)continue;
      // Cuts arrive from the tiniest to the largest. Get a guaranteed
      // score from one real triangle of each patch before scanning any
      // of them. Otherwise each new bite can beat the previous one and
      // a late landing walks millions of faces during the fork lift.
      minimum=Math.max(minimum,value(peak,largest));
      // The best possible alignment with up is at a corner of the
      // direction bounds. Only reject when even that cannot win.
      const {min,max}=bounds,{x,y,z}=up;
      const near=1.033+x*(x<0?min.x:max.x)+y*(y<0?min.y:max.y)+z*(z<0?min.z:max.z);
      const cap=largest**.22*(near+1e-12)**24;
      if(cap>=minimum)candidates.push({geometry:m.geometry,cap});
    }else if(finish)outwardFaces(m.geometry,true,group);
    else candidates.push({geometry:m.geometry,cap:Infinity});
  }
  if(!finish){
    // Retain the old visit order and exact tie breaking. The lower
    // bound is only a rejection test, never a substitute for a hit.
    for(const {geometry,cap} of candidates){
      if(cap>=Math.max(best,minimum))outwardFaces(geometry,false,rank);
    }
    return best?target:null;
  }
  // Looking down at the last pieces, favor a patch with some cake
  // behind its surface. An overlapping lip can be thinner than a tine.
  const tools=[];
  for(const c of cells)if(c.patch&&c.tool.r>.004*R)tools.push(c.tool);
  tools.reverse();
  function intact(x,y,z){
    for(const t of tools){
      const u=x-t.o.x,v=y-t.o.y,w=z-t.o.z;
      if(u*u+v*v+w*w<t.max*t.max&&t.distance(x,y,z)<0)return false;
    }
    return true;
  }
  const choices=Array.from(areas.values());
  for(const t of choices)t.rank=t.area**.56*(1.033+t.dir.dot(up))**2.3;
  choices.sort((a,b)=>b.rank-a.rank);
  for(let i=0;i<Math.min(96,choices.length);i++){
    const {dir,radial,rank}=choices[i];
    let weight=.035;
    for(const step of [.013,.04,.095,.18,.29]){
      const h=radial-step*R;
      if(h<0||!intact(dir.x*h,dir.y*h+center.y,dir.z*h))break;
      weight+=.25;
    }
    const score=rank*weight;
    if(score>best){best=score;target.copy(dir)}
  }
  return best?target:null;
}
