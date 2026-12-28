// The two end seats at the interplanetary eating contest.
// Everything is posed from film time, including the loose bubbles and the flag.
import * as T from 'three/webgpu';
import {V,group,PI,half,TAU,Surface,fade,rng} from './lib.js';
import {neck} from './champ-neck.js';

const {sin,cos,exp,sqrt,abs}=Math, sides=[-1,1];
const cream=0xfff4d6,white=0xfffdf3,gold=0xffb734,lemon=0xffea83,
  ink=0x281934,plum=0x552260,grape=0x913586,rose=0xfd4160,peach=0xff9f8e,
  aqua=0x64e6ef,teal=0x0f537f,mango=0xffb844,
  red=0xc73046,berry=0x812444,blueberry=0x6154ca,steel=0xc3e8f0;
const pulse=(t,a,b,c,d)=>fade(a,b,t)*fade(d,c,t);

// Bake gradients, highlights, spots and decorative piping into one indexed
// mesh per moving part. The eye caps, cheeks and props can still act separately.
function workshop(){
  const parts=new Map(),spheres=new Map();
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.49,metalness:.015});
  const p=V(),n=V(),rot=new T.Euler(),q=new T.Quaternion(),color=new T.Color();
  function add(parent,g,c,x=0,y=0,z=0,w=1,h=1,d=1,ax=0,ay=0,az=0){
    let s=parts.get(parent);
    if(!s){s=new Surface();parts.set(parent,s)}
    const offset=s.pos.length/3;
    const {position,normal}=g.attributes;
    q.setFromEuler(rot.set(ax,ay,az));
    const paint=typeof c==='function';
    if(!paint)color.set(c);
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);
      if(paint)c(color,p,i);
      const shade=.935+.065*p.y;
      p.set(p.x*w,p.y*h,p.z*d).applyQuaternion(q);
      n.fromBufferAttribute(normal,i);
      n.set(n.x/w,n.y/h,n.z/d).normalize().applyQuaternion(q);
      const k=shade*(.95+.05*n.z);
      s.pos.push(x+p.x,y+p.y,z+p.z);
      s.nrm.push(n.x,n.y,n.z);
      s.rgb.push(k*color.r,k*color.g,k*color.b);
    }
    for(const j of g.index.array)s.idx.push(offset+j);
  }
  function ball(parent,c,x,y,z,w,h=w,d=w,az=0,res=12){
    if(res===12&&Math.max(w,h,d)<.028)res=8;
    if(!spheres.has(res))spheres.set(res,new T.SphereGeometry(1,res,Math.ceil(res*.65)));
    add(parent,spheres.get(res),c,x,y,z,w,h,d,0,0,az);
  }
  function tube(parent,c,r,pts,segments=16,sides=10){
    const curve=new T.CatmullRomCurve3(pts.map(a=>V(...a)));
    const sculpt=typeof r==='function';
    const g=new T.TubeGeometry(curve,segments,sculpt?1:r,sides);
    if(sculpt){
      const {position,normal}=g.attributes;
      for(let i=0;i<=segments;i++){
        const d=r(i/segments)-1;
        for(let j=0;j<=sides;j++){
          const k=i*(sides+1)+j;
          position.setXYZ(k,position.getX(k)+d*normal.getX(k),position.getY(k)+d*normal.getY(k),position.getZ(k)+d*normal.getZ(k));
        }
      }
      g.computeVertexNormals();
    }
    add(parent,g,c);
  }
  function rim(parent,c,r,t,y,arc=TAU,turn=0){
    add(parent,new T.TorusGeometry(r,t,8,Math.ceil(56*arc/TAU),arc),c,0,y,0,1,1,1,half,0,turn);
  }
  function finish(){
    for(const [node,s] of parts){
      const m=s.finish(node,mat);
      m.name=node.name;
      m.geometry.deleteAttribute('uv');
    }
    parts.clear();
  }
  return {add,ball,tube,rim,finish};
}

const bell=(x,w)=>exp(-((x/w)**2));
const hue=c=>new T.Color(c);
function panel(cols,rows,sample){
  const g=new T.PlaneGeometry(1,1,cols,rows),p=g.attributes.position;
  for(let i=0;i<p.count;i++)p.setXYZ(i,...sample(p.getX(i)+.5,p.getY(i)+.5));
  g.computeVertexNormals();
  return g;
}

// The same species in two builds, with a high frontal dome tapering
// down to a very slight jaw. The eyes and lips share this facial surface.
const tones=[
  [0x899158,0xe7df9a,0x85704d,0xbbbe7e],
  [0x637eac,0xc4e1ef,0x645e80,0x9fbfd7]
];
const headY=left=>left?.071:.081;
const headH=left=>left?.552:.646;
function contour(left,y){
  const t=(y-headY(left))/headH(left);
  const r=left?.564+.102*t-.068*bell(y+.261,.148):.44+.115*t-.066*bell(y+.299,.18);
  return sqrt(Math.max(0,1-t*t))*r;
}
function faceZ(left,x,y){
  const t=(y-headY(left))/headH(left),u=x/Math.max(.001,contour(left,y));
  const socket=bell(abs(x)-(left?.231:.172),left?.162:.137)*bell(y,.155);
  const cheek=bell(abs(x)-(left?.284:.218),.14)*bell(y+.188,.112);
  const ridge=bell(x,.053)*bell(y+.117,.123);
  return sqrt(Math.max(0,(1-u*u)*(1-t*t)))*((left?.447:.392)-.067*socket+.046*cheek+.025*ridge);
}
function facialPoint(left,x,y,depth=0){return [x,y,faceZ(left,x,y)+depth]}

// One bead trickles along the temple. The second is flung free with
// the belch or the last desperate shake of the white flag.
function perspiration({ball},head,left){
  const drops=[];
  for(let i=0;i<2;i++){
    const drop=group(head,0,0,0,0,'Cold sweat');
    ball(drop,0x62dfec,0,0,0,.023,.034,.014,0,15);
    ball(drop,0x7bedff,0,.023,0,.013,.027,.009,0,13);
    ball(drop,white,-.007,.007,.014,.006,.011,.003,-.31);
    drops.push(drop);
  }
  return t=>{
    for(let j=0;j<2;j++){
      const d=drops[j],s=sides[j],start=left?(j?11.08:10.09):(j?14.36:15.27);
      const duration=left?(j?1.194:1.58):(j?2.427:1.238);
      const u=(t-start)/duration;
      d.visible=u>.001&&u<.999;
      if(!d.visible){
        d.position.set(0,0,0);
        d.scale.setScalar(.001);
        d.rotation.z=0;
        continue;
      }
      const trail=u*u,release=fade(.752,.983,u);
      const x=s*(left?.436-.085*trail:.367-.072*trail);
      const y=left?.287-.438*trail:.357-.453*trail;
      const point=facialPoint(left,x,y,.011);
      d.position.set(point[0]+s*.13*release,point[1]-.151*release,point[2]+.088*release);
      const size=pulse(u,0,.217,.934,1)*(j?1:.78);
      d.scale.set(size,size*(.725+.92*trail),size);
      d.rotation.z=s*(.243-.748*release);
    }
  };
}

function skin({add,tube},head,left){
  const surf=panel(112,72,(u,v)=>{
    const a=TAU*(u-.5),h=sin((v-.5)*PI);
    const y=headY(left)+headH(left)*h,x=sin(a)*contour(left,y);
    const z=cos(a)>=0?faceZ(left,x,y):cos(a)*.49*sqrt(Math.max(0,1-h*h));
    return [x,y,z];
  });
  const [base,light,shadow]=tones[+left].map(hue);
  const cheek=hue(left?0xbb9cad:0xd8a471),random=rng(left?7:99);
  add(head,surf,(c,{x,y,z})=>{
    const f=fade(.014,.25,z),w=abs(x);
    const dx=(w-(left?.232:.179))/(left?.222:.183);
    const socket=bell(dx,1)*bell(y-.081*dx,.135);
    const grain=.034*sin(34*x+sin(y*27))*cos(y*48+z*34)+.037*(random()-.5);
    c.copy(base).lerp(light,.28+.51*f+.181*y)
      .lerp(cheek,.36*f*bell(w-(left?.313:.211),.138)*bell(y+.167,.067))
      .lerp(shadow,.854*f*socket)
      .lerp(shadow,.29*f*bell(y+.319,.063)*bell(x,.119))
      .multiplyScalar((.94+.145*y+grain)*(1-.26*fade(-.26,-.536,y)));
  });
  for(const s of sides){
    // Paired slits on the bridge. No projecting nose or ears.
    const y=left?-.168:-.186;
    tube(head,left?0x343955:0x554638,t=>.0016+.0068*sin(PI*t)**.68,
      [[s*.014,y+.017],[s*.017,y],[s*.026,y-.014]].map(([x,h])=>facialPoint(left,x,h,.002)),10,7);
  }
}

// Secondary motion is driven by the clock to stay in sync after a seek.
const jawWeight=y=>fade(-.211,-.462,y);
function flexFace(head,left){
  let p,n,weights,base,normal,normalDelta,last=0;
  return amount=>{
    if(amount===last)return;
    if(!p){
      const g=head.children.find(o=>o.isMesh).geometry;
      p=g.attributes.position;
      p.setUsage(T.DynamicDrawUsage);
      base=p.array.slice();
      weights=new Float32Array(base.length);
      for(let i=0;i<base.length;i+=3){
        const x=base[i],y=base[i+1],z=base[i+2];
        if(left){
          const k=bell(abs(x)-.286,.225)*bell(y+.208,.181)*fade(-.261,.234,z)*fade(.075,.206,abs(x));
          weights[i]=Math.sign(x)*.114*k;
          weights[i+1]=(y+.193)*.261*k;
          weights[i+2]=.106*k*fade(-.087,-.208,y);
        }else{
          const k=jawWeight(y);
          weights[i]=.026*k;
          weights[i+1]=-.046*k;
          weights[i+2]=.022*k;
        }
      }
      g.computeBoundingSphere();g.boundingSphere.radius+=.214;
      // Interpolate the two sets of normals along with the cheek volume.
      n=g.attributes.normal;
      n.setUsage(T.DynamicDrawUsage);
      normal=n.array.slice();
      normalDelta=new Float32Array(base.length);
      for(let i=0;i<base.length;i++)p.array[i]=base[i]+weights[i];
      g.computeVertexNormals();
      for(let i=0;i<base.length;i++)normalDelta[i]=n.array[i]-normal[i];
    }
    for(let i=0;i<base.length;i++){
      p.array[i]=base[i]+amount*weights[i];
      n.array[i]=normal[i]+amount*normalDelta[i];
    }
    p.needsUpdate=n.needsUpdate=true;last=amount;
  };
}

// A tiny cut-face atlas generated once per flavor. The irregular jam
// boundaries, open air pockets and darker piece of crust stay put on seeks.
function sponge(planet,left,start,span){
  const width=160,height=320,pixels=new Uint8Array(width*height*4);
  const random=rng(left?828:622),s=new Surface(),c=new T.Color();
  const jam=hue(left?0xda2e38:0x632278),cut=hue(left?0xff7047:0x9955ed);
  const cake=hue(0xffbf69),brown=hue(0x9d4219),filling=hue(0xfff4cd);
  const hueShift=hue(left?0xf96b1f:0xbc4394);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const u=(i+.5)/width,v=(j+.5)/height*2-1,index=4*(j*width+i);
    const a=Math.atan2(v,u),h=Math.hypot(u,v);
    const r=h+.006*sin(23*a+h*6)+.004*sin(51*a)+.012*(random()-.5);
    const sponge=r>.31&&r<.532||r>.632&&r<.862;
    const grain=random(),voids=sponge?grain<.12?.46:grain<.32?.235:0:0;
    c.copy(filling);
    if(sponge){
      const t=(r>.632?(r-.632)/.23:(r-.31)/.222);
      c.copy(cake).lerp(brown,.56*(2*t-1)**6+.25*random());
    }else if(r<.243||r>.544&&r<.602){
      c.copy(jam).lerp(hueShift,.7*bell(r,.185)+.23*random());
    }else if(r>.933)c.copy(cut).lerp(jam,.58*fade(.943,1,r));
    c.multiplyScalar((.88+.23*grain-voids)*(1-.3*bell(u,.084))*(1-.16*fade(-.17,-1,v)));
    c.convertLinearToSRGB();
    pixels[index]=Math.min(255,c.r*255);pixels[index+1]=Math.min(255,c.g*255);
    pixels[index+2]=Math.min(255,c.b*255);pixels[index+3]=255;
  }
  const map=new T.DataTexture(pixels,width,height);
  map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  const columns=48,rows=14;
  for(const end of [0,1]){
    const turn=start+span*end-PI*(1-end);
    for(let j=0;j<=rows;j++)for(let k=0;k<=columns;k++){
      const angle=(end?half:-half)+PI*k/columns,r=j/rows;
      const x=r*cos(angle),y=r*sin(angle);
      const relief=.0031*(bell(r-.574,.04)+bell(r,.211))+.0008*random()*fade(0,.15,r);
      const n=s.vert(.314*x*cos(turn)+sin(turn)*relief,.314*y,-.314*x*sin(turn)+cos(turn)*relief,
        abs(x)*.996+.002,y*.498+.5);
      if(j&&k)s.quad(n-columns-2,n-1,n,n-columns-1);
    }
  }
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.82});
  s.finish(planet,mat).name='Piped jam and vanilla sponge';
}

function placeSetting({add,ball,tube,rim},scene,side){
  const left=side<0,r=rng(left?310:600),plate=group(scene,side*3.6,0,0,0,'Porcelain and planet cake');
  const glaze=left?0xf76449:0x8653e0,syrup=left?0xe24032:0x6239a5;
  const profile=[[0,.005],[.35,.005],[.44,.025],[.59,.055],[.612,.084],[.604,.105],[.585,.111],[.465,.066],[.38,.056],[0,.056]];
  add(plate,new T.LatheGeometry(profile.map(a=>new T.Vector2(...a)),64),cream);
  rim(plate,gold,.597,.012,.107);
  rim(plate,left?teal:grape,.558,.008,.103);
  rim(plate,gold,.45,.005,.068);
  ball(plate,syrup,0,.061,0,.365,.013,.30,0,40);
  const planet=group(plate,0,.324,-.035,left?-.19:.23,'Cake with a missing wedge');
  planet.scale.y=.84;
  planet.rotation.z=left?-.16:.16;
  const radius=.314,start=PI*.73,span=PI*1.43;
  const stripes=left?[mango,glaze,peach,rose,mango,glaze,peach,gold,glaze]:[grape,glaze,blueberry,0x8fa8ff,glaze,grape,blueberry,glaze,0xa37eef];
  let theta=0;
  for(let i=0;i<stripes.length;i++){
    const next=PI*[.18,.25,.325,.365,.53,.603,.715,.78,1][i];
    const shell=new T.SphereGeometry(radius,60,5,start,span,theta,next-theta);
    const pos=shell.attributes.position;
    for(let j=0;j<pos.count;j++){
      const phi=start+span*(j%61)/60,th=theta+(next-theta)*(j/61|0)/5;
      const wave=sin(th)*(.021*sin(phi*6+th*4)+.011*cos(phi*11-th*13));
      const t=th+wave,rr=radius+.0027*sin(PI*(j/61|0)/5);
      pos.setXYZ(j,-rr*sin(t)*cos(phi),rr*cos(t),rr*sin(t)*sin(phi));
    }
    shell.computeVertexNormals();
    add(planet,shell,(c,p,k)=>c.set(stripes[i]).multiplyScalar(.95+.14*sin(PI*(k/61|0)/5)+.035*sin(k*48)));
    theta=next;
  }
  sponge(planet,left,start,span);
  const sprinkles=rng(left?571:942);
  for(let i=0;i<39;i++){
    const a=start+span*sprinkles(),t=sprinkles.range(.21,2.16),rad=.316*sin(t);
    const x=-rad*cos(a),y=.316*cos(t),z=rad*sin(a);
    ball(planet,sprinkles.pick([cream,gold,rose,lemon]),x,y,z,.005,.009,.005,sprinkles()*PI,8);
  }
  // A whipped rosette and a bright maraschino cherry on the pole.
  const swirl=[];
  const rosette=group(planet,.015*side,-.012,-.026);
  rosette.rotation.z=left?-.624:.425;
  for(let i=0;i<=24;i++){
    const t=i/24,a=4*PI*t,r=.066*(1-t);
    swirl.push([r*sin(a),.308+.072*t,r*cos(a)-.047]);
  }
  tube(rosette,cream,t=>.034-.017*t,swirl,56,10);
  ball(rosette,rose,.014,.388,-.064,.052,.05,.052,0,18);
  ball(rosette,white,-.006,.413,-.023,.009,.006,.005);
  tube(rosette,teal,.005,[[.018,.417,-.062],[.013,.459,-.05],[.042,.487,-.041]],12);
  // A ring of broken spun sugar, a candied moon and its cherry stem.
  const orbit=group(planet,0,0,0,0,'Broken sugar rings');
  orbit.rotation.x=.16;
  const caramel=hue(0xc95925);
  for(const [rad,thick,arc,az] of [[.411,.023,4.88,2.31],[.459,.009,4.75,2.37]]){
    const wafer=new T.TorusGeometry(rad,thick,9,84,arc);
    add(orbit,wafer,(c,p,i)=>{
      const edge=Math.min(i%85,84-i%85);
      c.set(rad<.43?gold:lemon).lerp(caramel,edge<3?.49:.12+.09*sin(i*2.2)).multiplyScalar(.86+.33*fade(-thick,thick,p.z));
    },0,0,0,1,1,1,half,0,az);
    for(const a of [az,az+arc]){
      const x=rad*cos(a),z=rad*sin(a);
      ball(orbit,0xcc7334,x,0,z,thick,thick,thick,0,8);
      for(let j=0;j<6;j++)ball(orbit,cream,x+.8*thick*sin(j*1.1),thick*.54*cos(j*1.1),z+thick*.6*sin(j*2.1),thick*.48,undefined,undefined,0,8);
    }
  }
  ball(orbit,cream,-.355,.006,-.217,.058);
  ball(orbit,rose,-.355,.021,-.213,.05);
  ball(plate,cream,-side*.303,.111,.215,.091,.062,.08);
  ball(plate,rose,-side*.305,.174,.222,.065);
  tube(plate,teal,.007,[[-side*.31,.225,.22],[-side*.32,.26,.21],[-side*.383,.283,.21]]);
  for(let i=0;i<33;i++){
    const a=r.range(0,PI),rad=r.range(.326,.475);
    const x=cos(a)*rad,z=sin(a)*rad;
    ball(plate,r.pick([cream,rose,0xe39b46,glaze,lemon]),x,.073,z,r.range(.009,.03),.014,.013,a,8);
  }
  for(let i=0;i<7;i++){
    const x=r.range(-.68,.68);
    ball(plate,r.pick([0xd99249,cream,glaze]),x,.014,r.range(.61,.77),.021,.014,.017,0,8);
  }
}

// A single curved lens with an upswept outer corner, rather than an
// eyeball and moving pupil. The dark cornea catches the arena's strips.
function eye({add},head,left,side){
  const lens=group(head,0,0,0,0,'Oblique eye');
  const center=left?.231:.177,width=left?.191:.149,height=left?.136:.124;
  const baseline=q=>(left?.008:.018)+(left?.075:.09)*q+.014*q*q;
  const shape=(q,h,relief)=>{
    const edge=Math.max(0,1-q*q),x=side*(center+width*q);
    const y=baseline(q)+h*height*edge**.754;
    return facialPoint(left,x,y,.009+relief*edge);
  };
  const cols=46,rows=27;
  const dark=hue(0x07091b),horizon=hue(left?0x294570:0x374449),light=hue(0xa6dcf6),warm=hue(0xffbb6d);
  add(lens,panel(cols,rows,(u,v)=>shape(side*(2*u-1),2*v-1,.059*4*v*(1-v))),(c,p,i)=>{
    const x=(i%(cols+1))/cols*2-1,y=1-2*Math.floor(i/(cols+1))/rows;
    const arch=y+.26*x*x+.11*x;
    const band=bell(arch-.57,.064)*fade(.9,.49,abs(x+.14));
    const strip=bell(arch+.702,.066)*fade(.85,.16,abs(x-.24));
    const glint=bell(x+.41,.188)*bell(arch-.454,.086);
    c.copy(dark).lerp(horizon,.53*fade(.05,.92,abs(y))+.27*bell(arch-.473,.221))
      .lerp(light,.258*band+.809*glint).lerp(warm,.163*strip);
  });
  const tone=tones[+left],mark=hue(tone[2]),skin=hue(tone[3]),edge=hue(0x181220);
  for(const sign of sides){
    add(lens,panel(46,10,(u,v)=>{
      const q=side*(2*u-1),t=sign>0?v:1-v;
      return shape(q,sign*(.942+t*(sign>0?.375:.163)),(sign>0?.018:.008)*sin(t*PI)+.009);
    }),(c,p,i)=>{
      const t=sign<0?Math.floor(i/47)/10:1-Math.floor(i/47)/10;
      c.copy(edge).lerp(mark,fade(.043,.38,t)).lerp(skin,.93*fade(.28,.85,t));
    });
  }
  // Unlike a scaled plane, the blink keeps both tapered corners on the face.
  let g,base,closed,curve,last=-1;
  return amount=>{
    if(amount===last)return;
    if(!g){
      g=lens.children[0].geometry;
      g.attributes.position.setUsage(T.DynamicDrawUsage);
      base=g.attributes.position.array.slice();closed=new Float32Array(base.length);
      curve=new Float32Array(base.length/3);
      for(let i=0;i<base.length;i+=3){
        const x=base[i],q=(side*x-center)/width;
        const y=baseline(q)+.019*(1-q*q)+.025*(base[i+1]-baseline(q));
        closed[i]=x;closed[i+1]=y;closed[i+2]=faceZ(left,x,y)+.007;
        curve[i/3]=faceZ(left,x,(y+base[i+1])*.5)-.5*(faceZ(left,x,y)+faceZ(left,x,base[i+1]));
      }
    }
    const p=g.attributes.position;
    const bend=4*amount*(1-amount);
    for(let i=0;i<base.length;i+=3){
      p.array[i+1]=closed[i+1]+amount*(base[i+1]-closed[i+1]);
      p.array[i+2]=closed[i+2]+amount*(base[i+2]-closed[i+2])+bend*curve[i/3];
    }
    p.needsUpdate=true;last=amount;
  };
}

// The nearly expressionless slit just barely opens for the belch.
function mouth({add},head,left){
  const lips=group(head,0,0,0,0,'Small mouth');
  const y0=left?-.271:-.292;
  const rings=[[0,.008,0x251625],[.94,.009,0x2a1426],[1,.012,0x431e2d],
    [1.09,.014,left?0x725467:0x795443],[1.24,.012,left?0xa88191:0xc79973],[1.41,.001,left?0x94aec4:0xc6b37c]];
  add(lips,panel(44,5,(u,v)=>{
    const [r,z]=rings[Math.round(v*5)],a=-u*TAU;
    return [cos(a)*r,.091*sin(a)*r,z];
  }),(c,p,i)=>c.set(rings[5-Math.floor(i/45)][2]));
  let base,g;
  return (w,h,gape)=>{
    if(!g){
      g=lips.children[0].geometry;
      g.attributes.position.setUsage(T.DynamicDrawUsage);
      g.attributes.normal.setUsage(T.DynamicDrawUsage);
      base=g.attributes.position.array.slice();
      g.boundingSphere=new T.Sphere(V(0,y0,.32),.31);
    }
    const p=g.attributes.position;
    for(let i=0;i<base.length;i+=3){
      const x=base[i]*w,y=y0+base[i+1]*h-.008*base[i]*base[i]+.003*base[i],k=gape*jawWeight(y);
      p.array[i]=x+.026*k;p.array[i+1]=y-.046*k;
      p.array[i+2]=faceZ(left,x,y)+base[i+2]+.022*k;
    }
    p.needsUpdate=true;g.computeVertexNormals();
  };
}

function costume({ball,tube,add},root,left){
  const coat=left?0x196385:plum,stripe=left?0x36a6b4:grape;
  const torso=group(root,0,.12,0,0,'Swollen waistcoat');
  const trim=hue(stripe),cloth=hue(coat),silk=hue(left?0xfff0d2:0xb02c75);
  const clothTint=(c,p)=>c.copy(cloth).lerp(trim,.78*fade(.05,.74,p.z)).multiplyScalar(1-.31*fade(.26,.88,p.y));
  ball(torso,clothTint,0,.067,-.025,.585,.575,.455,0,34);
  ball(torso,clothTint,0,.036,.052,.537,.511,.437,0,32);
  const frontZ=(x,y)=>.11+.403*sqrt(Math.max(0,1-(x/.393)**2-((y-.136)/.435)**2));
  ball(torso,(c,p)=>c.copy(silk).multiplyScalar((.97+.045*cos(p.x*56))*(1-.53*fade(.23,.62,p.y))),
    0,.136,.11,.393,.435,.403,0,48);
  for(const s of sides){
    const hem=[[s*.298,.393,.239],[s*.397,.205,.34],[s*.39,.042,.342],[s*.34,-.16,.292]];
    tube(torso,coat,.022,hem);
    tube(torso,gold,.011,hem.map(([x,y,z])=>[x,y,z+.017]));
    for(let j=0;j<17;j++){
      const x=s*.267,y=.316-.022*j;
      ball(torso,left?0xd5a367:0xff9762,x,y,frontZ(x,y)+.004,.0026,.006,.003,0,6);
    }
    if(left){
      // Folded silk with a pinched center and piping on both edges.
      const bow=panel(19,24,(u,v)=>{
        const t=s<0?1-u:u,q=TAU*(v-.5);
        const cap=sqrt(1-fade(.79,1,t));
        const a=(.038+.073*sin(t*1.866))*cap;
        return [s*(.018+.211*t-.012*t*t*cap*cos(q)),.373+.027*t+a*sin(q),
          .454+.048*cap*cos(q)-.021*t-.021*bell(sin(q),.22)*(1-t)];
      });
      add(torso,bow,(c,p)=>c.set(rose).multiplyScalar(.66+.56*fade(.437,.484,p.z)));
      tube(torso,peach,.004,[[s*.04,.406,.46],[s*.113,.463,.454],[s*.201,.488,.429]]);
    }else{
      tube(torso,gold,.009,[[0,.235,.501],[s*.116,.227,.495],[s*.21,.264,.435]]);
      tube(torso,gold,.009,[[0,.141,.506],[s*.116,.124,.499],[s*.225,.146,.438]]);
      for(let i=0;i<3;i++){
        ball(torso,gold,s*.145,.214-i*.101,.48,.029,.029,.024);
        ball(torso,lemon,s*.145-.009,.225-i*.101,.501,.009);
      }
      ball(torso,cream,s*.103,.345,.461,.128,.059,.033,.52*s);
    }
    ball(root,coat,s*.24,-.50,0,.157,.325,.159);
    ball(root,ink,s*.255,-.79,.093,.198,.109,.294);
    ball(root,stripe,s*.255,-.746,.104,.187,.10,.277);
    ball(root,cream,s*.255,-.762,.291,.166,.073,.114);
  }
  ball(torso,red,0,.375,.469,.074,.073,.055,0,18);
  ball(torso,gold,0,.375,.494,.067,.067,.045,0,20);
  add(torso,new T.TorusGeometry(.059,.006,8,28),lemon,0,.375,.515);
  ball(torso,lemon,-.018,.398,.533,.018);
  if(left){
    for(const s of sides){
      const points=[];
      for(let i=0;i<8;i++){
        const y=.314-i*.071;points.push([s*.036,y,frontZ(.036,y)]);
      }
      tube(torso,0xe1ba91,.004,points);
    }
    for(let i=0;i<3;i++){
      const y=.217-.114*i,z=frontZ(0,y);
      ball(torso,0xc27231,0,y,z,.029,.029,.017);
      ball(torso,gold,0,y+.003,z+.011,.023,.023,.012);
      ball(torso,cream,-.007,y+.01,z+.021,.005);
    }
  }else{
    ball(torso,teal,0,.375,.519,.046,.045,.027);
    ball(torso,aqua,-.009,.391,.546,.011);
  }
  for(let i=0;i<5;i++)ball(torso,left?rose:blueberry,.103+i*.021,.20-.042*i,.506-i*.004,.011+.004*(i%3),.022,.008,-i);
  // The front of the collar follows the shirt instead of cutting
  // through it where the waistcoat billows out beneath the chin.
  const collar=[];
  for(let j=-6;j<=6;j++){
    const x=.047*j,y=.422+.052*(x/.286)**2;
    collar.push([x,y,Math.max(.16,frontZ(x,y)+.012)]);
  }
  tube(torso,left?cream:plum,.042,collar,28,12);
  tube(torso,gold,.013,collar.map(([x,y,z])=>[x,y+.009,z+.033]),28,9);
  tube(torso,lemon,.004,collar.map(([x,y,z])=>[x,y+.016,z+.044]),28,6);
  // Close the collar around the nape, following the rounded shoulders.
  const band=[];
  for(let j=0;j<=32;j++){
    const a=j*TAU/32,x=.166*sin(a),z=.052+.15*cos(a);
    const y=.067+.575*sqrt(1-(x/.585)**2-((z+.025)/.455)**2);
    band.push([x,y+.004,z]);
  }
  tube(torso,left?cream:plum,.032,band,48,10);
  tube(torso,gold,.007,band.map(([x,y,z])=>[x,y+.031,z]),48,7);
  return torso;
}

function arms({ball,tube,add},body,left,s){
  const color=tones[+left][3];
  const hand=group(body,s*.655,.148,.512,0,left?'Abandoned fork':'White flag');
  const light=hue(tones[+left][1]),dark=hue(tones[+left][0]),base=hue(color);
  const armTone=(c,p)=>c.copy(base).lerp(light,.32*fade(.215,.489,p.z)).lerp(dark,.59*fade(.294,.073,p.z));
  const profile=t=>.076+.046*bell(t-.527,.248)+.016*bell(t-.16,.13)-.011*bell(t-.94,.07);
  const shoulder=V(s*.522,.237,.079),elbow=V(),pole=V(),direction=V(),up=V(0,1,0);
  const upper=group(body),lower=group(body);
  for(const part of [upper,lower]){
    const skin=(c,p)=>c.copy(base).lerp(light,part===lower?.24:.05).lerp(dark,.18*fade(.05,-.09,p.z));
    tube(part,skin,t=>profile(.5*t+(part===upper?0:.5)),[[0,0,0],[0,.16,0],[0,.32,0]],16,18);
  }
  ball(lower,color,0,0,0,.12,.115,.12,0,20);
  function align(node,a,b){
    node.position.copy(a);direction.subVectors(b,a);
    node.scale.y=direction.length()/.32;
    node.quaternion.setFromUnitVectors(up,direction.normalize());
  }
  // The wrist leads. Bend the elbow out and down as the diner lifts
  // the utensil, keeping both ends of the sleeve attached throughout.
  function solve(){
    direction.subVectors(hand.position,shoulder);
    const span=direction.length();direction.normalize();
    pole.set(s,-.82,-.46);
    pole.addScaledVector(direction,-pole.dot(direction)).normalize();
    elbow.copy(shoulder).lerp(hand.position,.5).addScaledVector(pole,sqrt(Math.max(0,.32**2-span*span*.25)));
    align(upper,shoulder,elbow);align(lower,elbow,hand.position);
  }
  tube(body,armTone,profile,[[-s*.389,.306,.019],[-s*.618,.145,.128],[-s*.57,.045,.37],[-s*.338,.08,.467]],34,20);
  for(const d of sides){
    const shoulder=group(body,d*.522,.237,.079,0,'Cuffed sleeve');
    shoulder.rotation.z=d*.78;
    const shirt=left?0x158793:grape;
    ball(shoulder,shirt,0,.017,0,.162,.169,.167,0,22);
    for(const [y,r,c] of [[-.064,.148,gold],[-.084,.137,left?cream:plum]]){
      add(shoulder,new T.TorusGeometry(r,.012,7,24),c,0,y,0,1,1,1,half);
    }
  }
  const paw=(c,p)=>c.copy(base).lerp(light,.33+.38*p.z).multiplyScalar(.95+.09*p.y);
  ball(body,paw,-s*.329,.085,.47,.139,.112,.088,0,20);
  ball(hand,paw,0,0,0,.126,.118,.099,0,20);
  for(let i=-1;i<=1;i++){
    const y=.081+.062*i,dy=i*.012,x=-s*(.154+.032*abs(i));
    const skin=(c,p)=>c.copy(base).lerp(light,fade(.443,.56,p.z)*.8);
    tube(body,skin,t=>.04-.011*t,[[-s*.351,y,.487],[-s*.288,y+.008,.537],[-s*.222,y+dy,.526],[x,y+dy,.505]],14,12);
    ball(body,paw,x,y+dy,.505,.029,.029,.03);
    ball(body,left?0xd7eefb:0xf6e9b1,x-s*.021,y+dy+.008,.534,.018,.014,.004,.21*i);
    tube(hand,(c,p)=>c.copy(base).lerp(light,.68*fade(.029,.101,p.z)),t=>.038-.007*t,
      [[s*.085,.059*i,.014],[s*.071,.061*i,.083],[-s*.01,.064*i,.115],[-s*.061,.063*i,.096]],14,12);
    ball(hand,paw,-s*.061,.063*i,.096,.031,.032,.032);
  }
  ball(body,paw,-s*.272,.155,.506,.093,.046,.044,-.31*s);
  ball(hand,paw,-s*.073,.041,.11,.052,.077,.046,-s*.69);
  ball(hand,left?0xd7eefb:0xf6e9b1,-s*.054,.063,.154,.025,.029,.005,-s*.69);
  if(left){
    ball(hand,teal,0,.01,.054,.046,.206,.029);
    add(hand,new T.CylinderGeometry(.016,.021,.329,16),steel,0,.311,.054);
    for(const y of [.152,.193,.359])add(hand,new T.TorusGeometry(.031,.008,8,20),gold,0,y,.054,1,1,1,half);
    const polished=hue(steel),reflection=hue(0x7895ac);
    const silver=(c,p)=>c.copy(polished).lerp(reflection,.39+.35*sin(81*p.x+11*p.y));
    add(hand,panel(28,9,(u,v)=>{
      const a=u*TAU,r=.021+.083*fade(0,.96,v);
      return [r*sin(a),.329+.153*v,.054+.017*cos(a)-.013*sin(PI*v)];
    }),silver);
    for(let j=-1.5;j<=1.5;j++){
      const x=.056*j;
      tube(hand,silver,t=>.017-.012*t*t,[[x,.43,.054],[x,.517,.047],[x,.62,.072],[x,.681,.078]],16,10);
    }
    const cherry=group(body,0,0,0,0,'Last mouthful');
    ball(cherry,cream,0,-.021,-.006,.084,.054,.053,0,18);
    ball(cherry,rose,0,.026,0,.05,undefined,undefined,0,18);
    ball(cherry,white,-.019,.049,.04,.009,.006,.004);
    for(let j=0;j<5;j++)ball(cherry,j%2?gold:berry,-.045+j*.024,-.028+.015*sin(j),.044,.01,.004,.004,j,8);
    return {hand,cherry,solve};
  }else{
    add(hand,new T.CylinderGeometry(.014,.014,1.012,12),gold,0,.351,.047);
    ball(hand,lemon,0,.859,.047,.035);
    const fabric=group(hand,0,.667,.047,0,'White napkin');
    const fold=(u,v)=>{
      const x=.387*u,y=.267*(v-.5),corner=bell(Math.min(v,1-v),.035);
      return [x-.01*corner*u**24,y-.112*x+.019*sin(17*x)-.015*u*u*v,
        .044*sin(20*x+y*4)*(.47+.53*u)+.007*sin(35*y+6*u)*u+.004*corner];
    };
    const cloth=panel(42,26,fold);
    const violet=hue(0xb4b8de),linen=hue(white);
    add(fabric,cloth,(c,p,i)=>{
      const j=i/43|0,k=i%43;
      const border=Math.min(j,26-j,k,42-k);
      c.copy(linen).lerp(violet,border===1?.55:.21*fade(.031,-.043,p.z));
    });
    for(let v=0;v<=1;v++){
      const pts=Array.from({length:13},(_,i)=>fold(i/12,v));
      tube(fabric,cream,.0032,pts,26,6);
    }
    tube(fabric,cream,.0032,[fold(1,0),fold(1,.33),fold(1,.66),fold(1,1)]);
    for(let i=0;i<2;i++){
      const y=.541+i*.249;
      add(hand,new T.TorusGeometry(.021,.006,7,18),lemon,0,y,.047,1,1,1,half);
    }
    for(const y of [.541,.79])ball(hand,rose,0,y,.047,.023);
    return {hand,fabric,solve};
  }
}

// Move the hem and the field together. A travelling fold starts at
// the pole and reaches the trailing edge just after each wrist flick.
function napkinWave(fabric){
  let rest,g;
  return (t,signal)=>{
    if(!g){
      g=fabric.children[0].geometry;
      rest=g.attributes.position.array.slice();
      g.attributes.position.setUsage(T.DynamicDrawUsage);
      g.attributes.normal.setUsage(T.DynamicDrawUsage);
    }
    const p=g.attributes.position;
    for(let i=0;i<rest.length;i+=3){
      const u=rest[i]/.387,lag=13*t-5.3*u;
      p.array[i]=rest[i]-.022*u*u*(1+sin(lag))*signal;
      p.array[i+1]=rest[i+1]+u*(.028*signal*cos(lag)-.068*(1-signal)*u);
      p.array[i+2]=rest[i+2]+u*(.011+.052*signal)*sin(lag+3*rest[i+1]);
    }
    p.needsUpdate=true;g.computeVertexNormals();
  };
}

function fizz({ball,add},root){
  const bubbles=[];
  const pale=hue(0xfffbda),cool=hue(0x81eaff),pink=hue(0xff94d9);
  for(let i=0;i<7;i++){
    const b=group(root,0,0,0,0,'Burp');
    const shell=new T.TorusGeometry(.958,.047,6,38);
    add(b,shell,(c,p)=>c.copy(cool).lerp(pink,fade(-.39,.96,p.x)).lerp(pale,.9*fade(.17,.96,p.y)));
    add(b,new T.TorusGeometry(.877,.024,5,17,.83),white,0,0,.124,1,1,1,0,0,4.98);
    ball(b,white,-.49,.54,.18,.25,.105,.095,.54);
    ball(b,white,-.71,.26,.18,.08);
    bubbles.push(b);
  }
  return t=>bubbles.forEach((b,i)=>{
    const u=(t-12-.071*i)/.88;
    b.visible=u>.001&&u<.999;
    if(!b.visible){b.position.set(0,0,0);b.scale.setScalar(.001);return}
    b.position.set(.08+u*(.76+.37*sin(i*4)),1.198+u*(.39+.34*cos(i)),.55+u*.64);
    b.scale.setScalar((i?.061+.021*sin(i):.122)*pulse(u,0,.28,.85,1));
  });
}

function contestant(kit,scene,s){
  const left=s<0;
  const root=group(scene,s*3.6,0,-1.43,0,left?'Blue diner':'Sage diner');
  const body=costume(kit,root,left),{hand,fabric,cherry,solve}=arms(kit,body,left,s);
  const wave=fabric&&napkinWave(fabric);
  const inv=new T.Matrix4(),target=V(),tip=V(),launch=V(),spin=new T.Quaternion();
  const release=11.98,land=12.94;
  const head=group(root,0,1.02,.01,0,'Stuffed');
  const follow=neck(head,tones[+left][3],left?.115:.091,V(0,.49,.055),V(0,left?-.262:-.306,-.15),body);
  skin(kit,head,left);
  const eyes=sides.map(side=>eye(kit,head,left,side));
  const flex=flexFace(head,left);
  const lips=mouth(kit,head,left),bubbles=left?fizz(kit,root):null;
  const sweat=perspiration(kit,head,left);
  function pose(t){
    const breathe=sin(t*3.36+s),puff=left?pulse(t,10.84,11.74,11.94,12.23):0;
    const burp=left?pulse(t,11.93,12.11,12.60,13.13):0;
    const slump=left?pulse(t,12.92,13.50,14.31,15.4):pulse(t,15.43,16.16,18.2,19);
    const encore=left?0:pulse(t,30.16,30.88,31.32,32.07);
    const signal=left?0:pulse(t,15.24,16.04,17.86,18.74)+encore;
    const tryBite=left?pulse(t,10.53,11.32,release,12.26):0;
    const surprise=pulse(t,41,41.23,42.23,43.8);
    const pop=pulse(t,41.012,41.18,41.22,41.54);
    const look=fade(39.4,40.92,t);
    const blink=pulse((t+(left?.672:3.19))%3.54,.49,.557,.6,.73);
    const peek=left?0:pulse(t,16.34,16.52,16.98,17.32);
    const choke=left?pulse(t,11.16,11.57,11.932,12.02):0;
    const strain=left?0:pulse(t,14.94,15.53,16.07,16.33);
    const shiver=left?0:pulse(t,15.85,16.18,16.96,17.72);
    const twitch=left?0:pulse(t,14.74,14.78,14.89,14.97)+pulse(t,15.48,15.54,15.68,15.77)+pulse(t,16.47,16.52,16.73,16.81);
    const shake=sin(45*t)*shiver+sin(33*t)*choke;
    const snapback=left?pulse(t,12.074,12.209,12.299,13.064)*sin((t-12.074)*26):0;
    const gape=left?0:.041-.178*strain+.131*shake+.651*signal+.218*peek+.498*surprise;
    const settle=left?pulse(t,13.288,13.478,13.53,14.203)*sin((t-13.288)*25):0;
    // Lower the shoulders with the sigh. A slumped diner still needs
    // room between the tip of the jaw and the collar or bow tie.
    body.position.y=.017-.051*slump;
    body.scale.set((left?1.077:.789)+.062*puff+.014*breathe,(left?.97:1.09)+.033*breathe+.093*pop,1+.064*puff);
    body.rotation.z=(left?-.052:.085)-.031*slump+.013*shake;
    head.position.x=left?-.031+.019*shake:.044+.044*slump+.008*shake;
    head.position.y=(left?1.204:1.367)+.019*breathe+.117*burp-(left?.115:.067)*slump+.162*pop+.04*surprise-.027*choke+.012*shake;
    head.position.z=(left?.162:.188)+.216*slump-.072*burp-.055*surprise;
    head.rotation.set(.024+.211*slump-.388*burp-.081*surprise+.09*strain,-s*(.09+.68*look)+.043*sin(t*2.1)+.267*peek,
      (left?-.094:.085)+s*(.243*slump-.161*burp)+.037*breathe+.025*shake-.135*strain);
    head.scale.set(1+.064*puff,1-.046*puff+.058*burp+.057*pop,1);
    head.position.x-=.097*tryBite;
    head.position.z+=.149*tryBite;
    head.rotation.y-=.28*tryBite+.36*encore;
    head.rotation.x+=.088*tryBite-.23*bell(t-12.69,.21)+.15*bell(t-land-.08,.112);
    follow();
    if(left)lips(.102-.057*puff-.046*burp-.032*surprise,.078+.026*breathe+.665*burp+.046*slump+.294*surprise+.36*pulse(t,10.95,11.22,11.51,11.76),0);
    else lips(.078+.006*shake,.062+.052*strain+.043*slump+.156*surprise+.04*shake,gape);
    for(let i=0;i<eyes.length;i++){
      const close=left?.854+.095*i-.19*slump-.152*choke+.123*burp:
        .964-.14*slump-.237*strain+.081*peek-.272*twitch*(i?.421:1);
      const lid=Math.max(blink*(1-.88*surprise),left?pulse(t,12.88,12.94,13.04,13.18):.95*pulse(t,31.21,31.41,31.98,32.32));
      eyes[i](Math.min(1,close+.2*surprise)*(1-lid));
    }
    flex(left?puff+.251*snapback+.124*settle:gape);
    if(left){
      const kick=pulse(t,release,12.21,12.34,13.16),wind=bell(t-10.54,.19);
      hand.rotation.set(.074+.062*breathe-.47*tryBite-.24*kick,.082*shake,
        .26+.75*slump-1.36*tryBite+.41*kick+.34*snapback-.41*pop+.19*wind,'ZXY');
      hand.position.set(-.655-.106*kick-.04*wind,.148+.23*kick+.05*snapback-.06*wind-.072*slump,.512+.045*kick);
      inv.copy(body.matrix).invert();
      target.set(0,-.271,faceZ(true,0,-.271)+.09).applyMatrix4(head.matrix).applyMatrix4(inv);
      tip.set(-.03,.624,.065).applyQuaternion(hand.quaternion);
      hand.position.lerp(target.sub(tip),tryBite);
      hand.position.y+=.12*sin(PI*tryBite);
      if(t<=release){
        cherry.position.copy(hand.position).add(tip);
        cherry.quaternion.copy(hand.quaternion);
      }else{
        // At the belch, the uneaten cherry leaves the fork. Evaluate the
        // arc in seat space so a skipped frame never changes its landing.
        const u=fade(release,land,t),a=Math.min(1,(t-release)/(land-release));
        target.set(...facialPoint(true,-.051,.47,.047)).applyMatrix4(head.matrix);
        cherry.position.copy(launch).lerp(target,u);
        cherry.position.y+=2.54*a*(1-a);
        cherry.position.z+=.32*sin(PI*a);
        cherry.position.applyMatrix4(inv);
        cherry.rotation.set(0,0,TAU*a,'ZXY');
        cherry.quaternion.multiply(spin);
        const squash=bell(t-land-.042,.055);
        cherry.scale.set(1+.32*squash,1-.4*squash,1);
      }
      if(t<=release)cherry.scale.setScalar(1);
    }else{
      const flutter=pulse(t,15.99,16.19,16.67,17.32),snap=bell(t-16.13,.14);
      hand.position.set(.654+.076*signal+.036*shake,.106+.286*signal+.084*snap+.027*shake+.16*surprise,.514+.08*signal);
      hand.rotation.set(.094+.082*breathe-.186*signal,0,-1.26+1.115*signal+.18*signal*sin(9*t)+.872*surprise+.06*shake+.22*snap);
      fabric.rotation.y=signal*.13*sin(t*9.2)+flutter*.29*sin(t*24);
      fabric.rotation.x=flutter*.091*sin(21*t);
      wave(t,signal);
    }
    solve();
    sweat(t);
    bubbles?.(t);
  }
  let primed=false;
  return t=>{
    if(left&&!primed){
      pose(release);launch.copy(cherry.position).applyMatrix4(body.matrix);
      spin.copy(cherry.quaternion);primed=true;
    }
    pose(t);
  };
}

export function rivals(scene){
  const kit=workshop();
  const seats=sides.map(s=>{
    placeSetting(kit,scene,s);
    return contestant(kit,scene,s);
  });
  kit.finish();
  function animate(t){for(const pose of seats)pose(t)}
  animate(0);
  return animate;
}
