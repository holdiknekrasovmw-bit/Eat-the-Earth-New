import {hatLift,hatLands} from './film-timing.js';
import * as T from 'three/webgpu';
import {Surface,group,TAU,V,fade,mix} from './lib.js';

// Head-local millimetres. Measure the opening under the crown, then
// tug the point off centre. Tilting a flat disk leaves one side in air.
// Centre, half-widths, slope of the seat in X/Z, and tip from centre.
const crowns={
  guest:[[51,427,-35],  [104,106], [-.15,-.053], [55,229,-7]],
  hal:  [[0,166,-15],  [107,105], [.037,.043], [-21,199,-17]],
  mack: [[3,193,7],    [81,83],   [0,-.012],   [22,203,-21]],
  dot:  [[-5,296,14],  [89,77],   [.15,-.2],   [46,253,12]],
  nia:  [[2,136,-24],  [79,81],   [-.03,-.21], [18,181,19]]
};
export function partyHat(head,kit,id,seat){
  const [center,[width,depth],[roll,rake],tip]=crowns[id];
  const pos=group(head,...center,0,'Party hat');
  const dye=new T.Color([0xc63240,0x078483,0xea8730][seat]);
  const cream=new T.Color(0xffe2a5);
  const paper=new Surface(),n=64;
  // One continuous sheet of paper, including the rolled lower edge.
  // Keep the stripes on that same surface as the camera moves past.
  function ring(h,color,shade=1,lip=0){
    const start=paper.pos.length/3;
    const pigment=color.clone().multiplyScalar(shade);
    for(let i=0;i<n;i++){
      const a=TAU*i/n,x=Math.sin(a)*width,z=Math.cos(a)*depth;
      const y=roll*x+rake*z;
      const r=1-h+lip;
      paper.vert(x*r+tip[0]*h,mix(y,tip[1],h),z*r+tip[2]*h,0,0,pigment);
      if(start){
        const j=start+i,k=start+(i+1)%n;
        paper.quad(j-n,k-n,k,j);
      }
    }
  }
  ring(0,dye,.48);ring(.041,dye,.68,.015);
  ring(.064,dye,.89,.037);ring(.078,dye,1.04,.028);ring(.083,dye,.87);
  for(const f of [.137,.366,.595,.824]){
    ring(f-.001,dye);ring(f,cream);ring(f+.083,cream);ring(f+.084,dye);
  }
  ring(.992,dye);
  const mat=kit.own(new T.MeshStandardMaterial({roughness:.78,vertexColors:true,
    side:seat===0?T.DoubleSide:T.FrontSide,emissive:seat===0?0x590511:0}));
  const shell=kit.mesh(pos,paper.geometry(),mat);
  shell.name='Fitted paper cone';
  kit.ball(pos,0xffb83a,...tip,18.4,18,18.4,20);

  // Track the hair under the hat, in addition to the head bone. Use
  // a single rigid offset so the stripes never slide or flex as the
  // hair moves during the guest's laugh, flinch or bite.
  if(id==='guest'){
    // The striped hat belongs to the guest, then the officer.
    // Fitted to this head at rest, with two diminishing paper rebounds.
    return t=>{
      const a=t-hatLands;
      const arc=(start,duration,h)=>{
        const f=(a-start)/duration;
        return 4*h*Math.max(0,f*(1-f));
      };
      pos.visible=a>-.67;
      const drop=fade(0,-.55,a);
      const bounce=arc(0,.199,61)+arc(.199,.113,13);
      pos.position.set(center[0]+92*drop,center[1]+1110*drop+bounce,center[2]+80*drop);
      pos.rotation.set(-.43*drop,3.34*drop,.72*drop+.0026*bounce);
    };
  }
  const profile=head.getObjectByName('Profile');
  const {position:p,color:color}=profile.geometry.attributes;
  const strands=profile.userData.parts.get('lock')||[];
  let nearest=-1,best=Infinity;
  const anchor=V(),point=V(),base=V(...center);
  for(const [lo,hi] of strands){
    for(let i=lo;i<hi;i++){
      point.fromBufferAttribute(p,i);
      const d=point.distanceToSquared(base);
      if(d<best){best=d;nearest=i;anchor.copy(point)}
    }
  }
  // A soft line of contact on the cap or hair, including in shade.
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i).sub(base);
    const h=(point.y-roll*point.x-rake*point.z)/tip[1];
    if(h<-.16||h>.8)continue;
    const r=Math.hypot((point.x-tip[0]*h)/width,(point.z-tip[2]*h)/depth);
    const occlusion=fade(-.16,-.02,h)*fade(.27,.018,r+h-1);
    if(!occlusion)continue;
    const q=1-.34*occlusion;
    color.setXYZ(i,color.getX(i)*q,color.getY(i)*q,color.getZ(i)*q);
  }
  color.needsUpdate=true;
  const offset=V(),orientation=new T.Quaternion();
  return (time=0)=>{
    if(nearest>=0)pos.position.fromBufferAttribute(p,nearest).sub(anchor).add(base);
    else pos.position.copy(base);
    if(seat!==0)return;
    // Counteract the head tilt so the beam pulls the hat straight up.
    // Derive every frame from the hair anchor, including after a seek.
    const age=time-hatLift,shake=fade(-.29,-.08,age)*fade(.31,.1,age);
    pos.visible=age<1.42;
    pos.rotation.set(0,0,.115*shake*Math.sin(31*age));
    if(age<=0||!pos.visible)return;
    const lift=age*age,turn=fade(0,.92,age);
    head.getWorldQuaternion(orientation).invert();
    offset.set(182*lift+36*Math.sin(6*age)*turn,757*lift,135*lift);
    pos.position.add(offset.applyQuaternion(orientation));
    pos.rotation.x=-.23*turn;pos.rotation.y=2.21*turn;
    pos.rotation.z+=.33*turn*Math.sin(6*age);
  };
}
