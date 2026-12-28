// The folded sprigs share a drawing of several leaves with air between
// them. Treat the painted parts as a thin layer of sponge. A rectangle
// around the drawing must never stop the fork or generate filling.
import {Vector3,Box3} from 'three/webgpu';
const masks=new WeakMap(),leaves=new WeakMap();

export function leafMask(m){
  if(m.sprig)return m.sprig;
  if(m.name!=='Folded leaves'||!m.alphaTest)return null;
  const img=m.map?.image;
  if(!img?.getContext)return null;
  let mask=masks.get(img);
  if(mask)return mask;
  const {width:w,height:h}=img;
  const a=img.getContext('2d').getImageData(0,0,w,h).data;
  const bits=new Uint8Array(Math.ceil(w*h/8));
  const threshold=255*m.alphaTest;
  for(let i=0;i<w*h;i++)if(a[4*i+3]>=threshold)bits[i>>3]|=1<<(i&7);
  mask={bits,w,h};masks.set(img,mask);
  return mask;
}
export function onLeaf({bits,w,h},u,v){
  const x=Math.floor(u*w),y=Math.floor((1-v)*h);
  const i=y*w+x;
  return x>=0&&x<w&&y>=0&&y<h&&!!(bits[i>>3]&(1<<(i&7)));
}
export function visiblePaint(material,uv){
  if(!material.alphaTest||!uv)return true;
  const mask=leafMask(material);
  return !mask||onLeaf(mask,uv.x,uv.y);
}

// Cache only the original sprigs. Later strokes clip them against the
// previous cutters, exactly like bark, so the cut stays in place on
// separated branches too. The WeakMap stays on the cutting thread.
export function rememberSprigs(depth,meshes){
  const list=[];
  for(const m of meshes){
    const mask=leafMask(m.material);
    if(mask)list.push({mask,geo:m.geometry});
  }
  if(list.length)leaves.set(depth,list);
}

// Project along the thickness of a leaf, with an affine map back to
// the original UVs. Only triangles crossing this bite need an inverse.
// Front and back windings in the source represent one folded sheet.
export function leafSection(depth,tool){
  const list=leaves.get(depth);
  if(!list||tool.r>1.15)return null;
  const a=new Vector3(),b=a.clone(),c=a.clone(),bounds=new Box3(),sheets=[];
  const limit=tool.box.clone().expandByScalar(.072);
  for(const {geo,mask} of list){
    const {position:p,uv}=geo.attributes,ix=geo.index.array;
    for(let j=0;j<ix.length;j+=3){
      const i=ix[j],k=ix[j+1],l=ix[j+2];
      a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,k);c.fromBufferAttribute(p,l);
      bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
      if(!bounds.intersectsBox(limit))continue;
      b.sub(a);c.sub(a);
      const n=new Vector3().crossVectors(b,c),area=n.length();
      if(area<1e-11)continue;
      n.multiplyScalar(1/area);
      if(n.dot(tool.n)<0)continue;
      const u=uv.getX(i),v=uv.getY(i),du=uv.getX(k)-u,dv=uv.getY(k)-v;
      const eu=uv.getX(l)-u,ev=uv.getY(l)-v;
      const thickness=Math.min(.061,Math.max(.012,.032*Math.sqrt(area/Math.max(1e-8,Math.abs(du*ev-eu*dv)))));
      const X=new Vector3().crossVectors(c,n).multiplyScalar(1/area);
      const Y=new Vector3().crossVectors(n,b).multiplyScalar(1/area);
      sheets.push({ox:a.x,oy:a.y,oz:a.z,n,X,Y,u,v,du,dv,eu,ev,mask,thickness});
    }
  }
  if(!sheets.length)return null;
  return (x,y,z)=>{
    let best=-.075;
    for(const f of sheets){
      const a=x-f.ox,b=y-f.oy,c=z-f.oz;
      const d=-(a*f.n.x+b*f.n.y+c*f.n.z);
      const margin=Math.min(d,f.thickness-d);
      if(margin<=best)continue;
      const s=a*f.X.x+b*f.X.y+c*f.X.z;
      if(s<-.0001||s>1.0001)continue;
      const t=a*f.Y.x+b*f.Y.y+c*f.Y.z;
      if(t<-.0001||s+t>1.0001)continue;
      if(onLeaf(f.mask,f.u+s*f.du+t*f.eu,f.v+s*f.dv+t*f.ev))best=margin;
    }
    return best;
  };
}
