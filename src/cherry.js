// Same confection at the title and at the centre of the planet.
// Model space uses a cherry of radius one, viewed from positive Z.
import * as T from 'three/webgpu';
import {fade,mix} from './scalar.js';
const tau=Math.PI*2;

function sculpt(parent,name,finish,cols,rows,point,normals=false,closed=true){
  const verts=[],indices=[],colors=[],dir=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const [x,y,z,r,g,b,nx,ny,nz]=point(i/cols,j/rows);
    const k=verts.length/3;
    verts.push(x,y,z);colors.push(r,g,b);
    if(normals)dir.push(nx,ny,nz);
    if(j&&i)indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  if(normals)geo.setAttribute('normal',new T.Float32BufferAttribute(dir,3));
  else geo.computeVertexNormals();
  if(!normals&&closed){
    // A round nozzle closes on itself. Both vertices on the seam
    // must reflect light in the same direction.
    const n=geo.attributes.normal,v=new T.Vector3(),u=new T.Vector3();
    for(let j=0;j<=rows;j++){
      const left=j*(cols+1),right=left+cols;
      v.fromBufferAttribute(n,left).add(u.fromBufferAttribute(n,right)).normalize();
      n.setXYZ(left,v.x,v.y,v.z);n.setXYZ(right,v.x,v.y,v.z);
    }
  }
  const mesh=new T.Mesh(geo,finish);
  mesh.name=name;
  mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

function profile(v,a,t){
  const w=Math.PI*(t-.5),s=Math.sin(w),c=Math.cos(w);
  const r=c*(1+.026*s+.125*s*s)*(1+.018*Math.cos(a*2+.3)+.013*Math.sin(a*3-.11));
  const x=r*Math.sin(a)*1.058,z=r*Math.cos(a)*.961;
  const cup=Math.exp(-6.4*x*x-2.73*z*z);
  const dimple=Math.exp(-39*x*x-2.5*z*z);
  const y=.989*s+(s>0?(-.313*cup-.083*dimple)*fade(.08,.667,s):.043*Math.exp(-12*c*c))+.049*x;
  return v.set(x,y,z);
}
const p=new T.Vector3(),q=new T.Vector3(),n=new T.Vector3();
function rind(a,t){
  // Evaluate the normal on the continuous form so neither the outline
  // of the removable piece nor the back seam breaks the highlight.
  const v=Math.max(.0001,Math.min(.9999,t)),e=.000051;
  profile(n,a+e,v).sub(profile(q,a-e,v));
  profile(p,a,v+e).sub(profile(q,a,v-e));
  n.cross(p).normalize();
  const {x,y,z}=profile(p,a,t);
  const stem=1-.51*fade(.43,.68,y)*Math.exp(-26*(x*x+z*z));
  const light=(.324+.473*fade(-.87,.73,y)+.182*(.5-.5*x))*stem;
  return [x,y,z,light,.0048+.0081*light,.009+.019*(1-light),n.x,n.y,n.z];
}

function cherryStem(fruit){
  const curve=new T.CubicBezierCurve3(new T.Vector3(0,.544,0),new T.Vector3(-.109,1.37,.028),
    new T.Vector3(.29,1.978,.116),new T.Vector3(.833,2.055,.125));
  const stem=new T.Mesh(new T.TubeGeometry(curve,36,1,15,false),new T.MeshStandardMaterial({
    roughness:.47,vertexColors:true}));
  const g=stem.geometry,attr=g.attributes.position,tones=[],v=new T.Vector3();
  for(let j=0;j<=36;j++){
    const t=j/36,c=curve.getPointAt(t);
    const radius=.033+.012*(1-t)+.073*fade(.135,0,t)+.019*fade(.933,1,t);
    const tint=.24+.76*fade(.033,.427,t)-.23*fade(.941,1,t);
    for(let i=0;i<=15;i++){
      const k=j*16+i;
      v.fromBufferAttribute(attr,k).lerp(c,1-radius);
      attr.setXYZ(k,v.x,v.y,v.z);
      const shade=tint*(.9+.1*Math.cos(i*1.256637));
      tones.push(.118*shade,.192*shade,.018*shade);
    }
  }
  g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  stem.name='Stem';stem.castShadow=true;fruit.add(stem);
  const cap=new T.Mesh(new T.SphereGeometry(.052,18,12),
    new T.MeshStandardMaterial({color:0x6b552c,roughness:.62}));
  cap.position.copy(curve.v3);cap.scale.x=.67;fruit.add(cap);
}
const glaze=()=>new T.MeshPhysicalMaterial({vertexColors:true,roughness:.219,clearcoat:.8,clearcoatRoughness:.118});
export function cherry(){
  const fruit=new T.Group();
  fruit.name='The cherry';
  sculpt(fruit,'Glaze',glaze(),112,90,(u,t)=>rind(tau*u,t),true);
  cherryStem(fruit);
  return fruit;
}

// The hook of the fork draws out a single scoop. Bake both sides of
// the fracture in the frame of the fruit. The sponge has the same
// cream bands, the same edge and the same grain on each half.
export function splitCherry(cake){
  const fruit=new T.Group(),piece=new T.Group(),sugar=glaze();
  fruit.name='The centre of the Earth';piece.name='Last forkful';
  const first=36,last=104,rows=144,cols=80;
  const row=v=>mix(first,last,v)/rows;
  const edge=(u,t)=>{
    const centre=.403+.019*Math.sin(55*t)+.007*Math.cos(185*t);
    const d=(2*t*rows-first-last)/(last-first);
    const radius=Math.sqrt(Math.max(0,1-d*d))*(.776+.018*Math.sin(131*t)+.021*Math.cos(28*t));
    return centre+radius*(2*u-1);
  };
  const shell=sculpt(fruit,'Shell',sugar,116,rows,(u,t)=>rind(mix(edge(1,t),edge(0,t)+tau,u),t),true);
  const stem=new T.Group();
  stem.name='Stem joint';stem.position.y=.545;
  cherryStem(stem);
  for(const mesh of stem.children)mesh.position.y-=stem.position.y;
  fruit.add(stem);
  const patch=sculpt(piece,'Glaze on the fork',sugar,cols,last-first,(u,v)=>{
    const t=row(v);
    return rind(edge(u,t),t);
  },true);
  const inside=sculpt(fruit,'Red velvet',cake,cols,last-first,(u,v)=>{
    const t=row(v),{x,y,z}=profile(p,edge(u,t),t);
    const height=Math.max(0,16*u*(1-u)*v*(1-v))**.624;
    const grain=.008*Math.sin(93*x+51*y)+.012*Math.sin(47*y+34*z)+.009*Math.cos(82*x-43*y);
    const d=height*(.719+grain);
    return [x-.364*d,y+.023*d,z-.931*d,1,1,1];
  },false,false);
  const g=inside.geometry;
  const uv=new Float32Array(g.attributes.position.count*2);
  for(let i=0;i<uv.length;i+=2){uv[i]=1.628;uv[i+1]=.462}
  g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setAttribute('cakeRest',g.attributes.position.clone());
  const face=inside.clone();
  piece.add(face);
  // The game shader uses both sides for torn cake. Keep these coincident
  // surfaces out of the depth pass until the last bonds begin to part.
  const separate=on=>{face.visible=inside.visible=on};
  separate(false);
  return {fruit,piece,patch,shell,separate,stem};
}

export function chantilly(){
  const cream=new T.Group();
  cream.name='Whipped cream';
  const butter=new T.MeshStandardMaterial({roughness:.58,vertexColors:true});
  sculpt(cream,'Piped cream',butter,192,64,(u,t)=>{
    const v=Math.PI*(t-.5),y=-1.092+.4*Math.sin(v);
    const a=u*tau,swirl=a+1.23*t+.31*t*t;
    const curl=.5+.5*Math.cos(8*swirl+.46*Math.sin(8*swirl));
    const r=Math.cos(v)**.61*(1.286-.355*t)*(.917+.192*curl**1.1);
    const recess=fade(.56,.896,t)*fade(1.128,.632,r);
    const shade=(.718+.282*curl**.46)*(.78+.22*t)*(1-.57*recess);
    return [r*Math.sin(a),y,r*Math.cos(a),shade,(.89-.263*recess)*shade,(.708-.185*recess)*shade];
  });
  return cream;
}
