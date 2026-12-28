// One painted dish, two mating halves. The irregular cut runs through
// both the glaze and the rim. The fork lifts the original vertices.
import * as T from 'three/webgpu';
import {group,V,Surface,TAU,fade,mix} from './lib.js';
import {track} from './neighbor-motion.js';
import {pastry} from './recipes.js';

const radius=.128,entry=V(.044,0,.099),azimuth=Math.atan2(entry.x,entry.z);
const height=track([[0,.0123],[.049,.0123],[.066,.0127],[.075,.014],[.093,.0201],
  [.108337,.026],[.118,.0296],[.1225,.0302],[.125,.0301]]);
const underside=track([[0,.0023],[.038,.0023],[.043,.0022],[.046,.0001],
  [.051,.0001],[.055,.002],[.075,.002],[.089,.0048],[.11,.0104],[.124,.0141],[.125,.0143]]);

// Two fine gilded bands, a celadon border and a fluted shell pattern.
// Angular UVs make the painted curves continuous along the broken lip.
function transfer(){
  const w=1024,h=192,bytes=new Uint8Array(w*h*4);
  const ivory=0xfff9e9,blue=0x226878,dark=0x114656,gold=0xd9a44d;
  for(let j=0;j<h;j++){
    const r=radius*(j+.5)/h;
    for(let i=0;i<w;i++){
      const a=TAU*(i+.5)/w;
      let ink=ivory;
      if(r>.116&&r<.1248)ink=blue;
      if(r>.118&&r<.124&&Math.abs(r-.1204-.00177*Math.cos(32*a))<.00059)ink=0xaee1d5;
      if(Math.abs(r-.1205)<.00084&&Math.sin(32*a)>.979)ink=ivory;
      if(Math.abs(r-.1141)<.00045||Math.abs(r-.0888)<.00086)ink=dark;
      if(Math.abs(r-.1264)<.00089||Math.abs(r-.0923)<.00063)ink=gold;
      const k=4*(i+j*w);
      bytes[k]=ink>>16;bytes[k+1]=ink>>8;bytes[k+2]=ink;bytes[k+3]=255;
    }
  }
  const map=new T.DataTexture(bytes,w,h);
  map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;
  map.generateMipmaps=true;map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;map.anisotropy=4;map.needsUpdate=true;
  return map;
}
function profile(r){
  const side=[...r.map(r=>[r,height(r)]),
    [.1263,.02997],[.1273,.02934],[.1279,.02845],[radius,.0274],[.12795,.0221],
    [.1278,.0172],[.1274,.01588],[.1264,.01484],[.1258,.0145],
    ...r.map(r=>[r,underside(r)]).reverse()];
  return side.map(([r,y],j)=>{
    const a=side[j-1]||[0,y],b=side[j+1]||[0,y];
    const dr=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dy,dr);
    return {r,y,nx:-dy/len,ny:dr/len};
  });
}
const cutIndex=11,half=.236,count=42,around=count+180;
function rows(u){
  const s=u*2-1;
  const rough=.00112*Math.sin(35*u)+.00068*Math.sin(73*u)+.00048*Math.cos(114*u);
  const r=.076+.0173*Math.abs(s)**2.56+rough;
  const steps=[0,.012,.024,.034,.039,.042,.045,.048,.051,.054,.064,r];
  for(let i=1;i<=8;i++)steps.push(mix(r,.096,i/8));
  for(let i=1;i<=20;i++)steps.push(mix(.096,.125,i/20));
  return profile(steps);
}
function plating(offset){
  const g=new Surface(),indices=new Map();
  function point(v){
    if(!indices.has(v)){
      const {x,y,z,n,a,r}=v;
      indices.set(v,g.vert(x-offset.x,y-offset.y,z-offset.z,a/TAU,r/radius,v.ao,n));
    }
    return indices.get(v);
  }
  return {g,patch(a,b,c,d){g.quad(point(a),point(b),point(c),point(d))}};
}
function porcelain(root,bite){
  const base=plating(V()),piece=plating(bite.position);
  const grid=[];
  for(let i=0;i<=around;i++){
    const u=i<=count?i/count:1-(i-count)/(around-count);
    const angle=i<=count?mix(-half,half,u):mix(TAU-half,half,u);
    const ring=rows(u);
    grid.push(ring.map(({r,y,nx,ny})=>{
      const crimp=fade(.064,.097,r)*(.0091*Math.sin(r*964+angle*6)+.0051*Math.cos(r*2421-angle*4));
      const a=azimuth+angle+crimp*fade(.106,.008,Math.abs(Math.abs(angle>Math.PI?angle-TAU:angle)-half));
      const x=Math.sin(a),z=Math.cos(a);
      return {r,y,a,x:x*r,z:z*r,n:[nx*x,ny,nx*z],ao:.73+.27*fade(-.66,1,ny)};
    }));
  }
  const n=grid[0].length;
  for(let i=0;i<around;i++){
    const a=grid[i],b=grid[i+1];
    for(let j=0;j<n-1;j++){
      const part=i<count&&j>=cutIndex&&j<n-1-cutIndex?piece:base;
      part.patch(a[j],a[j+1],b[j+1],b[j]);
    }
  }
  const map=transfer();
  const finish=new T.MeshPhysicalMaterial({map,vertexColors:true,roughness:.246,
    clearcoat:.47,clearcoatRoughness:.16,specularIntensity:.87});
  const dish=base.g.finish(root,finish);dish.name='Birthday china';
  const coat=piece.g.finish(bite,finish);coat.name='Glaze';

  // Trace the same boundary in reverse on the two cut faces.
  const edge=[],last=(n-1)/2;
  const seam=(i,j)=>edge.push([grid[i][j],grid[i][n-j-1]]);
  for(let j=last;j>cutIndex;j--)seam(0,j);
  for(let i=0;i<=count;i++)seam(i,cutIndex);
  for(let j=cutIndex+1;j<=last;j++)seam(count,j);
  return {map,edge,coat,dish};
}
function section(parent,offset,edge,sign){
  const g=new Surface(),rest=[],rows=13;
  for(let i=0;i<edge.length;i++){
    const [a,b]=edge[i],middle=(a.y+b.y)/2;
    for(let j=0;j<=rows;j++){
      const q=j/rows,shade=.72+.27*Math.sin(Math.PI*q);
      // Both faces retain the same pore and filling coordinates at
      // separation, even while the wrist deforms and turns the bite.
      const rough=Math.sin(Math.PI*q)*fade(.001,.008,a.y-b.y);
      const x=mix(a.x,b.x,q)+rough*(.00084*Math.sin(i*3+j)+.00046*Math.sin(i*.41+j*5.3));
      const z=mix(a.z,b.z,q)+rough*(.00073*Math.cos(i*5.7-j*.7)+.00051*Math.sin(i*1.3+j*2.8));
      const y=mix(a.y,b.y,q)+rough*.00044*Math.cos(i*14.2+j*2.57);
      rest.push(x,y,z);
      const k=g.vert(x-offset.x,y-offset.y,z-offset.z,51,-.06-middle*51,shade);
      if(i&&j){
        const p=k-rows-1;
        if(sign<0)g.quad(p-1,k-1,k,p);else g.quad(p-1,p,k,k-1);
      }
    }
  }
  const crumb=g.finish(parent,pastry('velvet',true));
  crumb.name='Red velvet';
  crumb.geometry.setAttribute('cakeRest',new T.Float32BufferAttribute(rest,3));
  return crumb;
}
export function birthdayPlate(){
  const root=group(null,0,0,0,0,'Birthday plate');
  const bite=group(root,.044,.016,.101,0,'A piece of the plate');
  const {edge,map,coat,dish}=porcelain(root,bite);
  const lip=section(root,V(),edge,1),back=section(bite,bite.position,edge,-1);
  const point=V(.044,height(entry.length()),.099);
  const normal=V(-.135,.943,-.304).normalize();
  function update(t){lip.visible=back.visible=t>=1.06}
  update(-1);
  function dispose(){
    map.dispose();coat.material.dispose();
    for(const m of [lip,back,coat,dish])m.geometry.dispose();
    root.removeFromParent();
  }
  return {root,bite,point,normal,coat,dish,update,dispose};
}
