// Shared architectural primitives. Front elevations face local +Z and are built in meters.
import * as THREE from 'three/webgpu';
import {plain, metal, brickSurface, roofSurface, wallSurface, lapProfile} from './homes-surfaces.js';
export const PI=Math.PI, half=PI*.5, white=0xfff2d8, shadow=0x6e645d;
const unit=new THREE.BoxGeometry(), ballUnit=new THREE.SphereGeometry(1,10,7), shapes=new Map();
export function group(parent,x=0,y=0,z=0,yaw=0) {
  const p = new THREE.Group();p.position.set(x,y,z);p.rotation.y=yaw;parent.add(p);return p;
}
export function mesh(p,geo,mat,x=0,y=0,z=0) {
  const o=new THREE.Mesh(geo,plain(mat));o.position.set(x,y,z);
  o.castShadow=true;o.receiveShadow=true;p.add(o);return o;
}
export function box(p,x,y,z,w,h,d,c) {
  const o=mesh(p,unit,c,x,y,z);o.scale.set(w,h,d);return o;
}
// One supporting loop per edge lets highlights travel across the millwork at
// grazing angles. Twenty-four shared vertices per solid, with planar face normals.
export function eased(p,x,y,z,w,h,d,c,e=.007) {
  const key='bevel'+[w,h,d,e].join(':');
  if(!shapes.has(key)){
    const half=[w*.5,h*.5,d*.5],r=Math.min(e,...half.map(v=>v*.899));
    const geo=new THREE.BufferGeometry(),v=[],n=[],ix=[];
    const pts=[];
    function face(a,b,c,d){
      const u=pts[b].clone().sub(pts[a]),k=pts[c].clone().sub(pts[a]);
      if(u.cross(k).dot(pts[a])>0){
        ix.push(a,b,c);if(d!==undefined)ix.push(a,c,d);
      }else{
        ix.push(a,c,b);if(d!==undefined)ix.push(a,d,c);
      }
    }
    for(let k=0;k<8;k++)for(let a=0;a<3;a++){
      let pt=[];
      for(let i=0;i<3;i++){
        const s=k&(1<<i)?1:-1;
        pt[i]=(half[i]-(a===i?0:r))*s;
        n.push(a===i?s:0);v.push(pt[i]);
      }
      pts.push(new THREE.Vector3(...pt));
    }
    for(let k=0;k<8;k++){
      face(k*3,k*3+1,k*3+2);
      for(let a=0;a<3;a++){
        const i=(a+1)%3,j=(a+2)%3,b=k|(1<<a);
        if((k&(1<<a))===0)face(k*3+i,k*3+j,b*3+j,b*3+i);
        if((k&~(1<<a))===0)
          face(k*3+a,(k|(1<<i))*3+a,(k|(1<<i)|(1<<j))*3+a,(k|(1<<j))*3+a);
      }
    }
    geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
    geo.setIndex(ix);shapes.set(key,geo);
  }
  return mesh(p,shapes.get(key),c,x,y,z);
}
// Raised panel with a sequence of inset and depth pairs describing the moulding.
export function panel(p,x,y,z,w,h,profile,c){
  const key='prof'+[w,h,...profile].join(':');
  if(!shapes.has(key)){
    const m=sheet();
    let ring;
    for(const [r,d] of profile){
      const a=w*.5-r,b=h*.5-r;
      const points=[[-a,-b,d],[a,-b,d],[a,b,d],[-a,b,d]];
      if(ring)for(let j=0;j<4;j++){
        const k=(j+1)%4;
        quad(m,ring[j],ring[k],points[k],points[j]);
      }
      ring=points;
    }
    quad(m,...ring);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(m.v,3));
    g.computeVertexNormals();shapes.set(key,g);
  }
  return mesh(p,shapes.get(key),c,x,y,z);
}
export function sphere(p,x,y,z,w,h,d,c) {
  const o=mesh(p,ballUnit,c,x,y,z);o.scale.set(w,h,d);return o;
}
export function cyl(p,x,y,z,r,h,c,top=r,n=12){
  const key=[n,top/r].join(':');
  if(!shapes.has(key))shapes.set(key,new THREE.CylinderGeometry(top/r,1,1,n));
  const o=mesh(p,shapes.get(key),c,x,y,z);
  o.scale.set(r,h,r);return o;
}
const axisY=new THREE.Vector3(0,1,0);
function between(o,a,b) {
  const v=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  o.scale.y=v.length();o.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
  if(v.x===0)o.rotation.x=Math.atan2(v.z,v.y);
  else if(v.z===0)o.rotation.z=-Math.atan2(v.x,v.y);
  else o.quaternion.setFromUnitVectors(axisY,v.normalize());
  return o;
}
export function beam(p,a,b,w,d,c) {return between(box(p,0,0,0,w,1,d,c),a,b)}
export function easedBeam(p,a,b,w,d,c,e=.014){
  const len=Math.hypot(...a.map((value,j)=>value-b[j]));
  const o=between(eased(p,0,0,0,w,len,d,c,e),a,b);
  o.scale.y=1;
  return o;
}
export function pipe(p,a,b,r,c,n=10) {return between(cyl(p,0,0,0,r,1,c,r,n),a,b)}
export function sheet() {return {v:[],uv:[],col:[]}}
export function quad(m,a,b,c,d,w=1,h=1,am=1,bm=am,uv=null){
  const points=[a,b,c,d];
  const coord=uv||[[0,0],[w,0],[w,h],[0,h]];
  for(const k of [0,1,2,0,2,3]){
    m.v.push(...points[k]);m.uv.push(...coord[k]);
    const t=k<2?am:bm;
    if(Array.isArray(t))m.col.push(...t);else m.col.push(t,t,t);
  }
}
export function finish(p,m,c) {
  if(!m.v.length)return;
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(m.v,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(m.uv,2));
  if(c.vertexColors)g.setAttribute('color',new THREE.Float32BufferAttribute(m.col,3));
  g.computeVertexNormals();
  return mesh(p,g,c);
}
export function tile(p,x,y,z,w,h,mat,u0,v0,u1,v1) {
  const m=sheet();
  quad(m,[x-w*.5,y-h*.5,z],[x+w*.5,y-h*.5,z],[x+w*.5,y+h*.5,z],[x-w*.5,y+h*.5,z],1,1,1,1,[[u0,v0],[u1,v0],[u1,v1],[u0,v1]]);
  return finish(p,m,mat);
}
export function masonry(p,x,y,z,w,h,d,tint=0xffeee5){
  const key='br'+[w,h,d].join(':');
  if(!shapes.has(key)){
    const g=new THREE.BoxGeometry(w,h,d);
    const uv=g.getAttribute('uv'),pos=g.getAttribute('position'),nor=g.getAttribute('normal');
    for(let i=0;i<uv.count;i++){
      const side=Math.abs(nor.getX(i))>.5,cap=Math.abs(nor.getY(i))>.5;
      uv.setXY(i, ((side?pos.getZ(i):pos.getX(i))+.7)/1.96, (cap?pos.getZ(i):pos.getY(i)+h/2)/1.86);
    }
    shapes.set(key,g);
  }
  return mesh(p,shapes.get(key),brickSurface(tint),x,y,z);
}

// Keep the stepped outline and triangle order. All three faces use a
// continuous shading frame and the same UV scale along each course.
// This also lets the adjacent faces share the two vertices at a join.
export function clap(p,w,from,to,c,rise=0,lap=.263) {
  const halfW=w*.5,peak=to-(rise?0:.056),h=peak-from;
  const n=Math.ceil(h/lap),step=h/n,uScale=.5/step;
  const positions=[],normals=[],colors=[],uv=[],indices=[];
  const row=(y,z,v,tone,width=halfW)=>{
    const t=tone*1.05;
    positions.push(-width,y,z,width,y,z);normals.push(0,0,1,0,0,1);
    uv.push(-width*uScale,v,width*uScale,v);colors.push(t,t,t,t,t,t);
  };
  const join=()=>{const j=positions.length/3-4;indices.push(j,j+1,j+3,j,j+3,j+2)};
  if(rise>0){
    row(to-.018,.003,-.018/step,1);
    row(to+rise,.002,rise/step,.906,.001);join();
  }
  for(let i=0;i<n;i++){
    const yl=from+i*step, yu=yl+step;
    const ao=1-.13*Math.exp(-(peak-yu)*2.4)-.091*Math.exp(-(yl-from)*1.95);
    const tone=(.995+.014*Math.sin(i*17.17+halfW))*ao;
    const lip=Math.min(.011,step*.13),fade=Math.min(.027,step*.26);
    row(yl,.001,lapProfile[0],tone);
    row(yl+lip,.019,lapProfile[1],tone);join();
    row(yu-fade,.005,lapProfile[2],tone);join();
    row(yu,.001,lapProfile[3],tone);join();
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  return mesh(p,g,wallSurface(c));
}
function roofPanel(p,a,b,c,d,hue) {
  const skin=sheet(),underside=sheet(),edge=sheet();
  const dx=b[0]-a[0],dz=b[2]-a[2],u=Math.hypot(dx,dz);
  const x=pt=>((pt[0]-a[0])*dx+(pt[2]-a[2])*dz)/u;
  const ht=Math.sqrt(Math.max(0,(c[0]-a[0])**2+(c[1]-a[1])**2+(c[2]-a[2])**2-x(c)**2));
  const uv=[[0,0],[u/3.35,0],[x(c)/3.35,ht/2.32],[x(d)/3.35,ht/2.32]];
  quad(skin,a,b,c,d,1,1,[.94,.936,.99],[1.04,1.031,1.063],uv);
  const pts=[a,b,c,d],bt=pts.map(([x,y,z])=>[x,y-.135,z]);
  quad(underside,bt[3],bt[2],bt[1],bt[0]);
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    quad(edge,bt[i],bt[j],pts[j],pts[i]);
  }
  finish(p,skin,roofSurface(hue));finish(p,edge,hue);finish(p,underside,0xffefd8);
}
// A continuous mitred silhouette on the gable avoids little notches at the peak.
function gableTrim(p,z,w,low,peak,t,trim,hue){
  const k=Math.hypot(1,(peak-low)/w);
  function strip(profile,c){
    const m=sheet();
    for(const x of [-w,0]){
      const sample=(u,j)=>[u,(u===0?peak:low)-profile[j][0]*k,z+profile[j][1]];
      for(let i=0;i<profile.length;i++){
        const j=(i+1)%profile.length;
        quad(m,sample(x,j),sample(x+w,j),sample(x+w,i),sample(x,i));
      }
    }
    for(let s of [-1,1]){
      const pt=i=>[s*w,low-profile[i][0]*k,z+profile[i][1]];
      for(let i=1;i<profile.length-1;i++){
        const pts=[pt(0),pt(i),pt(i+1)];
        if(s<0)pts.reverse();
        for(let point of pts){m.v.push(...point);m.uv.push(0,0)}
      }
    }
    finish(p,m,c);
  }
  const d=t*.5;
  strip([[.021,-d],[.021,d],[t-.016,d],[t,d-.016],[t,-d+.016],[t-.016,-d]],trim);
  strip([[-.035,-d-.012],[-.035,d+.012],[-.024,d+.023],[.031,d+.023],[.031,-d-.023],[-.024,-d-.023]],hue);
}
function edgeTrim(p,a,b,t,trim,hue) {
  const dy=(s,d)=>[s[0],s[1]-d,s[2]];
  easedBeam(p,dy(a,.139),dy(b,.139),t,t,trim,.019);
  easedBeam(p,dy(a,.012),dy(b,.012),.073,t+.055,hue,.012);
}
// Gutters parallel to Z, with a rounded highlight along the outer lip.
function gutter(p,x,y,z0,z1,side,trim) {
  const d=z1-z0, z=(z0+z1)/2;
  eased(p,x,y-.131,z,.146,.238,d,trim,.016);
  eased(p,x+side*.075,y-.151,z,.132,.133,d,0xf3e9d9,.027);
  eased(p,x+side*.118,y-.083,z,.071,.056,d+.012,trim,.017);
  box(p,x+side*.067,y-.102,z,.048,.018,d-.015,0x817f84);
}
export function ridgeRoof(p,w,z0,z1,eave,slope,over,hue,trim,options={}) {
  const h=eave+slope*w/2,q=w*.5+over,l=eave-over*slope;
  roofPanel(p,[-q,l,z0],[-q,l,z1],[0,h,z1],[0,h,z0],hue);
  roofPanel(p,[q,l,z1],[q,l,z0],[0,h,z0],[0,h,z1],hue);
  for(const z of [z1,z0])gableTrim(p,z,q,l,h,w<2?.189:.242,trim,hue);
  for(const s of [-1,1]){
    if(!options.skipGutter||s!==options.skipGutter)gutter(p,q*s,l,z0,z1,s,trim);
    const cap=eased(p,.128*s,h-.128*slope+.037,(z1+z0)*.5,.278*Math.sqrt(1+slope*slope),.083,z1-z0+.193,hue,.025);
    cap.rotation.z=-s*Math.atan(slope);
  }
}
export function hipRoof(p,x,w,back,front,eave,slope,over,hue,trim) {
  const q=w*.5+over,z0=back-over,z1=front+over;
  const y=eave-over*slope, m=(front+back)*.5;
  const rise=Math.min(q-.01,(z1-z0)*.5),h=y+rise*slope;
  const a=[x-q,y,z1],b=[x+q,y,z1],c=[x+q,y,z0],d=[x-q,y,z0];
  const f=[x-q+rise,h,m],g=[x+q-rise,h,m];
  roofPanel(p,a,b,g,f,hue);roofPanel(p,c,d,f,g,hue);
  roofPanel(p,b,c,g,g,hue);roofPanel(p,d,a,f,f,hue);
  for(const [i,j] of [[a,f],[b,g],[c,g],[d,f],[f,g]]) {
    const lift=v=>[v[0],v[1]+.005,v[2]];
    easedBeam(p,lift(i),lift(j),.176,.16,hue,.027);
  }
  for(let s of [-1,1]){
    gutter(p,x+q*s,y,z0,z1,s,trim);
    const cross=group(p,x,0,m+rise*s,half);
    gutter(cross,0,y,-q,q,-s,trim);
  }
}
export function leanRoof(p,w,front,back,eave,pitch,hue,trim,standing=false){
  const q=w*.5,h=eave+(front-back)*pitch;
  roofPanel(p,[-q,eave,front],[q,eave,front],[q,h,back],[-q,h,back],hue);
  edgeTrim(p,[-q,eave,front],[-q,h,back],.208,trim,hue);edgeTrim(p,[q,eave,front],[q,h,back],.208,trim,hue);
  const cross=group(p,0,0,front,half);gutter(cross,0,eave,-q,q,-1,trim);
  if(standing) {
    const n=Math.ceil(w/.77);
    for(let i=0;i<=n;i++){
      const sx=(i/n-.5)*w;
      beam(p,[sx,eave+.028,front],[sx,h+.028,back],.056,.059,hue);
    }
  }
}
export function drain(p,x,top,z,trim,out=1,bottom=.14) {
  const q=group(p,x),a=[0,top-.144,z],b=[0,top-.253,z],c=[0,top-.566,.119];
  const d=[0,bottom+.238,.119],e=[out*.105,bottom+.05,.312],f=[out*.167,bottom,.419];
  const pipeColor=metal(trim);
  for(const [u,v] of [[a,b],[b,c],[c,d],[d,e],[e,f]])pipe(q,u,v,.052,pipeColor,12);
  for(const [u,v] of [[a,b],[c,d],[e,f]]){
    const k=(v[1]-u[1]),n=[0,-.043/Math.abs(k),0];
    const tip=u.map((v0,i)=>v0+(v[i]-v0)*Math.abs(n[1]));
    pipe(q,u,tip,.058,pipeColor,12);
  }
  for(let y=bottom+.447;y<top-.54;y+=1.781){
    box(q,0,y,.066,.15,.033,.085,0xd4c2a7);
    cyl(q,0,y,.119,.056,.042,metal(0xbcae97));
  }
  const end=f.map((v,i)=>v+.021*(v-e[i]));
  pipe(q,f,end,.043,0x4c4a46,10);
}
