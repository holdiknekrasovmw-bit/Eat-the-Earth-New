import {Matrix3,Matrix4,Quaternion} from 'three/webgpu';
import {V,clamp,fade} from './lib.js';
import {spongeOf} from './portions.js';

// Everything here is in metres at the hand. Even at the planetary end of
// the game the same tool meets the same kind of sponge at the same scale.
// Columns are crust resistance, compressibility and adhesion of the crumb.
const mixByFilling={
  velvet:[.98,1.05,1.10], cocoa:[1.16,.84,.78], matcha:[.94,1.13,.96],
  birthday:[.99,1.06,.86], lemon:[1.03,.96,1.04], berry:[.89,1.18,1.19],
  blueberry:[1.01,.97,1.05], forest:[1.08,.92,1.12], mint:[1.12,.91,.93],
  caramel:[1.21,.89,1.29], roll:[1.13,.83,.77], vanilla:[.95,1.09,.90]
};

// Angle the wrist into the working edge. Each tool starts with a
// different pitch, rolls through a different arc and levers about its heel.
// Distances describe only the roll off the surface, not the arm's reach.
const heads={
  //         entry  cant   bank   heel   pry    roll   rake   bearing
  dessert: [ .294,  .097, -.107, .033, .248, -.213, .014, .94 ],
  mint:    [ .125, -.355,  .199, .019, .093,  .283, .022, .74 ],
  cherry:  [ .287, -.111,  .031, .034, .222, -.086, .023, .93 ],
  honey:   [ .167,  .183, -.118, .047, .171, -.184, .017, .92 ],
  plum:    [ .234,  .071,  .079, .048, .168, -.194, .012, 1.03 ],
  tongs:   [ .112,  .064, -.142, .024, .098, -.121, .008, .91 ],
  scoop:   [ .136,  .097,  .058, .055, .175,  .103, .021, 1.11 ],
  tide:    [ .254,  .124, -.092, .058, .241, -.138, .028, 1.18 ],
  ember:   [ .179, -.061,  .053, .071, .203, -.124, .024, 1.27 ],
  melon:   [ .256, -.117,  .104, .022, .255,  .504, .018, .97 ],
  pizza:   [ .131,  .016, -.013, .05,  .115, -.038, .046, .82 ],
  icecream:[ .346,  .156,  .066, .048, .331, -.373, .034, 1.26 ],
  whisk:   [ .155, -.061,  .098, .044, .154,  .481, .019, 1.11 ],
  star:    [ .186,  .016, -.043, .048, .163, -.082, .005, 1.22 ],
  golden:  [ .326,  .083, -.074, .065, .297, -.317, .028, 1.41 ]
};

export function response(id,key,exposed=false){
  const [entry,cant,bank,heel,pry,roll,rake,bearing]=heads[id]||heads.dessert;
  const [skin,soft,tack]=mixByFilling[spongeOf(key)]||mixByFilling.vanilla;
  const resistance=skin*(exposed?.64:1);
  return {id,entry,cant,bank,heel,pry,roll,rake,bearing,resistance,soft,tack,exposed,
    force:0,dent:0,speed:0,depth:0,punctured:false,broken:false,tearAge:0,
    traction:0,torn:0,load:0,bend:0,rate:0,recoil:0,offset:0,twist:0};
}

// The wrist is driven forward first. Firm icing resists more of the
// initial movement. Once the points break through they move more freely.
// Keep the final embed exact so a saved cut and a live one share a grip.
export function insertion(j,u,firm){
  if(u<=0||u>=1)return clamp(u,0,1);
  const v=fade(0,1,u);
  const preload=.76*u*(1-u)**3;
  const resist=(.134*j.resistance+.032*j.bearing)*(firm?.77:1);
  return clamp(v+preload-resist*fade(.03,.36,u)*(1-fade(.37,.77,u)),0,1);
}

// Driven by measured penetration after joint limits, including grazing
// contacts. A yielding coating relieves the load. The foam continues to
// compress even after puncture. Faster tools use the same stroke clock.
export function push(j,depth,coverage,dt,firm){
  const d=Math.max(0,depth);
  const hit=clamp(d/(.0038*j.resistance),0,1);
  const support=clamp(.37+.63*coverage,.35,1);
  const cutting=fade(.0017,.019,d);
  const coat=hit*(1-fade(.003*j.resistance,.009*j.resistance,d));
  const drive=Math.max(0,(d-j.depth)/Math.max(.004,dt));
  const speed=clamp(drive/.15,0,1.4);
  const load=(.81*coat+.65*cutting+.16*speed*hit)*j.resistance*support*j.bearing;
  j.force=clamp(load*(firm?1.14:1),0,1.35);
  const limit=(.0064+.0019*j.bearing)*j.soft*(firm?1.14:1);
  const target=Math.min(.70*d,limit)*(.42+.58*support);
  // Semi-implicit spring with a unilateral upper bound. The visible
  // dimple can never sink farther than the actual driving metal.
  const bound=Math.min(limit,.78*d);
  j.dent=Math.min(j.dent,bound);
  for(let left=Math.min(.09,dt);left>0;){
    const h=Math.min(1/300,left);
    j.speed+=(target-j.dent)*5600*h;
    j.speed*=Math.exp(-76*h);
    j.dent=clamp(j.dent+j.speed*h,0,bound);left-=h;
  }
  j.depth=d;j.impact=Math.max(j.impact||0,j.force);
  if(d>.0038*j.resistance)j.punctured=true;
}

// A tiny compliant grip between the drive (the arm) and the load (the
// tines). Intact bonds pull the fork back toward the hole. Their release
// lets the stored deflection accelerate the wrist, then settle under load.
// Integrate at a bounded step, independent of rendering frame rate.
export function pullBack(j,dt,age,still){
  const drive=(j.traction*j.tack+.28*j.force*(1-fade(0,.057,age)))*j.bearing;
  const load=clamp(drive,0,1.5);
  j.load=load;
  const target=load*.0094;
  let peak=0;
  for(let left=Math.min(.089,dt);left>0;){
    const h=Math.min(left,1/300);
    j.rate+=(target-j.bend)*2450*h;
    j.rate*=Math.exp(-32*h);
    peak=Math.max(peak,-j.rate);
    j.bend=clamp(j.bend+h*j.rate,-.004,.014);
    left-=h;
  }
  // A release can occur entirely between two phone display frames.
  j.recoil=clamp(peak,0,.28);
  const contact=(1-fade(.17,.34,age))*(still?.29:1);
  j.offset=j.bend*contact;
  j.twist=j.offset*7.6;
}

// The patch radius is known during the reach. Actual displacement still
// depends on the moving metal and is measured at the instant of contact.
export const printSize=radius=>clamp(.963*radius,.026,.076);
// Tangent plane where each individual strip of metal enters the cake.
// Sample from tip to heel along the bent steel, including moving jaws.
// A strip that hasn't reached the face yet cannot leave a mark.
export function printField(){
  const sites=Array.from({length:4},()=>V()),strength=new Float32Array(4);
  const normal=V(),across=V(),along=V(),peak=V(),axis=V(),a=V(),c=V();
  let size=0,amount=0,drag=0,squeeze=0,groove=0,broad=false;
  function measure(tracks,handle,center,n,depth,dt,b,unit=false){
    const j=b.reaction;
    normal.copy(n);
    across.set(1,0,0).applyQuaternion(handle.quaternion).projectOnPlane(normal);
    if(across.lengthSq()<.00001)across.set(0,1,0).applyQuaternion(handle.quaternion).projectOnPlane(normal);
    across.normalize();
    along.crossVectors(normal,across).normalize();
    let load=0;
    peak.setScalar(0);
    for(const [k,path] of tracks.entries()){
      let d=-Infinity,last=0;
      const site=sites[k];
      for(let i=path.length-1;i>=0;i--){
        a.copy(path[i]).applyQuaternion(handle.quaternion).add(handle.position).sub(center);
        const p=-a.dot(normal);
        if(i<path.length-1&&p<0&&last>=0){
          site.lerpVectors(c,a,last/(last-p));
          break;
        }
        if(p>d){d=p;site.copy(a)}
        c.copy(a);last=p;
      }
      site.projectOnPlane(normal);
      strength[k]=fade(-.0002,.0039,d);
      peak.addScaledVector(site,strength[k]);load+=strength[k];
    }
    if(!unit)push(j,depth,load*.25,dt,b.firm);
    size=printSize(b.radius);
    peak.multiplyScalar(1/Math.max(.1,load)).clampLength(0,.47*size);
    amount=unit?1:j.dent;
    broad=!['dessert','plum','golden','tongs'].includes(j.id);
    groove=j.id==='plum'?.0054:broad?.008:.0036;
    squeeze=j.id==='tongs'?.52:0;
    drag=(j.id==='mint'?-1:j.id==='scoop'?.48:.094)*amount;
    axis.copy(peak).multiplyScalar(.59);
  }
  // p is relative to the aim in hand units. Return the displacement,
  // a local indentation with a displaced rim and a directional smear.
  function offset(p,out){
    out.setScalar(0);
    const len2=p.lengthSq(),area=size*size;
    if(!amount||len2>area*1.255)return 0;
    const d=p.dot(normal),z=d/size;
    const weight=(1-fade(.14,1.25,len2/area))*(1-fade(.018,.748,z*z));
    if(!weight)return 0;
    const x=(p.x-axis.x)*across.x+(p.y-axis.y)*across.y+(p.z-axis.z)*across.z;
    const y=(p.x-axis.x)*along.x+(p.y-axis.y)*along.y+(p.z-axis.z)*along.z;
    const r2=(x*x*(broad?.64:1)+y*y)/area;
    const core=1-fade(0,.391,r2);
    const ridge=fade(.026,.281,r2)*(1-fade(.281,.711,r2));
    let detail=0;
    const groove2=groove*groove;
    for(let k=0;k<4;k++){
      if(!strength[k])continue;
      const v=Math.max(0,p.distanceToSquared(sites[k])-d*d);
      if(v<groove2*3.3)detail=Math.max(detail,strength[k]*(1-fade(.01,3.3,v/groove2)));
    }
    const press=weight*(.76*core+.417*detail-.23*ridge);
    const side=weight*core;
    out.copy(normal).multiplyScalar(-amount*press)
      .addScaledVector(across,side*(drag-clamp(x/size,-.58,.58)*amount*squeeze))
      .addScaledVector(along,-side*.211*amount);
    return press;
  }
  return {sites,strength,normal,across,measure,offset,get size(){return size},get dent(){return amount}};
}

// For a given contact pose all three displacement terms are linear
// in the spring depth. Measure the geometry at unit depth in advance.
// The live spring still runs every frame, including the release frame.
export function predictPrint(pose,tracks){
  const {print,id,radius}=pose;
  if(!print)return null;
  const pin=V().fromArray(pose.seat),center=V().fromArray(print.center);
  const position=V().fromArray(print.position),quaternion=new Quaternion().fromArray(print.rotation);
  const field=printField();
  field.measure(tracks,{position,quaternion},center,V().fromArray(print.normal),0,0,{radius,reaction:{id}},true);
  const frame=new Matrix4().compose(position.sub(center),quaternion.multiply(new Quaternion().fromArray(pose.rotation)),
    V().fromArray(pose.scale));
  // Only absorb roundoff in world-to-hand conversions. A slide to
  // recover a thin crust or even one deflected tine invalidates the fit.
  function matches(seat,live,current,tool){
    return tool===id&&pin.distanceToSquared(seat)<1e-24&&field.size===current.size&&
      frame.elements.every((x,i)=>Math.abs(x-live.elements[i])<1e-12)&&
      field.normal.distanceToSquared(current.normal)<1e-24&&field.across.distanceToSquared(current.across)<1e-24&&
      field.sites.every((p,i)=>field.strength[i]===current.strength[i]&&p.distanceToSquared(current.sites[i])<1e-24);
  }
  return {pin,frame,field,matches};
}

// Use double precision for the unit field so the final dent is rounded
// only once, at the same point as the direct solve on a moving target.
export function samplePrint(rest,pin,frame,field,taper,unit=false){
  const out=unit?new Float64Array(rest.length):new Float32Array(rest.length);
  const back=new Matrix3().setFromMatrix4(frame).invert(),pos=V(),disp=V();
  for(let i=0;i<rest.length;i+=3){
    pos.fromArray(rest,i).sub(pin).applyMatrix4(frame);
    field.offset(pos,disp);
    if(taper)disp.multiplyScalar(taper[i/3]);
    disp.applyMatrix3(back);
    out[i]=disp.x;out[i+1]=disp.y;out[i+2]=disp.z;
  }
  return out;
}
export function resolvePrint(rest,pin,frame,field,taper,prepared){
  if(!prepared)return samplePrint(rest,pin,frame,field,taper);
  const result=new Float32Array(rest.length),depth=field.dent;
  for(let i=0;i<result.length;i++)result[i]=prepared[i]*depth;
  return result;
}
