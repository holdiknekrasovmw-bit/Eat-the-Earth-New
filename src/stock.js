// Orthographic depth intervals preserve the painted shell of complex open
// meshes. The intersection of three silhouettes gives an interior for the
// cut surface without requiring a watertight copy of each street prop.
import * as T from 'three/webgpu';
import {V,clamp,mix} from './lib.js';
import {leafMask,rememberSprigs} from './leaf-cut.js';
import {traceEdges} from './wire-support.js';
import {branchGroups} from './branches.js';
import {towerGroups} from './tower-support.js';

function profiles(objects,lo,size,q){
  // Keep the uncut positions independent of edits and worker transfers.
  let count=0;
  for(const o of objects)count+=o.geometry.index.array.length;
  const Precision=objects.some(o=>o.geometry.attributes.position.array instanceof Float64Array)?Float64Array:Float32Array;
  const points=new Precision(count*3);
  let next=0;
  for(const o of objects){
    const g=o.geometry,index=g.index.array,a=g.attributes.position.array;
    for(let i=0;i<index.length;i++){
      const j=index[i]*3;
      points[next++]=a[j];points[next++]=a[j+1];points[next++]=a[j+2];
    }
  }
  return [0,1,2].map(axis=>profile(points,axis,lo,size,q));
}
function profile(a,axis,lo,size,q) {
  const u=(axis+1)%3,v=(axis+2)%3;
  const ox=lo.getComponent(u),oy=lo.getComponent(v);
  const w=Math.ceil(size.getComponent(u)/q)+3,h=Math.ceil(size.getComponent(v)/q)+3;
  const rows=new Array(h),fixed=new Array(h);
  // Store only the triangle offset and inclusive row range per band of
  // eight scanlines. The longest axis has at most 699 samples. A cut
  // or support cell pays for just the rows it touches, at full resolution.
  const bins=Array.from({length:(h+7)>>3},()=>[]);
  for(let i=0;i<a.length;i+=9){
    const ay=(a[i+v]-oy)/q+1,by=(a[i+3+v]-oy)/q+1,cy=(a[i+6+v]-oy)/q+1;
    const ymin=Math.ceil(Math.min(ay,by,cy)-.0001),ymax=Math.floor(Math.max(ay,by,cy)+.0001);
    if(ymin>ymax)continue;
    const ax=(a[i+u]-ox)/q+1,bx=(a[i+3+u]-ox)/q+1,cx=(a[i+6+u]-ox)/q+1;
    const det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
    if(Math.abs(det)<1e-8)continue;
    const code=ymin<<16|ymax;
    for(let k=ymin>>3;k<=ymax>>3;k++)bins[k].push(code,i);
  }
  const bands=bins.map(bin=>Int32Array.from(bin));
  const ready=new Uint8Array(h);
  function draw(y){
    if(rows[y])return rows[y];
    // Keep the lower and upper intervals together in one allocation.
    const data=rows[y]=new Float32Array(2*w);
    data.fill(1000,0,w);data.fill(-1000,w);
    const bin=bands[y>>3];
    for(let n=0;n<bin.length;n+=2){
      const code=bin[n];
      if(y<(code>>16)||y>(code&65535))continue;
      const j=bin[n+1],k=j+3,l=j+6;
      const ax=(a[j+u]-ox)/q+1,ay=(a[j+v]-oy)/q+1;
      const bx=(a[k+u]-ox)/q+1,by=(a[k+v]-oy)/q+1;
      const cx=(a[l+u]-ox)/q+1,cy=(a[l+v]-oy)/q+1;
      const x1=bx-ax,y1=by-ay,x2=cx-ax,y2=cy-ay;
      const det=x1*y2-x2*y1;
      const xmin=Math.ceil(Math.min(ax,bx,cx)-.0001),xmax=Math.floor(Math.max(ax,bx,cx)+.0001);
      const z=a[j+axis],z1=a[k+axis]-z,z2=a[l+axis]-z;
      const sx=y2/det,sy=-x2/det,tx=-y1/det,ty=x1/det;
      let s=(xmin-ax)*sx+(y-ay)*sy,t=(xmin-ax)*tx+(y-ay)*ty;
      for(let p=xmin;p<=xmax;p++,s+=sx,t+=tx){
        if(s<-.00004||t<-.00004||s+t>1.00004)continue;
        const d=z+z1*s+z2*t;
        if(d<data[p])data[p]=d;
        if(d>data[p+w])data[p+w]=d;
      }
    }
    return data;
  }
  function row(y){
    if(ready[y])return rows[y];
    const data=draw(y);
    // Match the top-to-bottom gap repair pass even if a later row
    // was queried first. Only the preceding row can contribute repairs.
    if(y>0&&y<h-1){
      const next=draw(y+1);
      let prev;
      for(let k=1;k<w-1;k++){
        if(data[k]<900)continue;
        if(data[k-1]<900&&data[k+1]<900){
          data[k]=(data[k-1]+data[k+1])*.5;
          data[k+w]=(data[k+w-1]+data[k+w+1])*.5;
        }else if(next[k]<900&&!fixed[y+1]?.[k]){
          prev??=row(y-1);
          if(prev[k]>=900)continue;
          data[k]=(prev[k]+next[k])*.5;
          data[k+w]=(prev[k+w]+next[k+w])*.5;
        }else continue;
        (fixed[y]??=new Uint8Array(w))[k]=1;
      }
    }
    ready[y]=1;
    return data;
  }
  return (x,y,z,table,index)=>{
    const a=(x-ox)/q+1,b=(y-oy)/q+1,ix=Math.floor(a),iy=Math.floor(b);
    if(ix<0||iy<0||ix>=w-1||iy>=h-1){
      if(table){table[index]=Infinity;table[index+1]=-Infinity}
      return -2*q;
    }
    const r0=ready[iy]?rows[iy]:row(iy),r1=ready[iy+1]?rows[iy+1]:row(iy+1);
    const f=a-ix,t=b-iy;
    if(Math.max(r0[ix],r0[ix+1],r1[ix],r1[ix+1])>900){
      const r=t>.5?r1:r0,j=ix+(f>.5?1:0);
      if(table){table[index]=r[j];table[index+1]=r[j+w];return}
      return Math.max(-2*q,Math.min(z-r[j],r[j+w]-z));
    }
    const j=ix+w;
    const bottom=mix(mix(r0[ix],r0[ix+1],f),mix(r1[ix],r1[ix+1],f),t);
    const top=mix(mix(r0[j],r0[j+1],f),mix(r1[j],r1[j+1],f),t);
    if(table){table[index]=bottom;table[index+1]=top;return}
    return Math.min(z-bottom,top-z);
  };
}

// Overlapping crowns fall with different limbs. A point well inside one
// can be nearer to the other limb's support cell. Keep the uncut core
// triangles on the cutting thread, just as we do for the sprig masks.
const crownCores=new WeakMap();
export function crownSection(part,tool){
  const {depth,q}=part.form,core=crownCores.get(depth);
  if(!core||!part.zones?.length)return null;
  const remaining=part.root.children.find(m=>m.name===core.name)?.geometry;
  if(!remaining?.attributes.twig||remaining.boundingBox&&!remaining.boundingBox.intersectsBox(tool.box))return null;
  const kept=new Set(remaining.attributes.twig.array),sections=[];
  const {index,attributes}=core.geometry,ix=index.array,twig=attributes.twig.array;
  const point=V();
  // Each painted crown carries its own constant attachment station.
  // Profile them separately so an open space between two stays empty.
  for(let i=0;i<ix.length;){
    const start=i,anchor=twig[ix[i]];
    do{i+=3}while(i<ix.length&&twig[ix[i]]===anchor);
    if(!kept.has(anchor))continue;
    const box=new T.Box3();
    for(let j=start;j<i;j++)box.expandByPoint(point.fromBufferAttribute(attributes.position,ix[j]));
    if(!box.intersectsBox(tool.box))continue;
    const patch={attributes,index:{array:ix.subarray(start,i)}};
    sections.push({box,patch});
  }
  if(!sections.length)return null;
  return (x,y,z)=>{
    let d=-2*q;
    point.set(x,y,z);
    for(const s of sections){
      if(!s.box.containsPoint(point))continue;
      // Most strokes never disagree with the support grid. Only build
      // local ranges when a sample would otherwise lose its filling.
      if(!s.ranges){
        const size=s.box.getSize(V());
        s.ranges=profiles([{geometry:s.patch}],s.box.min,size,q);
      }
      const [a,b,c]=s.ranges;
      d=Math.max(d,Math.min(a(y,z,x),b(z,x,y),c(x,y,z)));
    }
    return d;
  };
}

// A centimetre-wide wire can disappear between samples taken across
// a twenty-metre span. Use the centreline of the original sweep instead.
function cable({axis,radius}){
  const path=axis.map(v=>V(...v));
  const segments=path.slice(1).map((v,i)=>new T.Line3(path[i],v));
  const p=V(),q=V();
  return (x,y,z)=>{
    p.set(x,y,z);
    let dist=Infinity;
    for(const line of segments){
      line.closestPointToPoint(p,true,q);
      dist=Math.min(dist,p.distanceToSquared(q));
    }
    return .927*radius-Math.sqrt(dist);
  };
}
// A diagonal cable is thinner than one cell of a three-dimensional
// inventory. Index the chain along the original sweep instead. Otherwise
// a single cut on a sloping span can release a dozen unrelated pieces.
function wireStock(part){
  const {axis,radius}=part.tag.cord,a=axis[0],b=axis.at(-1),n=axis.length-1;
  const dx=b[0]-a[0],dz=b[2]-a[2],len2=dx*dx+dz*dz;
  const nx=Math.max(1,Math.ceil(Math.sqrt(len2)/.008)),step=Math.sqrt(len2)/nx;
  const xyz=new Float32Array(3*nx),ids=new Int32Array(nx);
  for(let i=0;i<nx;i++){
    const u=(i+.5)*n/nx,j=Math.floor(u);
    for(let k=0;k<3;k++)xyz[3*i+k]=mix(axis[j][k],axis[j+1][k],u-j);
    ids[i]=i;
  }
  // Sweeps are sampled by arc length. On a steep service drop the same
  // fraction of horizontal distance can be several cells away.
  const along=(x,z)=>(x-a[0])*dx+(z-a[2])*dz;
  const marks=axis.map(([x,,z])=>along(x,z));
  const nearest=(x,y,z)=>{
    const d=along(x,z);
    let j=0;
    while(j<n-1&&d>marks[j+1])j++;
    return clamp(Math.floor(nx*(j+(d-marks[j])/(marks[j+1]-marks[j]))/n),0,nx-1);
  };
  return {depth:cable(part.tag.cord),q:radius*.1,step,xyz,ids,nx,ny:1,nz:1,count:nx,
    edge:V(step,2*radius,2*radius),min:part.bounds.min,nearest,base:part.bounds.max.y};
}
// Intersect each plank with its extruded outline. Use the true ends of
// the rails and posts so a through-cut does not leave a sheet of sponge
// in the narrow sliver of daylight between boards.
const fastener=Array.from({length:5},(_,i)=>{
  const a=(i+.5)*Math.PI*2/5;
  return [Math.sin(a),-Math.cos(a)];
});
function timberProfile({bay,bays,st,height,pw,count,low,panels=[],solid,ranch,rails,post}){
  const boards=panels.map(({x,poly})=>{
    const edges=poly.map(([px,py],i)=>{
      const [qx,qy]=poly[(i+1)%poly.length],dx=qx-px,dy=qy-py;
      const inv=1/Math.hypot(dx,dy);
      return [-dy*inv,dx*inv,(dy*(px+x)-dx*py)*inv];
    });
    return edges;
  });
  const len=bays*bay,z0=solid?.02:.03;
  const cap=height*1.018+.045,skirt=st*.835,tip=.017;
  const head=.0064*Math.cos(Math.PI/5);
  return (x,y,z,cut)=>{
    const i=clamp(Math.round(x/bay),0,bays);
    const span=Math.max(Math.abs(x-i*bay),Math.abs(z));
    const ends=Math.min(x,len-x),back=Math.abs(z+.014);
    let d=-Infinity;
    for(const p of post)d=Math.max(d,Math.min(p[1]-span,p[2]-Math.abs(y-p[0])));
    for(const r of rails)d=Math.max(d,Math.min(ends,r[2]-back,r[1]-Math.abs(y-r[0])));
    // The square finial tapers above the post. Sampling the silhouette
    // of the whole fence here also filled the spaces between picket tips.
    if(!low&&y>cap-.06){
      const width=mix(skirt,tip,clamp((y-cap+.03)/.06,0,1))*Math.SQRT1_2;
      d=Math.max(d,Math.min(width-span,.03-Math.abs(y-cap)));
    }
    if(ranch)return d;
    const k=clamp(Math.floor(x/bay),0,bays-1);
    const j=clamp(Math.floor((x-k*bay-st*.5-.006)/pw),0,count-1);
    const panel=k*count+j;
    if(!low&&!solid&&z>.05){
      const dx=x-panels[panel].x,dy=y-height*(y>height*.44?.69:.195);
      if(Math.abs(dx)<.007&&Math.abs(dy)<.007){
        let bolt=.002-Math.abs(z-.053);
        for(const [u,v] of fastener)bolt=Math.min(bolt,head-dx*u-dy*v);
        d=Math.max(d,bolt);
      }
    }
    let face=Math.min(z-z0+.014,z0+.022-z);
    // For structural tests, stop when clipping this plank cannot change membership.
    if(cut!==undefined&&(d>cut||face<=cut))return d;
    for(const edge of boards[panel])face=Math.min(face,edge[0]*x+edge[1]*y+edge[2]);
    return Math.max(d,face);
  };
}
export function stock(p) {
  const tag=p.tag,{min,max}=p.bounds,size=p.size;
  if(tag.cord)return wireStock(p);
  // Orbit keeps all remaining pieces in place. Use the actual sphere
  // for the interior instead of a sampled silhouette or a box collider.
  if(tag.kind==='planet'){
    const R=tag.radius;
    return {depth:(x,y,z)=>R-Math.hypot(x,y,z),q:R*.0004,step:R*.04,
      xyz:new Float32Array(3),ids:Int32Array.of(0),nx:1,ny:1,nz:1,count:1,
      edge:V(2*R,2*R,2*R),min,base:0,nearest:()=>0};
  }
  const extent=Math.max(size.x,size.y,size.z);
  const first={landmark:.04,car:p.wheel?.026:.066,mailbox:.0125,hydrant:.024,sign:.013,bike:.028,
    detail:.013,bed:.037,sweet:.004,pole:.043,fence:.022,bush:.084,flowers:.048,tower:.371,tree:.117,house:.258}[tag.kind]||.09;
  // A thin post with two wide signs has a particularly empty bounding
  // box. It still needs several independent samples across the shaft.
  const budget=tag.kind==='sign'?1580000:tag.kind==='mailbox'?280000:tag.kind==='fence'?344000:102000;
  const step=Math.max(first,Math.cbrt(size.x*size.y*size.z/budget));
  const q=Math.max(extent/696,first/16);
  const timber=tag.timber&&timberProfile(tag.timber);
  // Leaves are not opaque from the top of a sprig to the bottom.
  const opaque=p.root.children.filter(o=>!leafMask(o.material));
  const [xRange,yRange,zRange]=timber?[]:profiles(opaque,min,size,q);
  const thin=tag.kind==='fence'||tag.kind==='bike'||tag.kind==='flowers';
  const panel=tag.kind==='car'&&!p.wheel;
  function depth(x,y,z,n=null){
    if(timber)return timber(x,y,z);
    const f=xRange(y,z,x),g=yRange(z,x,y),h=zRange(x,y,z);
    const d=Math.min(f,g,h);
    if(!n||thin||tag.kind==='tree'||tag.kind==='sign'||tag.kind==='bush')return d;
    // Layered panels have an outer face, then a few millimetres of air,
    // trim and another shell. A fork through the plate should see cake
    // all the way to that second shell. Use the silhouette in the entry
    // direction only where there is solid backing less than 12 mm away.
    const a=Math.abs(n.x),b=Math.abs(n.y),c=Math.abs(n.z);
    const face=a>b&&a>c?f:b>c?g:h;
    if(face<=d||face<0||d>.017||Math.max(a,b,c)<.74)return d;
    // A closed car body has a gap much larger than the thin mouldings.
    // Use the entry projection through the whole thickness of its panel.
    if(panel)return face;
    const s=.012/(tag.units||1);
    const test=t=>{
      const i=x-t*n.x,j=y-t*n.y,k=z-t*n.z;
      return Math.min(xRange(j,k,i),yRange(k,i,j),zRange(i,j,k));
    };
    if(test(s*.49)>.0001||test(s)>.0001)return face;
    return d;
  }
  if(opaque.length!==p.root.children.length)rememberSprigs(depth,p.root.children);
  if(tag.arbor){
    const name=tag.type==='pine'?'Sculpted foliage':'Painted boughs';
    const core=opaque.find(m=>m.name===name);
    if(core?.geometry.attributes.twig)crownCores.set(depth,{name,geometry:core.geometry});
  }
  const nx=Math.max(1,Math.ceil(size.x/step)),ny=Math.max(1,Math.ceil(size.y/step)),nz=Math.max(1,Math.ceil(size.z/step));
  const count=nx*ny*nz;
  const edge=V(size.x/nx,size.y/ny,size.z/nz);
  const start=min.clone().addScaledVector(edge,.5);
  const xyz=new Float32Array(3*count);
  const ids=[];
  const idx=(x,y,z)=>x+nx*(y+ny*z);
  const nearest=(x,y,z)=>idx(clamp(Math.floor((x-min.x)/edge.x),0,nx-1),
                         clamp(Math.floor((y-min.y)/edge.y),0,ny-1),
                         clamp(Math.floor((z-min.z)/edge.z),0,nz-1));
  const add=(x,y,z)=>{const i=idx(x,y,z);ids.push(i)};
  // A 5 mm daylight seam between two cedar planks is narrower than
  // a structural sample. Only the horizontal rails can carry the load
  // across one. Label the columns, including both end posts.
  const member=timber&&!tag.timber.ranch?new Uint16Array(count):null;
  const flags=member?null:new Uint8Array(count);
  if(flags)for(const o of p.root.children){
    if(tag.type==='truss'){traceEdges(o.geometry,flags,nearest,nx,ny);continue}
    const a=o.geometry.attributes.position.array;
    for(let j=0;j<a.length;j+=3)flags[nearest(a[j],a[j+1],a[j+2])]=1;
  }
  // Every point along a support column shares two depth limits. Compute
  // each pair just once in double precision for large grids. The support
  // threshold always exceeds the -2*q lower clamp used for depth queries.
  const projected=!timber&&count>5000;
  const limits=(f,nu,nv,u,v)=>{
    const table=new Float64Array(nu*nv*2);
    let index=0;
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
      f(start[u]+i*edge[u],start[v]+j*edge[v],0,table,index);
      index+=2;
    }
    return table;
  };
  const xLimits=projected&&limits(xRange,ny,nz,'y','z');
  const yLimits=projected&&limits(yRange,nz,nx,'z','x');
  const zLimits=projected&&limits(zRange,nx,ny,'x','y');
  const cut=-q*(thin?.95:.4);
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const i=idx(x,y,z),a=start.x+x*edge.x,b=start.y+y*edge.y,c=start.z+z*edge.z;
    xyz[3*i]=a;xyz[3*i+1]=b;xyz[3*i+2]=c;
    if(member){
      const {bay,st,height,count:boards,pw,rails}=tag.timber;
      const joint=Math.abs(c+.014)<.029&&Math.min(Math.abs(b-rails[0][0]),
        Math.abs(b-rails[1][0]))<rails[0][1]+.00175;
      const offset=a-Math.floor(a/bay)*bay;
      // Caps and collars overhang their post. Assign the whole trim
      // to the post so the overhang cannot fall off an untouched gate.
      const halfPost=!tag.timber.low&&b>height*.871?st*.605+.002:st*.5+.003;
      if(!joint)member[i]=Math.min(offset,bay-offset)<halfPost ? 65535 :
        1+Math.floor(a/bay)*boards+clamp(Math.floor((offset-st*.5-.006)/pw),0,boards-1);
      // Catch the narrow back of each board as it meets its rail.
      if(timber(a,b,c,-.0016)>-.0016)add(x,y,z);
    }else if(projected){
      const l=2*(y+ny*z),m=2*(z+nz*x),n=2*(x+nx*y);
      if(flags[i]||a-xLimits[l]>cut&&xLimits[l+1]-a>cut&&
        b-yLimits[m]>cut&&yLimits[m+1]-b>cut&&c-zLimits[n]>cut&&zLimits[n+1]-c>cut)add(x,y,z);
    }else if(flags[i]||depth(a,b,c)>cut)add(x,y,z);
  }

  // Link originally disconnected decorations to their supports. Subsequent
  // cuts remove load paths by clearing cells along the fork's actual path.
  const base=Math.min(...[min.y+step*1.12,Math.max(0,min.y)+step*1.65]);
  return {depth,q,step,xyz,ids:Int32Array.from(ids),nx,ny,nz,count,edge,min,nearest,base,member};
}

// The output of a flood fill is already one connected component in visit
// order. Reuse it if a shallow cut misses every support cell. The initial
// stock may be disconnected and trees also depend on branch severances.
const connectedIds=new WeakMap();
// Only this support grid is discrete. Neither the visible shell nor the
// ragged cut faces are rendered from voxels.
export function connected(part,tool){
  if(part.tag.kind==='planet')return {groups:[{ids:part.ids,fixed:true}],removed:0};
  const {nx,ny,nz,xyz,count,step,base,member}=part.form;
  const live=new Uint8Array(count),ids=part.ids,thresholdDistance=Math.min(step*.061,tool.r*.07);
  const tower=part.tag.kind==='tower'&&part.fixed&&part.bounds.max.y>15.52;
  // Remember which contacts this cut removed. A detached chimney cap can
  // be tiny compared with a house. Pre-existing gaps in distant decorative
  // trim must not release it on the first unrelated cut.
  const broken=part.fixed&&!part.tag.arbor&&!tower&&step>.1?new Uint8Array(count):null;
  let removed=0;
  for(let j=0;j<ids.length;j++){
    const i=ids[j];
    if(tool.distance(xyz[3*i],xyz[3*i+1],xyz[3*i+2])<thresholdDistance){
      removed++;if(broken)broken[i]=1;
    }
    else live[i]=1;
  }
  if(tower){
    const split=towerGroups(part,tool,live);
    if(split)return {groups:split,removed};
  }
  if(!removed&&!part.tag.arbor&&connectedIds.get(ids)===part.form)
    return {groups:[{ids,fixed:part.fixed}],removed};
  const branches=part.tag.arbor&&branchGroups(part,tool,live);
  if(branches&&branches.length<2)return {groups:branches,removed};
  const seen=new Int32Array(count),groups=[],stride=nx*ny;
  let at=0,next=0;
  const visit=j=>{if(live[j]){live[j]=0;seen[next++]=j}};
  const joined=(a,b)=>!member||!member[a]||!member[b]||member[a]===member[b];
  if(!branches)for(const i of part.ids){
    if(!live[i])continue;
    const start=next;visit(i);
    let grounded=false;
    while(at<next){
      const k=seen[at++],x=k%nx,y=Math.floor(k/nx)%ny;
      if(xyz[3*k+1]<=base)grounded=true;
      if(x&&joined(k,k-1))visit(k-1);
      if(x+1<nx&&joined(k,k+1))visit(k+1);
      if(y)visit(k-nx);if(y+1<ny)visit(k+nx);
      if(k>=stride)visit(k-stride);if(k<count-stride)visit(k+stride);
    }
    groups.push({ids:seen.slice(start,next),fixed:part.fixed&&grounded});
  }
  // A brace can be snapped at one end but still connect to a different
  // foot. Keep the anchored frame in one slot so all six column histories
  // remain available when the last support is severed.
  if(tower){
    const feet=groups.filter(g=>g.fixed);
    if(feet.length>1){
      const ids=new Int32Array(feet.reduce((n,g)=>n+g.ids.length,0));
      let offset=0;
      for(const g of feet){ids.set(g.ids,offset);offset+=g.ids.length}
      for(let j=groups.length-1;j>=0;j--)if(groups[j].fixed)groups.splice(j,1);
      groups.push({ids,fixed:true});
    }
  }
  groups.sort((a,b)=>b.ids.length-a.ids.length);
  // Tiny surface flecks belong to the nearest remaining mass. They are
  // handled as falling crumbs, not hundreds of individual physics bodies.
  const threshold=part.tag.kind==='fence'?7:Math.max(7,(groups[0]?.ids.length||0)*.004);
  function separated(g){
    if(!broken||g.fixed||g.ids.length<3)return false;
    for(const k of g.ids){
      const x=k%nx,y=Math.floor(k/nx)%ny;
      if(x&&broken[k-1]||x+1<nx&&broken[k+1]||y&&broken[k-nx]||y+1<ny&&broken[k+nx]||
        broken[k-stride]||broken[k+stride])return true;
    }
    return false;
  }
  const effective=branches||groups.filter((g,i)=>i===0||g.ids.length>threshold||separated(g)).slice(0,9);
  if(!branches)for(const g of effective)connectedIds.set(g.ids,part.form);
  // A few cells can end up detached around leaves and raised trim.
  // They have no strength and cannot hold a tree aloft by an invisible
  // connection to the original base.
  if(effective.length>1){
    const owner=new Uint8Array(count);
    at=0;next=0;
    for(let j=0;j<effective.length;j++)for(const i of effective[j].ids){owner[i]=j+1;seen[next++]=i}
    while(at<next){
      const k=seen[at++],x=k%nx,y=Math.floor(k/nx)%ny;
      const spread=j=>{if(!owner[j]){owner[j]=owner[k];seen[next++]=j}};
      if(x)spread(k-1);if(x+1<nx)spread(k+1);
      if(y)spread(k-nx);if(y+1<ny)spread(k+nx);
      if(k>=stride)spread(k-stride);if(k<count-stride)spread(k+stride);
    }
    effective.owner=owner;effective.classify=(x,y,z)=>owner[part.form.nearest(x,y,z)]-1;
  }
  return {groups:effective,removed};
}
