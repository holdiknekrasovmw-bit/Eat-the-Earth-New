import {releaseCut} from './cut-lifetime.js';
import * as T from 'three/webgpu';
import {V,Surface,clamp,fade,mix,rng} from './lib.js';
import {connected,crownSection} from './stock.js';
import {loosen,missing,nearbyGaps,inGap,subset,supportWindow} from './support.js';

import {flavor} from './portions.js';
import {measure,planetServing,serving} from './serving.js';
import {sunlight} from './day.js';

import {leafSection,leafMask} from './leaf-cut.js';
import {spoon} from './tear.js';
import {stageMesh} from './replay-mesh.js';

function positions(geo){
  const {position,normal,uv,color,twig}=geo.attributes;
  const a=position.array,b=normal.array,c=uv.array,d=color.array;
  const refs=position.count>24000&&geo.index.count<position.count*.6?new Map():new Array(position.count);
  const map=refs instanceof Map;
  return i=>{
    let v=map?refs.get(i):refs[i];
    if(v)return v;
    const j=i*3;
    v=[a[j],a[j+1],a[j+2],b[j],b[j+1],b[j+2],c[i*2],c[i*2+1],d[j],d[j+1],d[j+2]];
    if(twig)v[11]=twig.array[i];
    v.id=i;
    if(map)refs.set(i,v);else refs[i]=v;
    return v;
  };
}
function interp(a,b,t){
  const q=new Array(a.length);
  for(let i=0;i<a.length;i++)q[i]=a[i]+(b[i]-a[i])*t;
  // Branch stations are continuous. Negative whole-tree labels are
  // discrete, or cutting between two trees could invent a third ID.
  if(a.length>11&&(a[11]<0||b[11]<0))q[11]=t<.5?a[11]:b[11];
  return q;
}
// Far from the fork most faces need only their original indices. Keep
// them as references until we know there is a cut, then copy attributes
// straight into the final buffers alongside newly interpolated vertices.
function store(geometry,side){
  const count=geometry.attributes.position.count;
  const vertices=[],idx=[];
  let ids;
  const sparse=count>24000&&geometry.index.count<count*.6?new Map():null;
  function source(i){
    if(sparse){
      let n=sparse.get(i);
      if(n===undefined){n=vertices.push(i)-1;sparse.set(i,n)}
      return n;
    }
    ids??=new Uint32Array(count);
    return (ids[i]||=vertices.push(i))-1;
  }
  function get(v){
    if(v.id<count)return source(v.id);
    return v[side]??=vertices.push(v)-1;
  }
  function finish(replay=false){
    if(!idx.length)return null;
    const result=new T.BufferGeometry(),size=vertices.length;
    const Index=size>=65535?Uint32Array:Uint16Array;
    result.setIndex(new T.BufferAttribute(new Index(idx),1));
    // Walk the remap once. Most of a repeatedly cut roof still points
    // into the previous typed buffers. Only crossings use vertex tuples.
    const {position,normal,uv,color,twig}=geometry.attributes;
    const p=new Float32Array(3*size),n=new Float32Array(3*size);
    const c=new Float32Array(3*size),u=new Float32Array(2*size),path=twig&&new Float32Array(size);
    const src=position.array,nrm=normal.array,tint=color.array,tex=uv.array;
    for(let i=0;i<size;i++){
      const v=vertices[i],j=i*3,k=i*2;
      if(typeof v==='number'){
        const a=v*3,b=v*2;
        p[j]=src[a];p[j+1]=src[a+1];p[j+2]=src[a+2];
        n[j]=nrm[a];n[j+1]=nrm[a+1];n[j+2]=nrm[a+2];
        u[k]=tex[b];u[k+1]=tex[b+1];
        c[j]=tint[a];c[j+1]=tint[a+1];c[j+2]=tint[a+2];
        if(path)path[i]=twig.array[v];
      }else{
        p[j]=v[0];p[j+1]=v[1];p[j+2]=v[2];
        n[j]=v[3];n[j+1]=v[4];n[j+2]=v[5];
        u[k]=v[6];u[k+1]=v[7];
        c[j]=v[8];c[j+1]=v[9];c[j+2]=v[10];
        if(path)path[i]=v[11];
      }
    }
    result.setAttribute('position',new T.BufferAttribute(p,3));
    result.setAttribute('normal',new T.BufferAttribute(n,3));
    result.setAttribute('uv',new T.BufferAttribute(u,2));
    result.setAttribute('color',new T.BufferAttribute(c,3));
    if(path)result.setAttribute('twig',new T.BufferAttribute(path,1));
    if(replay)stageMesh(result,geometry,vertices);
    return result;
  }
  return {idx,finish,get,
    original(a,b,c){idx.push(source(a),source(b),source(c))},
    tri(a,b,c){idx.push(get(a),get(b),get(c))},
    quad(a,b,c,d){
      // Use the same diagonal from either winding of a folded leaf.
      // The cut rim can twist out of plane as the server carries it.
      const i=get(a),j=get(b),k=get(c),l=get(d);
      if(Math.min(i,k)<=Math.min(j,l))idx.push(i,j,k,i,k,l);
      else idx.push(i,j,l,j,k,l);
    }
  };
}
const length2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
function edgeLength2(a,i,j){
  i*=3;j*=3;
  return (a[i]-a[j])**2+(a[i+1]-a[j+1])**2+(a[i+2]-a[j+2])**2;
}
function intersects(a,i,j,k,lo,hi){
  i*=3;j*=3;k*=3;
  return !(Math.min(a[i],a[j],a[k])>hi.x||Math.max(a[i],a[j],a[k])<lo.x||
          Math.min(a[i+1],a[j+1],a[k+1])>hi.y||Math.max(a[i+1],a[j+1],a[k+1])<lo.y||
          Math.min(a[i+2],a[j+2],a[k+2])>hi.z||Math.max(a[i+2],a[j+2],a[k+2])<lo.z);
}
// Adaptive bisection keeps distant triangles identical to the street.
// A shared root finder puts both sides of a cut at the same coordinates.
export function split(geometry,tool,onlyInside=false,icing=false,curlLimit=Infinity,biteBounds=null,replay=false,foldPaint=false){
  if(!geometry.boundingBox)geometry.computeBoundingBox();
  if(!geometry.boundingBox.intersectsBox(tool.box))return {rest:geometry};
  const {r,box:{min,max},distance}=tool;
  // The axis-aligned tool box is much wider than a blade. Often an
  // entire earlier cut sits beside it, so leave that mesh untouched.
  const dense=geometry.index.count>=6144&&geometry.index.count>=geometry.attributes.position.count*.6;
  if(dense&&distance.boxSign?.(geometry.boundingBox)>0)return {rest:geometry};
  const broad=r>.22;
  // Replaying a swallowed ground bite only needs the surviving surface.
  // Keep testing the very same edges and generating the same outside
  // vertices, but never stitch, allocate or upload a discarded forkful.
  const restOnly=tool.restOnly&&!onlyInside&&!icing;
  let removed=false;
  // A swallowed prop still needs its exact centre for the impulse. The
  // carried mesh would round each position to Float32 before measuring it.
  // Stitching adds indices only, so collect the vertices as they are emitted.
  const point=biteBounds&&V();
  function include(v){
    removed=true;
    biteBounds.expandByPoint(point.set(Math.fround(v[0]),Math.fround(v[1]),Math.fround(v[2])));
  }
  const read=positions(geometry),a=geometry.attributes.position.array,ix=geometry.index.array;
  const outside=store(geometry,'outside'),inside=restOnly?null:biteBounds?{
    original(i,j,k){
      removed=true;
      biteBounds.expandByPoint(point.fromArray(a,i*3));
      biteBounds.expandByPoint(point.fromArray(a,j*3));
      biteBounds.expandByPoint(point.fromArray(a,k*3));
    },
    tri(a,b,c){include(a);include(b);include(c)},
    quad(a,b,c,d){include(a);include(b);include(c);include(d)}
  }:store(geometry,'inside');
  // A split shared by two triangles needs one distance evaluation and a
  // single pair of new vertices. Keep UV seams separate by source index.
  const mids=new Map(),crossings=new Map();
  let next=geometry.attributes.position.count;
  const pair=(u,v)=>Math.min(u.id,v.id)*16777216+Math.max(u.id,v.id);
  function halfEdge(u,v){
    const key=pair(u,v);
    let p=mids.get(key);
    if(!p){
      p=interp(u,v,.5);p.id=next++;
      mids.set(key,p);
    }
    return p;
  }
  // Previous strokes already tessellated their rims to crumb scale.
  // Most of those triangles need only a side, not 3 full vertex tuples.
  // Cache the exact signed distance so mixed faces can use it too.
  const sourceCount=next,distances=dense?new Float64Array(sourceCount).fill(NaN):null;
  function signed(i){
    const d=distances[i];
    if(d===d)return d;
    const j=i*3;
    return distances[i]=distance(a[j],a[j+1],a[j+2]);
  }
  function test(q){return q.d??=distances&&q.id<sourceCount?signed(q.id):distance(q[0],q[1],q[2])}
  function edge(a,b){
    if(a.d<0)return edge(b,a);
    const key=pair(a,b);
    const existing=crossings.get(key);
    if(existing)return existing;
    let l=0,h=1,pl=a.d,ph=b.d,t,d;
    for(let i=0;i<(broad?7:3);i++){
      t=mix(l,h,pl/(pl-ph));
      d=distance(mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t));
      if(Math.abs(d)<r*.00025)break;
      if(d>0){l=t;pl=d}else{h=t;ph=d}
    }
    const q=interp(a,b,t);q.d=d;
    crossings.set(key,q);
    return q;
  }
  // The original coating curls inward where it breaks. Reuse each
  // triangle's exact cut edge, including its paint UVs. This gives the
  // torn shell visible thickness even at shallow viewing angles.
  const grad=V(),face=V(),across=V(),rim=V();
  const eps=r*.047;
  // The thin coat on the fork also has an underside. Turn it back into
  // the released piece at the original seam, preserving the material UVs.
  const fondant=!broad&&!!tool.params?.[7]?.edge;
  function glaze(v){
    const [x,y,z,nx,ny,nz]=v;
    face.set(nx,ny,nz).normalize();
    const {o,seed}=tool;
    rim.set(x-o.x,y-o.y,z-o.z).multiplyScalar(1/r);
    const facing=face.dot(tool.n);
    if(facing<.08||rim.dot(tool.n)<-.74)return [v,v,v];
    grad.set(distance(x-eps,y,z)-distance(x+eps,y,z),
             distance(x,y-eps,z)-distance(x,y+eps,z),
             distance(x,y,z-eps)-distance(x,y,z+eps)).normalize();
    across.copy(grad).addScaledVector(rim,-.31);
    across.addScaledVector(face,-across.dot(face)).normalize();
    const g=Math.sin(5*rim.x-13.1*rim.z+17.7*rim.y+(seed&63));
    const b=Math.min(r,curlLimit)*fade(.08,.43,facing)*(.93+.166*g);
    function roll(l,d,angle,tint){
      const t=b*l,h=b*d;
      grad.copy(face).multiplyScalar(Math.cos(angle)).addScaledVector(across,Math.sin(angle));
      return [x+t*across.x-h*face.x,y+t*across.y-h*face.y,z+t*across.z-h*face.z,
        grad.x,grad.y,grad.z,v[6],v[7],v[8]*tint,v[9]*tint,v[10]*tint];
    }
    const arc=[v,roll(.051,.016,.665,1.035),roll(.07,.094,1.497,.524)];
    if(fondant){
      const sag=.051+.009*Math.sin(rim.x*27+rim.y*22+rim.z*19);
      arc.push(roll(.008,.016,-.764,.927),roll(.033,sag,-1.693,.612));
    }
    if(v.length>11)for(const q of arc)q[11]=v[11];
    return arc;
  }
  function turnEdge(x,y){
    const i=x.curl??=glaze(x),j=y.curl??=glaze(y);
    if(i[1]===x&&j[1]===y)return;
    if(fondant){
      const a=i[3]||x,b=i[4]||x,c=j[3]||y,d=j[4]||y;
      inside.quad(y,x,a,c);
      inside.quad(c,a,b,d);
    }
    for(let k=0;k<2;k++){
      outside.quad(i[k],j[k],j[k+1],i[k+1]);
    }
  }
  const level=r*.056,limit=level*level,interior=[];
  // A fine edge and a coarse neighbour agree at rest, but the extra
  // midpoint moves independently when the icing bends. Stitch the
  // carried faces to the rim once both sides have finished splitting.
  function stitch(a,b,c){
    const ab=mids.get(pair(a,b)),bc=mids.get(pair(b,c)),ca=mids.get(pair(c,a));
    // Resolve ties in the same order on the front and back.
    const i=ab?.inside??Infinity,j=bc?.inside??Infinity,k=ca?.inside??Infinity;
    if(i<Infinity&&i<=j&&i<=k){stitch(a,ab,c);stitch(ab,b,c);return}
    if(j<Infinity&&j<=k){stitch(b,bc,a);stitch(bc,c,a);return}
    if(k<Infinity){stitch(c,ca,b);stitch(ca,a,b);return}
    inside.tri(a,b,c);
  }
  function emit(side,a,b,c){
    if(side<0){
      if(restOnly){removed=true;return}
      if(!biteBounds&&(!broad||icing)&&(length2(a,b)>limit||length2(b,c)>limit||length2(c,a)>limit)){
        // Mark only midpoints retained by a drawn triangle. A broad
        // cut may discard entire subtrees after checking the edge.
        inside.get(a);inside.get(b);inside.get(c);
        interior.push(a,b,c);
      }else inside.tri(a,b,c);
    }else if(side>0&&!onlyInside)outside.tri(a,b,c);
  }
  // Delay writing a bisected face until a child actually crosses the cut.
  // On a large scoop a single spoke, shingle or raised trim strip may
  // otherwise leave thousands of redundant triangles in every snapshot.
  function subdivide(a,b,c,depth){
    const d=halfEdge(a,b);
    const left=cut(a,d,c,depth);
    // A small cut across a long flat house panel needs high resolution
    // at the rim only. Keep its untouched siblings as their original
    // face, with the same linear UVs, tint and normals. Carry all the
    // original interior splits so the icing still bends along the fork.
    const defer=broad||foldPaint&&left===1;
    if(!defer)emit(left,a,d,c);
    const right=cut(d,b,c,depth);
    if(defer&&left===right)return left;
    if(defer)emit(left,a,d,c);
    emit(right,d,b,c);
    return 0;
  }
  function cut(a,b,c,depth=0){
    const A=test(a),B=test(b),C=test(c);
    const ab=length2(a,b),bc=length2(b,c),ca=length2(c,a);
    const s=Math.sqrt(Math.max(ab,bc,ca));
    if(Math.min(A,B,C)>s*1.038+r*.063)return 1;
    if(Math.max(A,B,C)<-s*.97-r*.053)return -1;
    if(s>level&&depth<26){
      // Split the longest edge. Unchanged larger triangles do not need
      // extra edges where this recursion meets the original shell.
      if(ab>=bc&&ab>=ca)return subdivide(a,b,c,depth+1);
      if(bc>=ca)return subdivide(b,c,a,depth+1);
      return subdivide(c,a,b,depth+1);
    }
    if(A>=0&&B>=0&&C>=0)return 1;
    if(A<0&&B<0&&C<0)return -1;
    // Rotate the triangle until A is the vertex on its own.
    if((B<0)!==(C<0)){
      if((A<0)===(C<0)){const d=a;a=b;b=c;c=d}
      else{const d=a;a=c;c=b;b=d}
    }
    const x=edge(a,b),y=edge(a,c),one=a.d<0?inside:outside,two=a.d<0?outside:inside;
    if(icing)one===inside?turnEdge(x,y):turnEdge(y,x);
    if(restOnly)removed=true;
    if(one&&(!onlyInside||one===inside))one.tri(a,x,y);
    if(two&&(!onlyInside||two===inside))two.quad(x,b,c,y);
    return 0;
  }
  // A wide tool can cover whole runs of triangles from earlier cuts.
  // Bound short consecutive runs only once we enter the working area.
  // A thin run crossing the rim takes exactly the original split path.
  const block=broad&&distances&&distance.boxSign&&new T.Box3();
  let count=0,end=0,side=0;
  for(let i=0;i<ix.length;i+=3){
    const j=ix[i],k=ix[i+1],l=ix[i+2];
    if(!intersects(a,j,k,l,min,max)){
      if(!onlyInside)outside.original(j,k,l);
    }else{
      count++;
      if(distances){
        if(block&&i>=end){
          end=Math.min(ix.length,i+3*96);
          const {min:lo,max:hi}=block.makeEmpty();
          for(let h=i;h<end;h++){
            const p=3*ix[h],x=a[p],y=a[p+1],z=a[p+2];
            if(x<lo.x)lo.x=x;if(x>hi.x)hi.x=x;
            if(y<lo.y)lo.y=y;if(y>hi.y)hi.y=y;
            if(z<lo.z)lo.z=z;if(z>hi.z)hi.z=z;
          }
          side=distance.boxSign(block);
        }
        if(side>0){
          if(!onlyInside)outside.original(j,k,l);
          continue;
        }
        const s=Math.sqrt(Math.max(edgeLength2(a,j,k),edgeLength2(a,k,l),edgeLength2(a,l,j)));
        if(side<0&&(!icing||s<=level)){
          if(restOnly)removed=true;
          else inside.original(j,k,l);
          continue;
        }
        const A=signed(j),B=signed(k),C=signed(l);
        if(s<=level?A>=0&&B>=0&&C>=0:Math.min(A,B,C)>s*1.038+r*.063){
          if(!onlyInside)outside.original(j,k,l);
          continue;
        }
        // Long icing edges still need their shared midpoints stitched.
        if(s<=level?A<0&&B<0&&C<0:broad&&!icing&&Math.max(A,B,C)<-s*.97-r*.053){
          if(restOnly)removed=true;
          else inside.original(j,k,l);
          continue;
        }
      }
      const u=read(j),v=read(k),w=read(l);
      emit(cut(u,v,w),u,v,w);
    }
  }
  if(restOnly||biteBounds)return removed?{rest:outside.finish(replay&&!!biteBounds),removed}:{rest:geometry};
  for(let i=0;i<interior.length;i+=3)stitch(interior[i],interior[i+1],interior[i+2]);
  if(!count||inside.idx.length===0)return {rest:geometry};
  return {rest:onlyInside?null:outside.finish(),take:inside.finish()};
}

function mesh(g,src,p){
  if(!g)return;
  const m=new T.Mesh(g,src.material);
  m.castShadow=src.castShadow;m.receiveShadow=src.receiveShadow;
  m.renderOrder=src.renderOrder;m.layers.enable(1);m.name=src.name;
  if(p){p.root.add(m);m.portion=p}
  return m;
}
function section(g,groups){
  const map=groups.classify,twig=groups.atArm&&g.attributes.twig?.array;
  const a=g.attributes.position.array,ix=g.index.array;
  const bins=groups.map(()=>store(g));
  for(let i=0;i<ix.length;i+=3){
    const s=ix[i]*3,t=ix[i+1]*3,u=ix[i+2]*3;
    const j=twig?groups.atArm((twig[ix[i]]+twig[ix[i+1]]+twig[ix[i+2]])/3):
      map((a[s]+a[t]+a[u])/3,(a[s+1]+a[t+1]+a[u+1])/3,(a[s+2]+a[t+2]+a[u+2])/3);
    bins[j].original(ix[i],ix[i+1],ix[i+2]);
  }
  return bins.map(o=>o.finish());
}

// Build one shared irregular surface for the scoop and the hollow. Keep the
// cut registered in material space so exposed layers line up on every bite.
// Fragments still attached to a break cast short shadows across it. These
// are part of the cut mesh and split again if a later scoop crosses them.
let grain;
export function scatter(g,tool,seed,grainScale,inside=null,biteBounds=null){
  // At the scale of a continent even a single grain would be a town.
  // Keep flecks embedded in the torn wall, below the intact icing.
  const giant=inside?fade(170,1340,tool.r):0;
  grainScale*=1-.64*giant;
  if(!grain){
    const shape=new T.IcosahedronGeometry(1,0),a=shape.attributes.position;
    const corners=[],tris=[],seen=new Map();
    for(let i=0;i<a.count;i++){
      const p=V().fromBufferAttribute(a,i);
      const key=p.toArray().join(',');
      if(!seen.has(key)){seen.set(key,corners.length);corners.push(p)}
      tris.push(seen.get(key));
    }
    shape.dispose();grain={corners,tris};
  }
  const {corners,tris}=grain,{position,normal,color,uv}=g.attributes;
  const rnd=rng(tool.seed+seed),chips=new Surface();
  const sites=Math.min(147,Math.ceil(position.count*.026));
  const center=V(),n=V(),tip=biteBounds&&V();
  for(let i=0;i<sites;i++){
    const k=Math.floor(position.count*rnd());
    center.fromBufferAttribute(position,k);n.fromBufferAttribute(normal,k);
    const amount=rnd()<.3?2:1;
    const loose=i%9===0&&k%3!==0;
    const r=grainScale*(loose?rnd.range(.038,.071):.013+.022*rnd()**1.71);
    if(giant>0&&inside(center.x,center.y,center.z)<r*giant*1.8)continue;
    center.addScaledVector(n,-r*rnd.range(.08,.67));
    const tint=color.getX(k)*rnd.range(.74,1.21);
    for(let j=0;j<amount;j++){
      const v=chips.pos.length/3,sx=rnd.range(.7,1.23),sy=rnd.range(.52,1.02);
      for(const unit of corners){
        const length=r*rnd.range(.69,1.27);
        const x=center.x+length*unit.x*sx,y=center.y+length*unit.y*sy,z=center.z+length*unit.z;
        if(biteBounds)biteBounds.expandByPoint(tip.set(Math.fround(x),Math.fround(y),Math.fround(z)));
        else chips.vert(x,y,z,uv.getX(k),uv.getY(k),tint,[unit.x,unit.y,unit.z]);
      }
      if(biteBounds){
        center.x+=r*rnd.range(-1.6,1.6);center.y+=r*rnd.range(-1.07,.97);
        continue;
      }
      const first=position.count+v;
      for(const t of tris)chips.idx.push(first+t);
      // Give each raised crumb a real connection to the point it grew
      // from. Its vertices alone can be farther from the sponge than a
      // nearby chip separated by air. The base is cut by later strokes.
      const dx=position.getX(k)-center.x,dy=position.getY(k)-center.y,dz=position.getZ(k)-center.z;
      let best=-Infinity,base=0;
      for(let t=0;t<tris.length;t+=3){
        const a=corners[tris[t]],b=corners[tris[t+1]],c=corners[tris[t+2]];
        const fit=(a.x+b.x+c.x)*dx+(a.y+b.y+c.y)*dy+(a.z+b.z+c.z)*dz;
        if(fit>best){best=fit;base=t}
      }
      const a=first+tris[base],b=first+tris[base+1],c=first+tris[base+2];
      chips.tri(a,b,k);chips.tri(b,c,k);chips.tri(c,a,k);
      center.x+=r*rnd.range(-1.6,1.6);center.y+=r*rnd.range(-1.07,.97);
    }
  }
  if(biteBounds)return;
  for(const [k,extra] of [['position',chips.pos],['color',chips.rgb],['normal',chips.nrm],['uv',chips.uv]]){
    const prev=g.attributes[k],data=new Float32Array(prev.array.length+extra.length);
    data.set(prev.array);data.set(extra,prev.array.length);
    g.setAttribute(k,new T.BufferAttribute(data,prev.itemSize));
  }
  const ix=g.index.array,mode=g.attributes.position.count>=65535?Uint32Array:Uint16Array;
  const result=new mode(ix.length+chips.idx.length);
  result.set(ix);result.set(chips.idx,ix.length);g.setIndex(new T.BufferAttribute(result,1));
}

const bases=new Map();
function sphere(detail=27){
  if(bases.has(detail))return bases.get(detail);
  const geo=new T.IcosahedronGeometry(1,detail),pos=geo.attributes.position;
  const map=new Map(),normals=[],indices=[];
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i),v=pos.getY(i),f=pos.getZ(i);
    const k=Math.round(u*1e4)*1e10+Math.round(v*1e4)*1e5+Math.round(f*1e4);
    let j=map.get(k);
    if(j===undefined){j=normals.length;normals.push([u,v,f]);map.set(k,j)}
    indices.push(j);
  }
  geo.dispose();
  const basis={normals,indices,spare:null};
  bases.set(detail,basis);
  return basis;
}
// A sign or fence can be thinner than the distance between adjacent
// samples on a giant spoon. Clip those same triangles to the slab first,
// so both faces participate even if every original vertex was in air.
function clipSlab(points,indices,inside,axis,limit,sign){
  const out=[],crossings=new Map(),stride=points.length;
  function edge(i,j){
    const key=Math.min(i,j)*stride+Math.max(i,j);
    let id=crossings.get(key);
    if(id!==undefined)return id;
    const a=points[i],b=points[j],t=(limit-a[axis])/(b[axis]-a[axis]);
    const x=mix(a.x,b.x,t),y=mix(a.y,b.y,t),z=mix(a.z,b.z,t);
    id=points.length;
    points.push({x,y,z,f:mix(a.f,b.f,t),d:inside(x,y,z)});
    crossings.set(key,id);
    return id;
  }
  for(let i=0;i<indices.length;i+=3){
    let a=indices[i],b=indices[i+1],c=indices[i+2];
    const A=(points[a][axis]-limit)*sign>=0;
    const B=(points[b][axis]-limit)*sign>=0;
    const C=(points[c][axis]-limit)*sign>=0;
    if(A&&B&&C){out.push(a,b,c);continue}
    if(!A&&!B&&!C)continue;
    if(B!==C){
      if(A===C){const v=a;a=b;b=c;c=v}else{const v=a;a=c;c=b;b=v}
    }
    const x=edge(a,b),y=edge(a,c);
    if((points[a][axis]-limit)*sign>=0)out.push(a,x,y);
    else out.push(x,b,y,b,c,y);
  }
  return out;
}
export function lining(tool,inside,step,depthBias=0,bounds=null,restOnly=false,biteBounds=null){
  const base=sphere(tool.params?.[7]?.detail),p=V(),r=tool.r;
  // No sample escapes the cut. Reuse one set per resolution, leaving the
  // pool empty during projection in case an inside test nests another cut.
  const points=base.spare||base.normals.map(v=>({x:0,y:0,z:0,d:0,f:v[2],id:-1}));
  base.spare=null;
  let indices=base.indices,grainScale=r;
  // A whole-street shadow texel is almost as large as a single bite.
  // Test the small overhangs against the same sun in material space.
  const sun=tool.light||sunlight;
  function lipShade(x,y,z){
    let occlusion=0;
    for(let k=.12;k<2.25;k*=1.65){
      const t=k*r,a=x+t*sun.x,b=y+t*sun.y,c=z+t*sun.z;
      const depth=inside(a,b,c);
      // Depth bounds the overlap. A shallower sample cannot darken an
      // already shaded point, so it need not evaluate the torn outline.
      if(depth<=0||depth/r<=.004)continue;
      if(occlusion&&depth/r<.031+k*.058&&fade(.004,.031+k*.058,depth/r)<=occlusion)continue;
      const overlap=Math.min(depth,tool.distance(a,b,c));
      if(overlap<=0)continue;
      occlusion=Math.max(occlusion,fade(.004,.031+k*.058,overlap/r));
      if(occlusion>=.99)break;
    }
    return occlusion;
  }
  for(let i=0;i<base.normals.length;i++){
    const v=base.normals[i],q=points[i];
    tool.shell(v[0],v[1],v[2],p);
    q.x=p.x;q.y=p.y;q.z=p.z;q.id=-1;
    q.d=inside(p.x,p.y,p.z);
  }
  if(bounds)for(const axis of ['x','y','z']){
    const a=bounds.min[axis],b=bounds.max[axis];
    if(b-a<=0)return {};
    grainScale=Math.min(grainScale,(b-a)*1.8);
    if(b-a>=.12*r)continue;
    indices=clipSlab(points,indices,inside,axis,a,1);
    indices=clipSlab(points,indices,inside,axis,b,-1);
    if(!indices.length)return {};
  }
  const s=new Surface();
  function pt(q){
    if(q.id>=0)return q.id;
    const {x,y,z,f,d}=q;
    const cav=clamp(d/r,0,1);
    const weight=fade(.007,.162,cav);
    const tone=(1.01-.55*fade(.026,.843,cav))*(.92+.08*fade(-1,0,f))*
      (weight?1-.651*lipShade(x,y,z)*weight:1);
    return q.id=s.vert(x,y,z,1/step,depthBias,tone);
  }
  const cache=new Map();
  function edge(i,j){
    const key=i>j?j*points.length+i:i*points.length+j;
    if(cache.has(key))return cache.get(key);
    let a=points[i],b=points[j];
    if(a.d<b.d){const v=a;a=b;b=v}
    let x,y,z,f,d;
    for(let k=0;k<4;k++){
      const t=clamp(a.d/(a.d-b.d),.1,.9);
      x=mix(a.x,b.x,t);y=mix(a.y,b.y,t);z=mix(a.z,b.z,t);f=mix(a.f,b.f,t);
      d=inside(x,y,z);
      if(Math.abs(d)<.00015*r)break;
      if(d>0)a={x,y,z,d,f};else b={x,y,z,d,f};
    }
    const id=pt({x,y,z,f,d:0});cache.set(key,id);return id;
  }
  for(let i=0;i<indices.length;i+=3){
    let a=indices[i],b=indices[i+1],c=indices[i+2];
    const A=points[a].d>0,B=points[b].d>0,C=points[c].d>0;
    if(A&&B&&C){s.tri(pt(points[a]),pt(points[b]),pt(points[c]));continue}
    if(!A&&!B&&!C)continue;
    if(B!==C){
      if(A===C){const v=a;a=b;b=c;c=v}else{const v=a;a=c;c=b;b=v}
    }
    const x=edge(a,b),y=edge(a,c);
    if(points[a].d>0)s.tri(pt(points[a]),x,y);
    else s.quad(x,pt(points[b]),pt(points[c]),y);
  }
  points.length=base.normals.length;
  base.spare=points;
  if(s.idx.length===0)return {};
  const peel=s.geometry(),cavity=restOnly?peel:peel.clone();
  if(biteBounds){
    biteBounds.union(new T.Box3().setFromBufferAttribute(peel.attributes.position));
    scatter(peel,tool,8561,grainScale,null,biteBounds);
  }
  const index=cavity.index.array;
  for(let i=0;i<index.length;i+=3){
    const b=index[i+1];index[i+1]=index[i+2];index[i+2]=b;
  }
  const normalsIn=cavity.attributes.normal.array;
  for(let j=0;j<normalsIn.length;j++)normalsIn[j]*=-1;
  if(restOnly){scatter(cavity,tool,1980,grainScale,inside);return {cavity}}
  const shades=peel.attributes.color.array;
  for(let j=0;j<shades.length;j++)shades[j]=.99;
  scatter(cavity,tool,1980,grainScale,inside);scatter(peel,tool,8561,grainScale);
  return {peel,cavity};
}
function ends(p){
  p.bounds=new T.Box3();
  for(const m of p.root.children){
    const g=m.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    if(!g.boundingSphere)g.computeBoundingSphere();
    p.bounds.union(g.boundingBox);
  }
  p.empty=p.bounds.isEmpty();
  p.center=p.bounds.getCenter(V());p.size=p.bounds.getSize(V());
  return p;
}
export function layerMesh(material){
  return {material,name:'Freshly exposed sponge',renderOrder:0,castShadow:true,receiveShadow:true};
}
// Put the roll's axis in the original object space. The two transverse
// coordinates interpolate continuously even across the angular seam.
// Keep the same axis as the tire or trunk loses its original outer rim.
function rollCoordinates(geometry,part){
  const {position,uv}=geometry.attributes;
  const {min,edge,ny,nz}=part.form;
  if(part.tag.cord){
    const {axis,radius}=part.tag.cord,p=V(),q=V(),offset=V(),side=V();
    const path=axis.map(v=>V(...v));
    const lines=path.slice(1).map((v,i)=>new T.Line3(path[i],v));
    const spacing=radius*.68;
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);let d=Infinity;
      for(const line of lines){
        line.closestPointToPoint(p,true,q);
        const l=p.distanceToSquared(q);
        if(l>=d)continue;
        d=l;offset.subVectors(p,q);
        line.delta(side);side.set(side.z,0,-side.x).normalize();
      }
      uv.setXY(i,offset.y/spacing,offset.dot(side)/spacing);
    }
    return;
  }
  const wheel=part.wheel;
  const a=wheel?min.y+edge.y*ny*.5:0;
  const b=wheel?min.z+edge.z*nz*.5:0;
  const spacing=.026/(part.tag.units||1);
  for(let i=0;i<position.count;i++){
    const u=wheel?position.getY(i):position.getX(i);
    uv.setXY(i,(u-a)/spacing,(position.getZ(i)-b)/spacing);
  }
}
export function hollow(part,point,normal,up,seed,filling,stroke={},savedVolume,replay=false){
  const {key:baseKey,r}=flavor(part,point,stroke.biteScale);
  const key=stroke.flavor||baseKey;
  const tag=part.tag;
  // A side-on bite can scoop across the rim before passing through it.
  const reach=part.wheel&&tag.kind==='car'?1-.097*Math.abs(normal.x):1;
  const tool=spoon(point,normal,up,r,seed,false,reach,
    {...stroke,unit:(stroke.body||1)/(tag.units||1)},key,null,part.cuts);
  // A glancing second bite can bridge two exposed faces of the same
  // sponge. Use a single layer pitch in the object's material space,
  // independent of utensil, pressure and the new cut's random radius.
  // The first cut fixes it for descendants, including loose pieces.
  // Respect the original layer spacing of a save made before edge tracing.
  const units=tag.units||1;
  const first=(part.cuts[0]||tool).params;
  const step=!stroke.edge ? r*.70 :
    first[7]?.edge ? .0254*(first[7].body||1)/units : first[3]*.70;
  const {groups}=connected(part,tool);
  if(part.partial){
    // Validate the transport shortcut against this exact seeded stroke.
    // A new structural split needs every triangle for section(), even
    // where the fork cannot reach. No geometry has been changed yet.
    const area=supportWindow(tool).union(tool.box);
    if(groups.length>1||tag.kind==='planet'||part.root.children.some(({geometry:g})=>
        !g.index&&area.intersectsBox(g.boundingBox)))return {needsShell:true};
  }
  const bit={key,tag,root:new T.Group(),step,tool,wheel:part.wheel,side:part.side,slot:part.slot};
  const prior=part.cuts.filter(c=>c.box.intersectsBox(tool.box));
  if(tag.kind==='planet'&&prior.length>8){
    // Deep cuts meet dozens of earlier cavities. Try the nearest large
    // openings first so empty space usually takes just one signed test.
    prior.sort((a,b)=>(a.o.distanceTo(tool.o)-a.r)-(b.o.distanceTo(tool.o)-b.r));
  }
  const gaps=nearbyGaps(part.gaps,tool.box);
  const f=part.form;
  const leaf=leafSection(f.depth,tool);
  const crown=tag.arbor&&crownSection(part,tool);
  const coated=['mailbox','house','car','hydrant','pole'].includes(tag.kind);
  const broad=r*units>.22;
  const thin=Math.min(part.size.x,part.size.y,part.size.z);
  // The fork can outgrow what it touches. A larger radius does not make
  // a flat sign thicker or turn a narrow trace of paint into a wide lip.
  const curlLimit=broad?Math.min(.34/units,thin*1.55):Infinity;
  const seam=coated||tag.timber?r*.0025:Math.min(f.q*.76,r*.023);
  const pad=broad?Math.min(seam,f.q*.82,thin*.085):seam;
  const {min,max}=part.bounds;
  const inside=(x,y,z,extra=pad)=>{
    if(broad){
      const margin=Math.min(x-min.x,max.x-x,y-min.y,max.y-y,z-min.z,max.z-z);
      if(margin < -extra)return margin+extra;
    }
    let d=f.depth(x,y,z,broad&&!extra?null:normal)+extra;
    if(leaf)d=Math.max(d,leaf(x,y,z)+Math.min(extra,r*.003));
    if(d<0)return d;
    for(const gap of gaps)if(inGap(gap,x,y,z))return -f.step;
    if(part.zones?.some(([map,index])=>map[f.nearest(x,y,z)]!==index)){
      if(!crown)return -f.step;
      d=Math.min(d,crown(x,y,z)+extra);
      if(d<0)return d;
    }
    for(const t of prior){
      // Beyond max the signed test is distance from centre minus 1.12r.
      // The larger bounding sphere is a safe lower bound on that depth.
      if(prior.length>5){
        const dx=x-t.o.x,dy=y-t.o.y,dz=z-t.o.z,reach=t.max+d;
        if(dx*dx+dy*dy+dz*dz>reach*reach)continue;
      }
      d=Math.min(d,t.distance(x,y,z)+(extra?(broad?Math.min(t.r,r):r)*.005:0));
      if(d<0)break;
    }
    return d;
  };
  const remaining=groups.map(({ids,fixed},j)=>{
    const p={...part,ids,root:new T.Group(),rig:null,fixed,cuts:[...part.cuts,tool]};
    if(groups.classify){
      p.zones=[...(part.zones||[]),[groups.owner,j+1]];
    }
    p.root.name=tag.name+' remainder';
    return p;
  });
  const assign=(g,src)=>{
    if(!g||!remaining.length)return;
    if(remaining.length===1)mesh(g,src,remaining[0]);
    else section(g,groups).forEach((a,j)=>mesh(a,src,remaining[j]));
  };
  // Only committed saves provide a volume. Live and co-op cuts still
  // measure the full piece, as does the globe's final mass reconciliation.
  const biteBounds=tag.kind!=='planet'&&Number.isFinite(savedVolume)&&savedVolume>=0?new T.Box3():null;
  let hasRest=false,solid=false;
  for(const m of part.root.children){
    const exposed=!!m.material.filling;
    const delta=replay&&remaining.length===1&&m.geometry.source>=0&&m.geometry.source===m.material.source;
    // A much larger utensil can lift an entire earlier cavity. A proven
    // interior box needs neither midpoint tests nor new seams. Keep the
    // same winding, vertex order and private buffers as the full split.
    const g=m.geometry;
    let rest,take,removed;
    if(exposed&&tool.r>.22&&!biteBounds&&g.index?.count&&g.boundingBox&&tool.coversBox(g.boundingBox,0)){
      take=subset(g,g.index.array);
    }else ({rest,take,removed}=split(g,tool,false,!exposed,curlLimit,biteBounds,delta,tag.kind==='house'&&!exposed));
    if(rest)hasRest=true;
    if((take||removed)&&!leafMask(m.material))solid=true;
    // Shade from the previous cavity stays in the cavity when the food
    // moves out into the sunlight.
    if(take&&exposed)take.attributes.color.array.fill(.974);
    assign(rest,m);if(take)mesh(take,m,bit);
  }
  // Only create a new interior where the spoon actually divided a shell.
  // A miss near an open lattice or a whole object has no cut face.
  if(biteBounds?biteBounds.isEmpty():!bit.root.children.length)return {bit:null,parts:[part],loose:[],tool};
  const {peel,cavity}=hasRest?lining(tool,inside,step,0,broad?part.bounds:null,!!biteBounds,biteBounds):{};
  const source=layerMesh(filling);
  if(cavity){
    if(key==='roll'){
      if(peel)rollCoordinates(peel,part);
      rollCoordinates(cavity,part);
    }
    mesh(peel,source,bit);assign(cavity,source);
  }
  if(biteBounds){
    bit.bounds=biteBounds;bit.center=biteBounds.getCenter(V());bit.size=biteBounds.getSize(V());bit.empty=false;
  }else ends(bit);
  // Exclude the tiny seam allowance that hides cracks in the rendering.
  // Transparent leaf cards must still pass the paint test for this stroke.
  let volume=biteBounds&&solid?savedVolume:measure(tool,(x,y,z)=>inside(x,y,z,0),tag.volumeScale,broad?part.bounds:null);
  if(!solid&&!volume)return {bit:null,parts:[part],loose:[],tool};
  const loose=[];
  for(const p of remaining){
    ends(p);
    if(p.empty)continue;
    // A single broad swipe under a roof fitting can leave only its lip,
    // narrower than a structural cell. Run the same fine triangle check
    // as a second cut while the lip is still inside the support window.
    const roofTrim=tag.kind==='house'&&p.fixed&&tool.r>=.35&&tool.box.max.y>=part.bounds.max.y-.6;
    if(tag.kind!=='planet'&&(prior.length||tag.kind==='fence'||roofTrim)){
      const released=loosen(p,tool);
      if(released.length){
        p.gaps=[...part.gaps||[],...released.map(missing)];
        loose.push(...released);
      }
      ends(p);
    }
  }
  const parts=remaining.filter(p=>!p.empty);
  if(tag.kind==='planet')volume=planetServing(part,parts,tool,volume,bit);
  Object.assign(bit,serving(volume,stroke.biteScale));
  return {bit:bit.empty?null:bit,parts,loose:loose.slice(0,12),tool};
}
export function disposePayload(p){
  for(const o of p.root.children)releaseCut(o);
  p.root.clear();
}
