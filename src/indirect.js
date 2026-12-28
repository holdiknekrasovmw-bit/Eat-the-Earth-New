// A small world-space irradiance volume for the static block. RGB stores
// reflected sunlight and A stores diffuse sky visibility. All work except a
// filtered texture lookup runs once, before the reflection probe is captured.
import * as T from 'three/webgpu';
import { vec3, mix, uniform, texture3D, positionWorld, normalWorld } from 'three/tsl';
import { sunlight } from './day.js';

const width=48, depth=96, height=12, base=.22;
const paints={
  'Gouache · pavement':0x4c536b, 'Gouache · sandstone':0xc8c4c0,
  'Gouache · grass':0x78a34c, 'Gouache · mulch':0x885137
};

export function bake(scene,res){
  const nx=width*res,nz=depth*res,ny=height*res,plane=nx*nz,count=plane*ny;
  // X is fastest and vertical layers are contiguous.
  const solid=new Uint8Array(count),facing=new Uint8Array(count);
  const field=new Uint8Array(4*count);
  let r,g,b,weight,opacity;

  // Rasterize each triangle in its largest orthogonal projection and recover
  // the remaining coordinate from the plane equation at each sample center.
  function project(ax,ay,az,bx,by,bz,cx,cy,cz,w,h,d,di,dj,dk){
    const i0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5));
    const i1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
    if(i0>i1)return;
    const j0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5));
    const j1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
    if(j0>j1)return;
    bx-=ax;by-=ay;bz-=az;cx-=ax;cy-=ay;cz-=az;
    const inv=1/(bx*cy-cx*by);
    for(let j=j0;j<=j1;j++){
      let u=((i0+.5-ax)*cy-(j+.5-ay)*cx)*inv;
      let v=((j+.5-ay)*bx-(i0+.5-ax)*by)*inv;
      for(let i=i0;i<=i1;i++,u+=cy*inv,v-=by*inv){
        if(u<-.00001||v<-.00001||u+v>1.00001)continue;
        const k=Math.floor(az+bz*u+cz*v);
        if(k<0||k>=d)continue;
        const t=i*di+j*dj+k*dk;
        if(solid[t]>opacity || (solid[t]===opacity&&facing[t]>weight))continue;
        solid[t]=opacity;facing[t]=weight;
        const a=4*t;
        field[a]=r;field[a+1]=g;field[a+2]=b;
      }
    }
  }
  scene.updateMatrixWorld(true);
  const p=new T.Vector3(),fixtures=[];
  scene.traverseVisible(obj=>{
    if(obj.isSpotLight){
      const from=obj.getWorldPosition(new T.Vector3());
      const to=obj.target.getWorldPosition(new T.Vector3());
      fixtures.push({from,axis:to.sub(from).normalize(),power:obj.intensity*.038,color:obj.color,
        reach:obj.distance**2,outer:Math.cos(obj.angle),inner:Math.cos(obj.angle*(1-obj.penumbra))});
    }
    if(!obj.isMesh||obj.isInstancedMesh||!(obj.castShadow||obj.receiveShadow))return;
    const m=obj.material,geo=obj.geometry;
    if(!m.color||m.transparent||m.alphaTest>0||m.isMeshBasicMaterial||
       obj.name==='Cut lawn'||m.name==='Orchard colors')return;
    const sphere=geo.boundingSphere;
    if(sphere){
      p.copy(sphere.center).applyMatrix4(obj.matrixWorld);
      const rad=sphere.radius*obj.matrixWorld.getMaxScaleOnAxis();
      if(Math.abs(p.x)>width/2+rad||Math.abs(p.z)>depth/2+rad||p.y>height+rad)return;
    }
    const col=m.color.clone(),swatch=paints[m.map?.name];
    if(swatch)col.multiply(new T.Color(swatch));
    col.multiplyScalar(255*(1-.83*(m.metalness||0)));
    opacity=m.name==='Painted foliage'?94:255;
    const e=obj.matrixWorld.elements,pts=geo.attributes.position.array;
    const colors=m.vertexColors?geo.attributes.color?.array:null;
    const index=geo.index?.array,verts=new Float32Array(pts.length);
    const sign=obj.matrixWorld.determinant()<0?-1:1;
    for(let i=0;i<pts.length;i+=3){
      const x=pts[i],y=pts[i+1],z=pts[i+2];
      verts[i]=(e[0]*x+e[4]*y+e[8]*z+e[12])*res+nx*.5;
      verts[i+1]=(e[1]*x+e[5]*y+e[9]*z+e[13])*res+base;
      verts[i+2]=(e[2]*x+e[6]*y+e[10]*z+e[14])*res+nz*.5;
    }
    const n=index?index.length:pts.length/3;
    for(let t=0;t<n;t+=3){
      const a=3*(index?index[t]:t),l=3*(index?index[t+1]:t+1),k=3*(index?index[t+2]:t+2);
      const ax=verts[a],ay=verts[a+1],az=verts[a+2];
      const bx=verts[l],by=verts[l+1],bz=verts[l+2];
      const cx=verts[k],cy=verts[k+1],cz=verts[k+2];
      const x=(by-ay)*(cz-az)-(bz-az)*(cy-ay);
      const y=(bz-az)*(cx-ax)-(bx-ax)*(cz-az);
      const z=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      const area=x*x+y*y+z*z;
      if(area<.0001)continue;
      const dot=sign*(x*sunlight.x+y*sunlight.y+z*sunlight.z)/Math.sqrt(area);
      weight=Math.round(255*Math.min(1,Math.max(0,dot)));
      r=Math.min(255,col.r*(colors?colors[a]:1));
      g=Math.min(255,col.g*(colors?colors[a+1]:1));
      b=Math.min(255,col.b*(colors?colors[a+2]:1));
      if(Math.abs(y)>=Math.max(Math.abs(x),Math.abs(z)))
        project(ax,az,ay,bx,bz,by,cx,cz,cy,nx,nz,ny,1,nx,plane);
      else if(Math.abs(x)>Math.abs(z))
        project(az,ay,ax,bz,by,bx,cz,cy,cx,nz,ny,nx,nx,plane,1);
      else project(ax,ay,az,bx,by,bz,cx,cy,cz,nx,ny,nz,1,plane,nx);
    }
  });

  // Trace toward the sun only from occupied cells. Foliage is translucent
  // to diffuse lighting even though individual leaves cast crisp shadows.
  const sx=sunlight.x/sunlight.y,sz=sunlight.z/sunlight.y;
  for(let t=0;t<count;t++){
    if(!solid[t])continue;
    const x=t%nx,z=Math.floor(t/nx)%nz,y=Math.floor(t/plane);
    let sun=facing[t]/255;
    for(let k=1;sun>.005&&k<ny-y;k++){
      const u=x+Math.round(k*sx),v=z+Math.round(k*sz);
      if(u<0||v<0||u>=nx||v>=nz)break;
      sun*=1-solid[(y+k)*plane+v*nx+u]/255;
    }
    const j=4*t,gray=(field[j]+field[j+1]+field[j+2])/3;
    const amount=.072+sun*.925;
    // Bounce the task lights into the same irradiance volume. This
    // brings warm spill under and between the tools without another
    // real-time light or any per-frame traversal of the workshop.
    let cr=amount,cg=amount,cb=amount;
    for(const source of fixtures){
      const dx=(x+.5-nx*.5)/res-source.from.x;
      const dz=(z+.5-nz*.5)/res-source.from.z;
      const dy=(y+.5-base)/res-source.from.y;
      const dd=dx*dx+dy*dy+dz*dz;
      if(dd>=source.reach||dd<.01)continue;
      const {axis,outer,inner,color}=source;
      const angle=(dx*axis.x+dy*axis.y+dz*axis.z)/Math.sqrt(dd);
      const cone=T.MathUtils.smoothstep(angle,outer,inner);
      const reflected=source.power*cone*(1-dd/source.reach)**2/(1+dd);
      cr+=color.r*reflected;cg+=color.g*reflected;cb+=color.b*reflected;
    }
    field[j]=Math.min(255,Math.round((.71*field[j]+.29*gray)*cr));
    field[j+1]=Math.min(255,Math.round((.71*field[j+1]+.29*gray)*cg));
    field[j+2]=Math.min(255,Math.round((.71*field[j+2]+.29*gray)*cb));
  }

  // Sweep sky radiance down through the volume. Interpolation between layers
  // gives each direction a soft cone, so occlusion broadens with distance.
  const sky=new Float32Array(count);
  let top=new Float32Array(plane),row=new Float32Array(plane);
  const border=new Uint8Array(plane);
  for(let i=0;i<plane;i++)border[i]=i%nx<2||i%nx>=nx-2||i<2*nx||i>=plane-2*nx;
  const visible=Float64Array.from({length:256},(_,opacity)=>1-opacity/255);
  for(const [x,z] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
    const step=x+z*nx;
    for(const shift of [0,1]){
      const f=shift ? .56 : .52;
      top.fill(1);
      for(let layer=count-plane;layer>=0;layer-=plane){
        for(let i=0;i<plane;i++){
          const j=i+shift*step;
          const v=border[i]?1:top[j]*(1-f)+top[j+step]*f;
          sky[layer+i]+=v;
          row[i]=v*visible[solid[layer+i]];
        }
        const temp=top;top=row;row=temp;
      }
    }
  }
  spreadLight(field,solid,sky,nx,plane);
  return {field,nx,nz,ny};
}

// Four 8-bit neighbours sum to at most 1020. Leave ten bits per channel
// so one integer addition sums all three colours without a carry between
// them. Use the output buffer itself and retain the original floating-point
// weights, rounding and alternating traversal order on every pass.
export function spreadLight(field,solid,sky,nx,plane){
  const count=solid.length,colors=new Uint32Array(field.buffer,field.byteOffset,count);
  for(let t=0;t<count;t++){
    const i=t*4;
    colors[t]=field[i]|(field[i+1]<<10)|(field[i+2]<<20);
  }
  const end=count-plane-nx-1;
  for(let pass=0;pass<6;pass++){
    const inc=pass%2?-1:1;
    for(let t=inc>0?nx+1:end-1;t>=nx+1&&t<end;t+=inc){
      if(solid[t]||t%nx===0||t%nx===nx-1)continue;
      const sides=colors[t-1]+colors[t+1]+colors[t-nx]+colors[t+nx];
      const below=colors[t<plane?t:t-plane],above=colors[t+plane];
      if(!(sides|below|above)){colors[t]=0;continue}
      const r=Math.round((sides&1023)*.158+(below&255)*.194+(above&255)*.145);
      const g=Math.round(((sides>>>10)&1023)*.158+((below>>>10)&255)*.194+((above>>>10)&255)*.145);
      const b=Math.round((sides>>>20)*.158+(below>>>20)*.194+(above>>>20)*.145);
      colors[t]=r|(g<<10)|(b<<20);
    }
  }
  for(let t=0;t<count;t++){
    const j=t*4,packed=colors[t];
    field[j]=packed;field[j+1]=packed>>>10;field[j+2]=packed>>>20;
    field[j+3]=Math.round(sky[t]*(255/16));
  }
}

export function indirectLight(scene,lights,res=3,data=bake(scene,res)){
  const {field,nx,nz,ny}=data;
  const texture=new T.Data3DTexture(field,nx,nz,ny);
  texture.name='Sky visibility and diffuse bounce';
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  const light=new T.AmbientLight(0xffffff);
  light.name='Diffuse light from the block';
  const params={sky:uniform(.456),bounce:uniform(2.15),shade:uniform(.905),offset:uniform(1.12)};
  const n=normalWorld;
  const p=positionWorld.add(n.mul(params.offset.div(res)));
  const coord=vec3(p.x.div(width).add(.5),p.z.div(depth).add(.5),p.y.add(base/res).div(height));
  const sample=texture3D(texture,coord).level(0);
  const edge=coord.xy.sub(.5).abs();
  const distance=edge.x.max(edge.y).max(coord.z.mul(.5));
  const weight=distance.smoothstep(.415,.498).oneMinus();
  const outside=vec3(1,.53,.27),sky=vec3(.434,.603,1);
  const ground=mix(outside,vec3(.64,.48,.38),weight);
  const ambient=mix(ground,sky,n.y.mul(.5).add(.5));
  const openness=sample.a.oneMinus().mul(weight).mul(params.shade).oneMinus();
  const bounce=sample.rgb.mul(vec3(1,.84,.683)).mul(weight)
    .mul(n.y.mul(-.51).add(.68)).mul(params.bounce);
  lights.hemi.intensity=.10;
  light.colorNode=ambient.mul(openness).mul(params.sky).add(bounce);
  scene.add(light);
  return {params,light,texture};
}
