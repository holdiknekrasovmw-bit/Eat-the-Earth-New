// Cut a real wedge out of the game planet. Both shells retain the
// longitude they would have in one uninterrupted equirectangular map.
import * as T from 'three/webgpu';
import {texture,uv,positionViewDirection,uniform,mix as blend,normalViewGeometry,vec2,vec3} from 'three/tsl';
import {group,fade,TAU} from './lib.js';
import {pastry} from './recipes.js';

export const openingAngle=1.36;
const seam=Math.PI*.5+.24;
export function surfaceGeometry(wedge){
  const a=wedge?seam-openingAngle/2:seam+openingAngle/2;
  const arc=wedge?openingAngle:TAU-openingAngle;
  const g=new T.SphereGeometry(1,wedge?52:180,112,a,arc);
  const u=g.attributes.uv;
  for(let i=0;i<u.count;i++)u.setX(i,(a+arc*u.getX(i))/TAU);
  return g;
}

function sugar(kit,{color,clouds},seconds){
  const m=kit.own(new T.MeshBasicNodeMaterial());
  const p=vec2(uv().x.add(.211).fract(),uv().y);
  const v=normalViewGeometry.normalize(),eye=positionViewDirection;
  const sun=vec3(-.77,.55,.249).normalize();
  const daylight=v.dot(sun);
  const light=daylight.smoothstep(-.47,.88);
  const limb=v.dot(eye).saturate().oneMinus();
  const pg=p.add(vec2(seconds.mul(.0026),0));
  const cloud=texture(clouds,pg);
  const shade=texture(clouds,pg.add(vec2(-.0024,.0011))).r;
  const front=cloud.r.smoothstep(.06,.91).mul(.57).add(cloud.b.smoothstep(.04,.88).mul(.38));
  const ground=texture(color,p).rgb;
  const fresco=ground.mul(vec3(1.16,1.21,1.27)).mul(shade.mul(-.42).add(1));
  const vapor=vec3(.764,.917,1).mul(cloud.g.mul(.46).add(.762));
  const body=blend(fresco,vapor,front);
  const sunlight=blend(vec3(.105,.181,.343),vec3(1.3,1.27,1.21),light);
  const sky=vec3(.087,.341,1).mul(limb.pow(2.49)).mul(light.mul(.55).add(.47));
  const blue=vec3(.285,.826,1.4).mul(limb.pow(10)).mul(light.mul(.72).add(.28));
  m.colorNode=body.mul(sunlight).add(sky).add(blue);
  return m;
}
function section(phi){
  const g=new T.CircleGeometry(1,112,-Math.PI/2,Math.PI);
  g.rotateY(phi-Math.PI);
  const {uv,position}=g.attributes;
  const white=new Float32Array(position.count*3).fill(1);
  g.setAttribute('color',new T.BufferAttribute(white,3));
  for(let i=0;i<uv.count;i++)uv.setXY(i,2.38,-.05);
  return g;
}

export function cakeEarth(parent,kit,maps){
  const root=group(parent,0,0,0,0,'The assignment');
  const phase=uniform(0),skin=sugar(kit,maps,phase);
  const wedge=group(root,0,0,0,0,'One serving');
  const crumb=pastry('velvet');
  const edges=[section(seam-openingAngle/2),section(seam+openingAngle/2)];
  for(const part of [root,wedge]){
    const globe=kit.mesh(part,surfaceGeometry(part===wedge),skin,0,0,0,false);
    globe.receiveShadow=false;
    for(const g of edges){
      const piece=kit.mesh(part,g,crumb,0,0,0,false);
      piece.receiveShadow=false;
    }
  }
  return (t,still)=>{
    const cut=fade(20.34,21.44,t)*fade(23.92,23.12,t);
    phase.value=t;
    const spin=still?0:.17*Math.sin((t-19.3)*.96);
    root.rotation.set(.084+.078*cut,spin-.46+.45*cut,-.135,'YXZ');
    wedge.position.set(1.18*cut,.34*cut,.584*cut);
    wedge.rotation.y=1.02*cut;
    wedge.rotation.z=-.117*cut;
  };
}
