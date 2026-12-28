import {lowerFace} from './figure-mouth.js';
import * as T from 'three/webgpu';
import {bindSurface} from './figure-finish.js';
import {group,clamp,fade,mix,mat} from './lib.js';
import {shape,stitch,oval,soften,sweep} from './figure-mesh.js';

const faces={
  hal: {y:-115,left:46,right:46,up:6,down:40,lip:3,wing:9,smirk:2,tint:0xa14b38,columns:11},
  nia: {y:-75,left:45,right:39,up:5,down:32,lip:6.5,wing:10,smirk:-4,tint:0xa62c35,columns:14},
  mack:{y:-105,left:46,right:31,up:4,down:34,lip:2.5,wing:10,smirk:-10,tint:0xad5139,columns:16},
  dot: {y:-64,left:47,right:43,up:5,down:35,lip:6,wing:8,smirk:3,tint:0xa52a41,columns:11}
};
const bell=(a,b,w)=>Math.exp(-(((a-b)/w)**2));
export function sculptFace(g,c,rows,steps,modify){
  const w=104,information=faces[c.id],line=information.y;
  // The two rings bracketing the smile are its actual skin boundary.
  // Leave enough lattice on both sides for a round, mobile chin.
  const dense=soften(rows,5.6);
  const seam=dense.findIndex(r=>r[0]>=line)-1;
  const face=shape(g,c.skin,dense,w,(v,t,x,z)=>{
    modify(v,t,x,z);
    if(z<0)return;
    const u=Math.abs(v.x),d=v.y-information.y;
    const hal=c.id==='hal',mack=c.id==='mack',dot=c.id==='dot';
    const jaw=hal?-77:dot?-55:mack?-55:-43;
    const round=bell(d,jaw,hal?48:34)*bell(u,0,hal?96:52);
    const dimple=bell(d,-20,7)*bell(u,0,34);
    const cheek=bell(d,14,31)*bell(u,hal?84:61,hal?46:31);
    const socket=bell(v.y,1,22)*bell(u,dot?51:42,31);
    const muzzle=bell(d,0,34)*bell(u,0,57);
    v.z+=z*(round*(hal?16:dot?11:7)+7.3*cheek+7.3*muzzle-1.8*dimple-2.3*socket);
    const shade=bell(d,21,9)*bell(u,0,26);
    t.multiplyScalar(1-.184*shade-.128*socket-.148*dimple+.104*round+.061*cheek);
    t.g*=1-.094*cheek;t.b*=1-.081*cheek;
  },.57);
  face.name='Face';
  face.material=bindSurface(face.geometry,'skin');
  const position=face.geometry.attributes.position;
  const base=position.array.slice();
  const sections=dense.map((r,i)=>{
    const slice=[];
    for(let j=0;j<=w*.25;j++){
      const k=(i*w+j)*3;
      slice.push([base[k],base[k+2]]);
    }
    return {y:r[0],slice};
  });
  // Interpolate across the actual sculpt rather than a flat plane in
  // front of it. The lip corners and lashes stay on the face in profile.
  const zRow=(r,x)=>{
    for(let j=1;j<r.length;j++)if(r[j][0]>=x){
      const l=r[j-1],v=r[j];
      return mix(l[1],v[1],clamp((x-l[0])/(v[0]-l[0]||1),0,1));
    }
    return r.at(-1)[1];
  };
  function front(x,y){
    x=Math.abs(x);
    let i=0,k=sections.length-1;
    while(k-i>1){const j=(i+k)>>1;if(sections[j].y<y)i=j;else k=j}
    const a=sections[i],b=sections[k];
    return mix(zRow(a.slice,x),zRow(b.slice,x),clamp((y-a.y)/(b.y-a.y),0,1));
  }
  face.userData.depth=front;
  face.userData.lipLine={seam,w};
  return face;
}

function eye(parent,c,side,info,zAt){
  const [dx,y,,w,h,a]=info;
  const moving=group(parent);
  const lash=c.id==='nia'||c.id==='mack';
  const [tall,wide]=c.id==='mack'?[.82,.86]:c.id==='hal'?[1,.87]:[.94,.9];
  const black=c.id==='nia'?0x200e17:0x230f17;
  oval(moving,black,0,0,0,w*wide,h*tall,4.1,0,0,-side*.079,22);
  oval(moving,0xfff0ce,-w*.238,h*.39,3.94,w*.176,w*.195,.64,0,0,0,10);
  stitch(moving,'Eye',mat(0xffffff,.456,0,{vertexColors:true}));
  moving.children[0].castShadow=false;
  const flick=group(parent);
  const knots=lash?c.id==='nia'?[[21,10,.49],[44,14,3],[65,13,4.4],[80,16,5.1],[91,26,.5]]:
    [[21,2,.5],[43,4,3.6],[62,7,3.1],[69,9,.45]]:
    [[dx-w*1.41,y,1],[dx,y+1,2.63],[dx+w*1.5,y,.4]];
  const dy=lash?knots[1][1]-y:0;
  sweep(flick,black,knots.map(([u,v,r])=>[side*u,v-dy,zAt(u,v)+2.44,r]),.751,[0,0,1],10);
  stitch(flick,'Eyelid');
  flick.children[0].castShadow=false;
  return (blink,gaze,down,squint,alert=0)=>{
    const closure=Math.min(1,blink+.31*squint*(1-blink));
    const x=side*dx+gaze*(lash?5.3:3.74);
    const ey=y-down*3.9+closure*1.5;
    const dxz=(zAt(x+6,ey)-zAt(x-6,ey))/12;
    const dyz=(zAt(x,ey+9)-zAt(x,ey-9))/18;
    moving.position.set(x,ey,zAt(x,ey)+1.09);
    moving.rotation.set(Math.atan(dyz),-Math.atan(dxz),0,'YXZ');
    moving.scale.y=Math.max(.042,(1-closure)*(1+.159*alert));
    flick.visible=lash||closure>.37;
    if(!lash)flick.scale.y=fade(.37,.84,closure);
    flick.position.y=(dy+2.143*alert)*(1-closure)-down*2.14;
    flick.position.z=closure*2+1.62*down;
  };
}

export function performanceRig(parent,g,c,eyes){
  const skin=g.getObjectByName('Face');
  parent.add(skin);
  const zAt=skin.userData.depth;
  const lashes=[-1,1].map(side=>eye(parent,c,side,eyes,zAt));
  const jaw=lowerFace(parent,skin,c,faces[c.id]);
  const profile=stitch(g,'Profile');
  const strands=profile.geometry.attributes.position,original=strands.array.slice();
  strands.setUsage(T.DynamicDrawUsage);
  const regions=profile.userData.parts;
  // Store each vertex's influence once. At runtime calculate one
  // displacement per moving lock, curl, brow or accessory.
  const weights=new Float32Array(strands.count);
  for(const [name,spans] of regions)for(const [lo,hi] of spans){
    for(let i=lo;i<hi;i++){
      const j=i*3,x=original[j],y=original[j+1],z=original[j+2];
      if(name==='brow')weights[i]=(Math.abs(x)-53)/32;
      if(name==='puff')weights[i]=fade(114,298,y);
      if(name==='curl')weights[i]=fade(0,169,Math.abs(x));
      if(name==='specs')weights[i]=fade(-27,154,z);
      if(name==='lock')weights[i]=fade(72,217,y)+.34*fade(135,284,Math.abs(x));
      if(name==='stud')weights[i]=fade(-43,-128,y);
      if(name==='nose')weights[i]=fade(106,170,z);
    }
  }
  const xyz=strands.array;
  function follow(name,x,y,z,dy=0,dz=0){
    const spans=regions.get(name);
    if(!spans)return;
    for(const [lo,hi] of spans){
      for(let i=lo;i<hi;i++){
        const j=i*3,w=weights[i];
        xyz[j]=original[j]+w*x;
        xyz[j+1]=original[j+1]+w*y+dy;
        xyz[j+2]=original[j+2]+w*z+dz;
      }
    }
  }
  const mack=c.id==='mack',nia=c.id==='nia',dot=c.id==='dot';
  return function perform(flow,open,blink,{gait,interest,bite,glance,nod,swallow,pressure,beatPose,k,lag,acting}){
    const joy=.1+.27*interest+.17*swallow+(nia?.37:dot?.31:.13)*pressure+(acting?.smile??0);
    jaw(open,nod,pressure,joy,swallow,acting?.round??0,acting?.wide??0);
    const glanceEye=acting?acting.eyes:(beatPose.glance+glance*.5+Math.sin(flow*.87)*.12)*(1-bite);
    const gaze=fade(.026,.098,k)*fade(.611,.341,k);
    for(let i=0;i<2;i++){
      lashes[i](blink,glanceEye-gaze*(1.25+(i?.25:-.25)),acting?acting.down:interest,pressure,acting?.alert);
    }
    const drop=gait.walk,beat=gait.u*Math.PI;
    const wave=drop*Math.sin(beat*2-.63),rise=drop*Math.sin(beat-.25);
    const breath=Math.sin(flow-.39);
    const bob=2.05*wave+.51*breath+nod*1.63+3.61*swallow;
    const delayed=fade(.074,.266,k)*fade(.749,.51,k)-bite+.42*lag;
    const brow=interest*7.1+open*4.13-blink*4.6-2.8*pressure+swallow*5.93+4.16*(acting?.alert??0);
    const slant=1.37*open+1.96*interest-1.08*pressure-8.7*(acting?.alarm??0);
    const accent=3.25*glance+nod*1.49+6.1*(acting?.accent??0);
    const left=brow-accent+.74*breath-beatPose.brow*5.8;
    const right=brow*.62+accent+.74*breath+beatPose.brow*11.2;
    for(const [lo,hi] of regions.get('brow'))for(let i=lo;i<hi;i++){
      const j=i*3,dy=(original[j]<0?left:right)+slant*weights[i];
      xyz[j+1]=original[j+1]+dy;xyz[j+2]=original[j+2]-dy*.07;
    }
    if(regions.has('curl')){
      const tip=11*open+9*pressure+3*nod+.93*bob+1.93*lag;
      for(const [lo,hi] of regions.get('curl'))for(let i=lo;i<hi;i++){
        const j=i*3,w=weights[i];
        xyz[j]=original[j]+(original[j]<0?-1:1)*pressure*(1+w*4);
        xyz[j+1]=original[j+1]+2*(open+pressure)+w*tip;
        xyz[j+2]=original[j+2]+w*(pressure*2+2.5*open);
      }
    }
    follow('puff',-7*rise+2.03*breath+2*delayed,bob*3.1+delayed*5,wave*3-12*delayed+nod*2.25);
    follow('specs',0,.64*bob-2.45*bite-.86*interest+.627*wave+beatPose.slide+.85*lag,bite*2+pressure);
    follow('lock',-2.3*rise+delayed*3.5,1.4*bob-(mack?6.4:2.1)*delayed,-2.6*wave+3*delayed+1.6*nod);
    follow('stud',Math.sin(flow*1.15)+rise*5-6*delayed,0,0,wave*.749,delayed*2);
    follow('nose',0,open*(mack?6.6:2.1)+nod*.98+pressure*1.4,0);
    strands.needsUpdate=regions.size>0;
  };
}
