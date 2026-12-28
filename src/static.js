// Consolidate opaque props within each independently cullable section. Color is
// folded into the vertex stream, leaving texture and lighting choices intact.
import * as T from 'three/webgpu';
const layouts = new Map();
const byMaterial = new WeakMap();
const stateFields = ('type roughness metalness side shadowSide opacity transparent depthWrite depthTest colorWrite alphaTest alphaHash alphaToCoverage flatShading dithering fog forceSinglePass transparent blending polygonOffset polygonOffsetFactor polygonOffsetUnits toneMapped lightMapIntensity aoMapIntensity bumpScale envMapIntensity reflectivity emissiveIntensity clearcoat clearcoatRoughness ior transmission thickness iridescence sheen specularIntensity').split(' ');
const texFields = ('map normalMap bumpMap lightMap roughnessMap metalnessMap alphaMap emissiveMap aoMap specularMap envMap clearcoatMap clearcoatRoughnessMap clearcoatNormalMap').split(' ');
function layout(m){
  if(byMaterial.has(m))return byMaterial.get(m);
  const key=[...stateFields.map(k=>m[k]),...texFields.map(k=>m[k]?.id),m.emissive?.getHex(),m.normalScale?.x,m.normalScale?.y,m.specularColor?.getHex()].join('|');
  if(!layouts.has(key)){
    const a=m.clone(); a.color.set(0xffffff); a.vertexColors=true;
    layouts.set(key,a);
  }
  const result=layouts.get(key);byMaterial.set(m,result);return result;
}
// Growth can put the eye or the near plane inside a crown. A surviving
// wall must stop the view and the fork from either direction, including
// after its triangles move to a cut piece. Reuse the actual shell so a
// through-cut stays open. Folded sprigs already have both windings.
const interiors=new WeakMap();
function solidPaint(m){
  if(m.side!==T.FrontSide||m.transparent||m.alphaTest||!m.colorWrite||!m.depthWrite)return m;
  let paint=interiors.get(m);
  if(!paint){
    // Layouts can also be used by the ground. Keep those sheets and
    // the existing PCF shadow pass unchanged.
    paint=m.clone();
    paint.side=T.DoubleSide;
    paint.shadowSide??=T.BackSide;
    interiors.set(m,paint);
  }
  return paint;
}
// Record where each ingredient lands in the merged index buffers. Intact
// objects share the usual draws. Only a touched object is cut into pieces.
export function food(root,kind,extras={}){
  const tag=root.foodTag={kind,regions:[],blocks:[],...extras};
  return tag;
}
// An animated item keeps its joints until it is touched. Own each
// index buffer so biting one wing cannot hide the next butterfly.
export function individual(root,kind,extras={}){
  const tag=food(root,kind,extras);
  root.updateWorldMatrix(true,true);
  tag.frame=root.matrixWorld.clone();tag.name=root.name;
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    mesh.material=solidPaint(mesh.material);
    const g=mesh.geometry=mesh.geometry.clone();
    const n=g.attributes.position.count;
    if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i));
    if(!g.attributes.normal)g.computeVertexNormals();
    if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
    if(!g.attributes.color)g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(1),3));
    const r={tag,mesh,slot:0,start:0,end:g.index.count};
    tag.regions.push(r);mesh.regions=[r];
  });
  return tag;
}
// Most street meshes already hold packed Float32 streams. Keep the
// attribute accessors for normalized, interleaved or differently sized data.
function packed(a,size,count){
  return a&&!a.isInterleavedBufferAttribute&&!a.normalized&&a.itemSize===size&&
    a.array instanceof Float32Array&&a.array.length===count*size?a.array:null;
}
// Keep the common case in packed arrays. Float32 writes and normal
// normalization follow Vector3.applyMatrix4 and applyNormalMatrix exactly.
function transform(pos,norm,start,p,n,m,r){
  for(let b=0,a=start*3;b<p.length;b+=3,a+=3){
    const x=p[b],y=p[b+1],z=p[b+2];
    pos[a]=m[0]*x+m[4]*y+m[8]*z+m[12];
    pos[a+1]=m[1]*x+m[5]*y+m[9]*z+m[13];
    pos[a+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
    const u=n[b],v=n[b+1],w=n[b+2];
    const nx=r[0]*u+r[3]*v+r[6]*w,ny=r[1]*u+r[4]*v+r[7]*w,nz=r[2]*u+r[5]*v+r[8]*w;
    const scale=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
    norm[a]=nx*scale;norm[a+1]=ny*scale;norm[a+2]=nz*scale;
  }
}
function writeColors(col,start,count,c,paint){
  const end=3*(start+count);
  if(!paint){
    for(let a=3*start;a<end;a+=3){
      col[a]=c.r;col[a+1]=c.g;col[a+2]=c.b;
    }
    return;
  }
  const rgb=packed(paint,3,count);
  if(rgb&&c.r===1&&c.g===1&&c.b===1)col.set(rgb,3*start);
  else for(let a=3*start,i=0;a<end;a+=3,i++){
    col[a]=c.r*paint.getX(i);
    col[a+1]=c.g*paint.getY(i);
    col[a+2]=c.b*paint.getZ(i);
  }
}
function writeIndices(out,l,index,start,count,mirror){
  if(index&&!mirror){
    if(!start)out.set(index,l);
    else for(let i=0;i<count;i++)out[l+i]=start+index[i];
  }else{
    const b=mirror?2:1,c=mirror?1:2;
    for(let i=0;i<count;i+=3){
      out[l++]=start+(index?index[i]:i);
      out[l++]=start+(index?index[i+b]:i+b);
      out[l++]=start+(index?index[i+c]:i+c);
    }
  }
}
export function setBounds(g,pos=g.attributes.position.array){
  // Save the box that the sphere calculation normally discards. Both
  // canopy lighting and collision setup need it again before the first draw.
  const box=g.boundingBox=new T.Box3().setFromArray(pos);
  const sphere=g.boundingSphere=new T.Sphere();
  const {x,y,z}=box.getCenter(sphere.center);
  let far=0;
  for(let i=0;i<pos.length;i+=3){
    const dx=pos[i]-x,dy=pos[i+1]-y,dz=pos[i+2]-z;
    far=Math.max(far,dx*dx+dy*dy+dz*dz);
  }
  sphere.radius=Math.sqrt(far);
}
// Worker-built props still resolve against the page's material layouts.
// This keeps existing paint names and sharing across lot boundaries.
export function propPaint(base){return solidPaint(layout(base))}
export function batch(root,record=null){
  root.updateWorldMatrix(true,true);
  const buckets=new Map(),detach=[];
  const inverse=root.matrixWorld.clone().invert();
  function visit(o,tag=null,slot=0){
    if(!o.visible||o.userData.live||o.isInstancedMesh)return;
    if(o.foodTag){
      tag=o.foodTag;
      tag.frame=o.matrixWorld.clone();
      tag.name=o.name;
    }
    if(o.foodSlot!==undefined)slot=o.foodSlot;
    if(o.isMesh){
      const m=o.material,g=o.geometry;
      if(!m.color || m.isNodeMaterial || !g.attributes.position || g.attributes.color?.itemSize===4 ||
         Object.keys(g.attributes).some(k=>!['position','normal','color','uv'].includes(k)))return;
      const base=layout(m);
      const k=[base.id,o.castShadow,o.receiveShadow,o.renderOrder,o.userData.tree,tag?'prop':o.name||''].join('/');
      let b=buckets.get(k);
      if(!b)buckets.set(k,b={base,items:[],v:0,f:0});
      b.items.push(o);if(tag){o.foodOwner=tag;o.foodSection=slot}
      b.v+=g.attributes.position.count;
      b.f+=g.index?g.index.count:g.attributes.position.count;
      detach.push(o);
    }
    for(const child of o.children)visit(child,tag,slot);
  }
  visit(root);
  const p=new T.Vector3(),n=new T.Vector3();
  const model=new T.Matrix4(),normal=new T.Matrix3();
  for(const {base,items,v,f} of buckets.values()){
    const pos=new Float32Array(v*3),norm=new Float32Array(v*3),col=new Float32Array(v*3),uv=new Float32Array(v*2);
    const idx=v>65534?new Uint32Array(f):new Uint16Array(f);
    let j=0,l=0;const ranges=[];
    for(const o of items){
      const g=o.geometry,index=g.index?.array,m=o.material;
      const {position:at,normal:nm,color:co,uv:st}=g.attributes;
      const painted=co&&m.vertexColors, c=m.color;
      model.multiplyMatrices(inverse,o.matrixWorld);
      normal.getNormalMatrix(model);
      const mirror=model.determinant()<0;
      const start=j;
      const positions=packed(at,3,at.count),normals=packed(nm,3,at.count),coords=packed(st,2,at.count);
      const e=model.elements;
      if(positions&&normals&&e[3]===0&&e[7]===0&&e[11]===0&&e[15]===1){
        transform(pos,norm,start,positions,normals,e,normal.elements);
      }else for(let i=0;i<at.count;i++){
        const a=(start+i)*3;
        p.fromBufferAttribute(at,i).applyMatrix4(model).toArray(pos,a);
        if(nm)n.fromBufferAttribute(nm,i).applyNormalMatrix(normal).toArray(norm,a);
        else norm[a+1]=1;
      }
      if(coords)uv.set(coords,2*start);
      else if(st)for(let i=0;i<at.count;i++){
        const a=2*(start+i);
        uv[a]=st.getX(i);uv[a+1]=st.getY(i);
      }
      writeColors(col,start,at.count,c,painted&&co);
      j+=at.count;
      const count=index?index.length:at.count;
      if(o.foodOwner){
        const tag=o.foodOwner,slot=o.foodSection;
        let r=ranges[ranges.length-1];
        if(!r||r.tag!==tag||r.slot!==slot||r.end!==l){
          r={tag,slot,start:l,end:l};ranges.push(r);tag.regions.push(r);
        }
        r.end=l+count;
      }
      writeIndices(idx,l,index,start,count,mirror);
      l+=count;
    }
    const g=new T.BufferGeometry();
    for(const [k,ar,s] of [['position',pos,3],['normal',norm,3],['color',col,3],['uv',uv,2]])g.setAttribute(k,new T.BufferAttribute(ar,s));
    g.setIndex(new T.BufferAttribute(idx,1));setBounds(g,pos);
    const obj=new T.Mesh(g,base),first=items[0];
    if(first.userData.tree)obj.userData.tree=true;
    obj.name=first.name||base.name;obj.receiveShadow=first.receiveShadow;
    obj.castShadow=first.castShadow;obj.renderOrder=first.renderOrder;
    if(ranges.length){
      obj.material=solidPaint(base);
      obj.regions=ranges;
      for(const r of ranges)r.mesh=obj;
    }
    root.add(obj);
    record?.(obj,base,first.name);
  }
  for(const o of detach)o.removeFromParent();
  const prune=o=>{for(let i=o.children.length-1;i>=0;i--){
    const kid=o.children[i];if(!kid.isGroup||kid.userData.live)continue;
    prune(kid);if(kid.children.length===0)o.remove(kid);
  }};
  prune(root);
  return root;
}
