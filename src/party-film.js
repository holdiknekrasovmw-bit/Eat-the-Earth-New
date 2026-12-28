// Live on Sycamore Lane. The three guests around the table are the
// neighbors' real rigs. No actor is ever registered as a player.
import * as T from 'three/webgpu';
import {group,V,Surface,TAU,rng,fade,indexedNormals} from './lib.js';
import {makeNeighbor} from './neighbor-rig.js';
import {contactDye} from './figure-contact.js';
import {partyHat} from './party-hat.js';
import {blocking} from './party-beats.js';
import {seats,partyPose} from './party-acting.js';
import {atOnce} from './short-turns.js';

function bannerPrint(limited){
  const canvas=document.createElement('canvas');
  const W=canvas.width=2048,H=canvas.height=486,c=canvas.getContext('2d');
  const red='#bc2536',turq='#136064',gold='#e9a02c',vanilla='#fff2c9';
  c.fillStyle=red;c.fillRect(0,0,W,H);
  c.fillStyle=vanilla;c.fillRect(13,15,W-26,H-30);
  c.strokeStyle=gold;c.lineWidth=5;c.strokeRect(28,29,W-56,H-58);
  c.setLineDash([7,8]);c.lineWidth=2;c.strokeStyle='#fff5cc';
  c.strokeRect(6,6,W-12,H-12);c.setLineDash([]);
  function dot(x,y,r,col){
    c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
  }
  function glint(x,y,w,color){
    c.fillStyle=color;c.beginPath();c.moveTo(x,y-w);
    for(const s of [1,-1]){
      c.quadraticCurveTo(x+s*.04*w,y-s*.12*w,x+s*.65*w,y);
      c.quadraticCurveTo(x+s*.08*w,y+s*.04*w,x,y+s*w);
    }
    c.fill();
  }
  for(const i of [-1,1]){
    const x=1024+i*822;
    c.save();c.translate(x,244);c.rotate(i*.12);
    for(let j=0;j<22;j++){
      const a=TAU*j/22;dot(116*Math.sin(a),116*Math.cos(a),21,turq);
    }
    dot(0,0,123,turq);dot(0,0,112,'#96cec0');dot(0,0,105,turq);
    // The two emblems echo the striped hat that flies up into the saucer.
    c.rotate(i*.17);
    c.fillStyle=vanilla;c.beginPath();c.moveTo(0,-66);c.lineTo(62,53);
    c.quadraticCurveTo(0,73,-62,53);c.closePath();c.fill();
    c.save();c.clip();
    c.strokeStyle=red;c.lineWidth=21;
    for(const y of [-32,9,50]){
      c.beginPath();c.moveTo(-64,y+12);c.lineTo(64,y-12);c.stroke();
    }
    c.restore();
    c.lineCap='round';c.lineWidth=11;c.strokeStyle=vanilla;
    c.beginPath();c.moveTo(-61,53);c.quadraticCurveTo(0,74,61,53);c.stroke();
    dot(0,-64,18,vanilla);dot(0,-64,13,gold);
    glint(-59,-12,16,gold);glint(51,-35,12,vanilla);
    c.restore();
    glint(x-i*117,75,21,red);glint(x+i*108,406,20,gold);
    for(const s of [-1,1]){
      glint(1024+i*418+s*43,101,19,gold);dot(1024+i*418,102,7,red);
    }
    c.fillStyle=turq;c.fillRect(1024+i*610-108,98,216,5);
  }
  c.fillStyle=turq;c.textAlign='center';c.lineJoin='round';
  c.font='800 66px Outfit, sans-serif';
  c.fillText('S Y C A M O R E   L A N E',1024,123,673);
  c.font='800 223px Sycamore, Georgia, serif';
  c.fillStyle='#ecb54d';c.fillText('Happy Birthday!',1027,371,1324);
  c.fillStyle=red;c.fillText('Happy Birthday!',1024,359,1324);
  const r=rng(463);
  for(let i=0;i<(limited?11000:66000);i++){
    c.fillStyle=i%2?'#bd6c3412':'#fff9df36';
    c.fillRect(W*r(),H*r(),1+4*r(),1);
  }
  return canvas;
}
function decorations(parent,kit){
  const {own,box,ring,tube,cylinder,mat,ball,mesh}=kit;
  const bag=[0xe23b46,0xffbb39,0x008d8a,0xffecbe,0xf07e67],r=rng(41);
  const cloth=own(new T.CanvasTexture(bannerPrint(kit.limited)));
  cloth.anisotropy=8;cloth.colorSpace=T.SRGBColorSpace;
  const fabric=own(new T.MeshStandardMaterial({map:cloth,side:T.DoubleSide,roughness:.85,vertexColors:true}));
  const screen=new Surface(),W=3.31,H=.789;
  const depth=-1.83,top=2.344;
  for(let y=0;y<=10;y++)for(let x=0;x<=80;x++){
    const u=x/80,v=y/10,w=Math.sin(Math.PI*u);
    const a=u*45+.77*v,b=.052*Math.sin(a)*w;
    const i=screen.vert(W*(u-.5),top-H*(1-v)-w*.119,
      depth+b*.42+.048*w*Math.sin(2*TAU*u+.76*v),
      u,v,.966-.036*Math.sin(a+.261*v));
    if(x&&y)screen.quad(i-82,i-81,i,i-1);
  }
  const clothMesh=mesh(parent,screen.geometry(),fabric);
  clothMesh.name='The annual birthday banner';
  const p=clothMesh.geometry.attributes.position,rest=p.array.slice();
  const string=mat(0xeed8ad),oak=mat(0xca7641);
  for(const side of [-1,1]){
    const x=side===1?5.28:-1.86;
    box(parent,oak,x,.857,depth,.072,3.22,.072,.006);
    ball(parent,0xffb840,x,2.495,depth,.065);
    for(const h of [top-.039,top-H+.039]){
      const pin=W*.483*side;
      const eye=ring(parent,mat(0xc3822e,.4,.42),pin,h-.004,depth+.012,.022,.007,24);
      eye.rotation.x=0;
      tube(parent,string,[[pin,h,depth+.015],[x-.103*side,h+.016,depth+.051],[x,h+.044,depth+.044]],.006);
      for(let i=0;i<3;i++)ring(parent,string,x,h+.043+i*.007,depth,.049,.006,24);
    }
  }
  const flags=[],bunting=kit.limited?new Surface():null;
  for(const [n,height,where,drop,span,count] of [[0,1.946,-1.816,.58,5.6,20],[1,2.46,-4.12,.79,10,28],[2,2.014,-3.85,.46,8,28]]){
    const stringAt=u=>V(span*(u-.5),height-drop*4*u*(1-u),where+Math.sin(u*3.71+n)*.11);
    tube(parent,string,Array.from({length:25},(_,i)=>stringAt(i/24)),.005,84);
    for(let i=0;i<count;i++){
      const a=stringAt((i+.045)/count),b=stringAt((i+.955)/count);
      const g=group(bunting?null:parent,...a.clone().lerp(b,.5).toArray());
      const ds=b.sub(a);
      g.rotation.z=Math.atan2(ds.y,ds.x);
      const m=mat(bag[(i+n*2)%bag.length],.72);
      m.side=T.DoubleSide;
      const tri=bunting||new Surface(),h=(.83+r()*.15)*span/count;
      const j=tri.vert(-ds.x*.497,0,0,0,0,bunting?m.color:.85);
      tri.vert(ds.x*.497,0,0,0,0,bunting?m.color:.85);
      tri.vert(.006,-h,.017,0,1,bunting?m.color:1);
      tri.vert(.003,-h*.22,.034,0,1,bunting?m.color:.985);
      tri.tri(j,j+1,j+3);tri.tri(j+1,j+2,j+3);tri.tri(j+2,j,j+3);
      if(!bunting){
        const piece=mesh(g,tri.geometry(),m,0,0,0,false);
        piece.receiveShadow=false;
      }
      flags.push([g,r(),g.rotation.z]);
    }
  }
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const x=s*((s===1?5.21:1.815)+r()*.49),y=1.26+r()*.66,z=-1.341+r()*.43;
      const g=group(parent,x,y,z);
      const hue=mat(bag[(i+4)%5],.259);
      ball(g,hue,0,0,0,.149,.185,.149,28);cylinder(g,hue,0,-.191,0,.018,.022,14,.008);
      g.rotation.z=-.243*s;
      const knot=V(0,-.193,0).applyQuaternion(g.quaternion).add(g.position);
      tube(parent,string,[knot,V(x+.06*s,.928,z+.086),V(s===1?5.28:-1.86,.193,depth)],.0028,18,5);
    }
  }
  kit.pack(parent);
  // Keep each flag's exact pivot and wind, but send all 76 together.
  const clothGeo=bunting&&bunting.geometry(),point=V();
  if(bunting){
    const paper=own(new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.72}));
    const row=mesh(parent,clothGeo,paper,0,0,0,false);
    row.frustumCulled=row.receiveShadow=false;
  }
  // Bits of tissue drift on independent currents. Keep the lettering clear.
  const flutter=kit.repeat(parent,new T.BoxGeometry(.023,.052,.0015),mat(0xffffff),73,(_,i)=>bag[i%5]);
  flutter.castShadow=false;flutter.frustumCulled=false;
  const flakes=Array.from({length:flutter.count},()=>{
    const x=r()*5-2.5,y=r()*3,z=-1.48+r()*1.16;
    // Keep the space in front of the actor's eyes and horn clear.
    return [x,y,Math.abs(x)<.336?z-1.13:z,r()*TAU];
  });
  // The two pops have different origins and launch times. Follow
  // the tissue through a short ballistic rise, drift and landing.
  const burst=kit.repeat(parent,new T.BoxGeometry(.014,.042,.001),mat(0xffffff),169,(_,i)=>bag[(i*3)%5]);
  burst.castShadow=false;burst.frustumCulled=false;
  const scatter=Array.from({length:burst.count},(_,i)=>{
    const side=i%2?1:-1;
    return {side,t:(side<0?.988:1.111)+r()*.051,x:side*r.range(1.24,1.52),
      height:r.range(.334,.761),z:r.range(-1.52,-.639),speed:r.range(.132,3.07),
      climb:r.range(3.122,6.327),spin:r.range(2.97,9.11),phase:r()*TAU};
  });
  const proxy=new T.Object3D();
  return t=>{
    burst.visible=t>.988&&t<5.3;
    if(burst.visible){
      for(const [i,k] of scatter.entries()){
        const u=t-k.t,flight=1-Math.exp(-1.37*u);
        const h=k.height+k.climb*flight*.65-1.23*u;
        proxy.scale.setScalar(u>0?fade(-.6,.105,h):0);
        proxy.position.set(k.x-k.side*k.speed*.714*flight+.09*Math.sin(k.phase+3.67*u),h,
          k.z+.061*Math.cos(k.phase+2.33*u));
        proxy.rotation.set(k.phase+u*k.spin,9.32*u,k.spin*u*.77+k.phase);
        proxy.updateMatrix();burst.setMatrixAt(i,proxy.matrix);
      }
      burst.instanceMatrix.needsUpdate=true;
    }
    for(let i=0;i<p.count;i++){
      const u=(i%81)/80,v=Math.floor(i/81)/10;
      const ripple=.021*Math.sin(2.4*t+u*11-.77*v)*Math.sin(Math.PI*u);
      p.setY(i,rest[i*3+1]+ripple*.14);
      p.setZ(i,rest[i*3+2]+ripple);
    }
    p.needsUpdate=true;
    if(kit.limited)indexedNormals(clothMesh.geometry);
    else clothMesh.geometry.computeVertexNormals();
    let start=0;
    for(const [g,seed,roll] of flags){
      g.rotation.x=.27*Math.sin(3.45*t+seed*8)-.16;
      g.rotation.z=roll+.066*Math.sin(t*2.9+seed*4);
      if(bunting){
        g.updateMatrix();
        for(let j=0;j<4;j++,start+=3){
          point.fromArray(bunting.pos,start).applyMatrix4(g.matrix).toArray(clothGeo.attributes.position.array,start);
        }
      }
    }
    if(bunting){clothGeo.attributes.position.needsUpdate=true;indexedNormals(clothGeo)}
    // Loose paper settles out of sight after the toast.
    flutter.visible=t<7.48;
    if(!flutter.visible)return;
    for(const [i,[x,y,z,k]] of flakes.entries()){
      proxy.scale.setScalar(fade(7.48,5.4,t));
      proxy.position.set(x+Math.sin(t*1.7+k)*.12,2.68-((y+t*(.42+k*.03))%3.15),z+.05*Math.cos(t+k));
      proxy.rotation.set(t*(2+k),t*1.7+k,t*2.1+k);
      proxy.updateMatrix();flutter.setMatrixAt(i,proxy.matrix);
    }
    flutter.instanceMatrix.needsUpdate=true;
  };
}
export const blockParty=(...set)=>atOnce(blockPartyParts(...set));
export function* blockPartyParts(parent,kit,character,env){
  const root=group(parent,0,0,0,0,'The neighbors');
  const shade=kit.own(new T.ShadowMaterial({color:0x151128,opacity:.61,depthWrite:false}));
  const street=kit.mesh(root,new T.PlaneGeometry(6.2,5.4),shade,0,-.735,-1.12,false);
  street.rotation.x=-Math.PI*.5;
  yield;
  const breeze=decorations(root,kit);
  const ids=seats(character),hats=[];
  const cast=[];
  for(const [i,id] of ids.entries()){
    yield;
    const a=contactDye(makeNeighbor(id,env,true));
    a.root.traverse(m=>{
      if(m.geometry)kit.own(m.geometry);
      if(m.material)kit.own(m.material);
    });
    a.root.position.set([-.715,.009,.713][i],-.735,i===1?-1.127:-1.251);
    a.root.rotation.y=[.312,.006,-.335][i];root.add(a.root);
    hats.push(partyHat(a.head,kit,id,i));
    cast.push(a);
  }
  function pose(t){
    breeze(t+.247);
    cast.forEach((actor,i)=>{
      const {x,z,yaw}=blocking(i,t);
      actor.root.position.set(x,-.735,z);
      actor.root.rotation.y=yaw;
      actor.pose(partyPose(ids[i],i,t,ids));
      hats[i](t);
    });
  }
  return {root,pose,ids,cast,hat:cast[0].head.getObjectByName('Party hat')};
}
