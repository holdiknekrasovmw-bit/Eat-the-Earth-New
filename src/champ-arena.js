// The bowl is built in concentric sections. Positive local Z always faces
// the table. All poses, including the photographers, can be scrubbed.
import * as T from 'three/webgpu';
import {fade,rng} from './scalar.js';
import {Surface} from './lib.js';

const tau=2*Math.PI,{sin,cos}=Math,sections=12,arc=tau/sections;
const blue=0x142038,petrol=0x186068,dark=0x211932,punch=0xb73545;
const butter=0xffe3a7,gold=0xe8a454,mint=0x66f5e7,rose=0xff6965;
const color=(c,k=1)=>new T.Color(c).multiplyScalar(k);
const levels=[
  // Radius, face height, number of rows, seat size, run, rise.
  [10.35,.28,3,1,.86,.60],
  [13.34,2.72,5,.76,.69,.518],
  [17.24,6.04,8,.56,.624,.45]
];

function batch(parent,name,geometry,material,capacity,dynamic=false){
  const mesh=new T.InstancedMesh(geometry,material,capacity);
  mesh.name=name;
  if(dynamic){
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  parent.add(mesh);
  mesh.count=0;
  return mesh;
}

// Revolved profiles share a single index buffer per finish. The scalloped
// roof and its luminous piping follow the same curve between pylons.
function building(parent){
  const enamel=new Surface(),tube=new Surface(),brass=new Surface(),haloLight=new Surface();
  const terrazzo=new Surface();
  const n=sections*24;
  function profile(surface,points,drop=0){
    for(let j=1;j<points.length;j++){
      const [r,y,c,k=1]=points[j-1],[R,Y,C=c,K=k]=points[j];
      const tint=color(c,k),end=color(C,K);
      for(let i=0;i<=n;i++){
        const a=i*tau/n,h=drop*.5*(1+cos(sections*a));
        const v=surface.vert(r*sin(a),y-h,-r*cos(a),0,0,tint);
        surface.vert(R*sin(a),Y-h,-R*cos(a),0,0,end);
        if(i)surface.quad(v-2,v-1,v+1,v);
      }
    }
  }
  function line(r,y,w,col,k=1,drop=0){
    profile(tube,[[r,y-w*.5,col,k],[r,y+w*.5,col,k]],drop);
    const spread=w*2.2;
    profile(haloLight,[[r-.02,y-spread,col,0],[r-.02,y-w*.5,col,.235],
      [r-.02,y,col,.58],[r-.02,y+w*.5,col,.235],[r-.02,y+spread,col,0]],drop);
  }
  // Polished sunburst inlay under the competitors' table. The gap between
  // the apron and the first railing is a recessed photographers' pit.
  profile(terrazzo,[[0,-.90,0x0d192b],[1.28,-.90,0x112238],[2.05,-.90,0x20454f],[2.1,-.90,0x233143],
    [4.1,-.90,0x23535e],[5.92,-.90,0x29636b],[6.2,-.90,0x1e5763],[7.99,-.90,0x143747],
    [8.30,-.90,punch],[8.47,-.93,punch],[8.5,-1.05,blue],
    [8.5,-1.69,blue],[10,-1.69,dark]]);
  for(const [r,w,c,k] of [[2,.032,gold,.82],[2.12,.012,butter,.76],[5.83,.015,gold,.88],
     [5.94,.07,gold,.87],[6.22,.034,mint,.93],[7.77,.025,gold,1],[8.04,.047,butter,1.16]]){
    profile(tube,[[r,-.897,c,k],[r+w,-.897,c,k]]);
  }
  for(let i=0;i<sections*4;i++){
    const a=tau*i/(sections*4),long=i%4===0;
    const p=(u,r,k)=>terrazzo.vert(r*sin(a+u),-.896,-r*cos(a+u),0,0,color(long?gold:petrol,k));
    terrazzo.quad(p(0,long?2.19:4.28,.56),p(.036,5.32,.81),p(0,5.74,.96),p(-.036,5.32,.56));
  }

  // Darken each riser into the feet above. Vary the balcony profiles in
  // depth so the lower lip and an illuminated soffit read from below.
  for(const [level,[r,y,rows,s,run,rise]] of levels.entries()){
    const edge=r-.53,top=y-.34*s,low=level?top-.825:-1.72;
    profile(enamel,[[edge+.11,low,blue],[edge-.06,low+.07,petrol],
      [edge-.16,low+.18,blue],[edge-.12,top-.24,level===1?punch:petrol],
      [edge-.04,top-.16,blue],[edge-.06,top,dark],[edge+.17,top,dark],
      [edge+.22,y-1.07*s,blue]]);
    profile(brass,[[edge-.09,top-.16,gold],[edge-.14,top-.08,butter],
      [edge-.11,top,gold],[edge+.07,top,gold]]);
    line(edge-.151,top-.081,.048,level===1?butter:mint,1.5);
    line(edge-.17,low+.206,.058,level===1?rose:mint,1.28);
    line(edge-.17,low+.305,.017,butter,1.28);
    if(!level){
      line(edge-.17,top-.29,.034,rose,1.15);
      line(edge-.17,top-.87,.043,butter,1.22);
    }
    const steps=[];
    for(let j=0;j<rows;j++){
      const z=r+run*(j-.5),h=y+rise*j-1.05*s;
      steps.push([z,h,0x291831],[z+run,h,0x45304a]);
    }
    const [z,h]=steps[steps.length-1];
    steps.push([z,h+1.61,0x18142b]);
    profile(enamel,steps);
  }
  profile(enamel,[[22.11,8.46,blue],[22.11,10.52,petrol],
    [21.32,10.52,dark],[21,10.61,blue],[20.59,10.86,punch],
    [20.61,11.14,punch],[20.91,11.19,gold],[21.62,11.22,blue],[22.22,11.14,blue]],.87);
  line(20.58,10.92,.107,rose,1.46,.87);
  line(20.58,11.14,.064,butter,1.76,.87);
  line(21,10.59,.054,mint,1.63,.87);
  profile(brass,[[20.57,11.32,gold],[20.57,11.42,butter]],.87);
  for(const [s,name,m] of [[enamel,'Enamel grandstand',new T.MeshStandardMaterial({metalness:.12,roughness:.44})],
    [terrazzo,'Satin stage',new T.MeshStandardMaterial({metalness:.035,roughness:.79})],
    [brass,'Championship inlays',new T.MeshStandardMaterial({metalness:.4,roughness:.33})],
    [haloLight,'Colored spill',new T.MeshBasicMaterial({transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,forceSinglePass:true})],
    [tube,'Neon piping',new T.MeshBasicMaterial()]]){
    m.side=T.DoubleSide;m.vertexColors=true;
    const mesh=s.finish(parent,m,false,s===enamel||s===terrazzo);
    mesh.name=name;
  }

  // Each aisle terminates in a winged, ringed planet. The fittings are
  // static instances, including the staggered marquee bulbs.
  const metal=new T.MeshStandardMaterial({metalness:.3,roughness:.32});
  const glow=new T.MeshBasicMaterial();
  const ellipsoid=new T.SphereGeometry(1,10,6),block=new T.BoxGeometry();
  const trim=batch(parent,'Canopy supports',block,metal,1200);
  const stripes=batch(parent,'Aisle lights',block,glow,1000);
  const bulbs=batch(parent,'Marquee lights',new T.SphereGeometry(1,10,4),glow,1300);
  const leaves=batch(parent,'Golden laurels',ellipsoid,metal,1000);
  const planet=batch(parent,'World championship',new T.SphereGeometry(1,24,16),metal,40);
  const halo=batch(parent,'Medallion',new T.TorusGeometry(1,.077,6,36),glow,40);
  const orbit=batch(parent,'Orbit',new T.TorusGeometry(1,.075,6,36),metal,40);
  const local=new T.Object3D(),root=new T.Object3D(),world=new T.Matrix4();
  function center(a,r,y){
    root.position.set(r*sin(a),y,-r*cos(a));root.rotation.y=-a;root.updateMatrix();
  }
  function place(m,c,x,y,z,w,h=w,d=w,angle=0,tilt=0){
    local.position.set(x,y,z);local.rotation.set(tilt,0,angle,'ZXY');
    local.scale.set(w,h,d);local.updateMatrix();
    const i=m.count++;
    m.setMatrixAt(i,world.multiplyMatrices(root.matrix,local.matrix));
    m.setColorAt(i,c.isColor?c:color(c));
  }
  for(let j=0;j<sections;j++){
    const a=arc*(j+.5);
    center(a,20.38,11.87);
    for(let k=-2;k<=2;k++){
      const h=3.42-.63*Math.abs(k);
      place(trim,k?petrol:punch,k*.34,.33*h-.39,-.42,.35,h,.56);
      place(stripes,k?mint:butter,k*.34,.33*h-.35,-.128,.072,h-.16,.056);
      place(bulbs,butter,k*.34,.83*h-.36,-.42,.097);
    }
    place(planet,blue,0,0,0,1.15,1.15,.29);
    place(halo,rose,0,0,.09,1.09);
    place(planet,gold,0,0,.41,.61);
    place(orbit,butter,0,0,.41,.889,.889,.889,.4,1.28);
    for(const side of [-1,1]){
      for(let k=0;k<3;k++){
        place(leaves,gold,side*(1.48-.16*k),.31-.251*k,-.39,1.61-.38*k,.16,.29,.137*side);
      }
      for(let k=0;k<6;k++){
        const u=.39+k*.247;
        place(leaves,butter,side*1.44*sin(u),-1.36*cos(u),.19,.118,.35,.12,
          side*(u-1.04));
      }
    }
    for(const [level,[r,y,rows,s,run,rise]] of levels.entries()){
      const pitch=Math.atan2(rise,run),len=rows*Math.hypot(run,rise);
      center(a,r+(rows-1)*.5*run,y+(rows-1)*.5*rise-.58*s);
      place(trim,0x342342,0,-.12,0,.71,.36,len,0,pitch);
      for(const side of [-1,1]){
        place(trim,petrol,.314*side,.091,0,.112,.122,len,0,pitch);
        place(stripes,level===1?rose:mint,.314*side,.175,0,.036,.045,len,0,pitch);
      }
      for(let k=0;k<rows;k++){
        const offset=k-(rows-1)*.5;
        for(const u of [offset-.16,offset+.34]){
          place(trim,blue,0,rise*u+.019,-run*u,.55,.14,run*.5);
          place(stripes,butter,0,rise*u+.11,-run*u+run*.24,.403,.03,.04);
        }
      }
      const radius=r-.749;
      center(a,radius,y-.34*s-.524);
      place(trim,gold,0,0,0,.548,.548,.15,Math.PI*.25);
      place(stripes,punch,0,0,.084,.409,.409,.039,Math.PI*.25);
      place(bulbs,butter,0,0,.128,.138);
      if(!level){
        for(const side of [-1,1])for(let row=0;row<3;row++)
          place(leaves,gold,side*(.585-.065*row),.11-.128*row,.053,
            .439-.078*row,.061,.046,.057*side);
      }
      for(let k=1;k<=18;k++){
        center(a+arc*k/19,radius+.018,y-.34*s-(level?.37:.57));
        if(level||k>3&&k<16)place(bulbs,color(k%2?butter:level===1?rose:mint,1.31),0,0,0,.043);
      }
    }
    for(let i=0;i<30;i++){
      const u=a+i*arc/30;
      center(u,20.94,10.73-.435*(1+cos(sections*u)));
      place(bulbs,color(butter,1.87),0,0,0,.071);
    }
  }
}

// Greys share one anatomy. The crown, chin, spacing of the orbits and
// steepness of the lids vary across the stands.
const profiles=[
  // Skull width, half-height, jaw taper, eye slope, eye depth.
  [.302,.342,.422,.47,.07],[.27,.366,.403,.57,.063],
  [.314,.312,.449,.41,.065],[.282,.334,.338,.52,.076],
  [.287,.354,.481,.43,.061]
];

// Shade each local form once before instancing it around the bowl.
function volume(s,c,x,y,z,rx,ry,rz,theta=0,res=7,rings=4,taper=0,shade){
  const shape=new T.SphereGeometry(1,res,rings),p=new T.Vector3(),n=new T.Vector3();
  const offset=s.pos.length/3,base=color(c),co=cos(theta),si=sin(theta);
  for(let i=0;i<shape.attributes.position.count;i++){
    p.fromBufferAttribute(shape.attributes.position,i);
    const width=1+taper*p.y;
    n.set(p.x/(rx*width),(p.y-taper*(1-p.y*p.y)/width)/ry,p.z/(rz*width)).normalize();
    const ink=base.clone().multiplyScalar(.81+.19*p.y);
    if(shade)shade(ink,p);
    p.set(p.x*rx*width,p.y*ry,p.z*rz*width);
    s.vert(x+p.x*co-p.y*si,y+p.y*co+p.x*si,z+p.z,0,0,
      ink,[n.x*co-n.y*si,n.y*co+n.x*si,n.z]);
  }
  for(const i of shape.index.array)s.idx.push(i+offset);
}

function forms(type,level){
  const [w,h,taper,slope,ry]=profiles[type],front=!level,far=level===2;
  const head=new Surface(),face=new Surface(),eyeY=-.019,mid=.057;
  const rx=w*.356,spacing=w*.403,depth=.242+(w-.29)*.33;
  const latitude=y=>(y-mid)/h;
  const width=u=>w*Math.sqrt(Math.max(0,1-u*u))*(1+taper*u);
  const chin=u=>-.046*u+.102*fade(-.053,-1,u);
  const radius=u=>depth*Math.sqrt(Math.max(0,1-u*u))*(1+.131*u);
  function surfaceZ(x,y){
    const u=latitude(y),v=x/Math.max(.00001,width(u));
    return chin(u)+radius(u)*Math.sqrt(Math.max(0,1-v*v));
  }
  const cols=front?26:far?9:14,rows=front?19:far?6:9;
  for(let j=0;j<=rows;j++){
    const u=-cos(Math.PI*j/rows),y=mid+h*u;
    for(let k=0;k<cols;k++){
      const a=tau*k/cols,x=width(u)*sin(a),z=chin(u)+radius(u)*cos(a);
      const dx=(Math.abs(x)-spacing)/rx,dy=(y-eyeY-slope*(Math.abs(x)-spacing))/ry;
      const forward=Math.max(0,cos(a));
      const orbit=Math.exp(-.68*(dx*dx+dy*dy))*forward;
      const temple=Math.exp(-5.4*((Math.abs(x)/w-.835)**2+((u+.057)*1.52)**2));
      const cheek=Math.exp(-28*((Math.abs(x)/w-.48)**2+(u+.521)**2))*forward;
      const rim=.34*(1-forward)**2;
      const ink=color(0xffffff,(.51+.51*fade(-1,.27,u))*(1-.71*orbit-.135*temple));
      ink.r*=1+.11*cheek;ink.g*=1+.161*rim;ink.b*=1+rim-.052*cheek;
      const n=head.vert(x,y,z,0,0,ink);
      if(j){
        const last=k?n-1:n+cols-1;
        head.quad(last-cols,n-cols,n,last);
      }
    }
  }
  for(const side of [-1,1]){
    // Small recessed nostrils either side of a low nasal ridge.
    if(!far){
      const x=side*.019,y=-.129;
      volume(head,0x382b3c,x,y,surfaceZ(x,y)+.005,.0088,.016,.008,side*.287,front?8:5,4);
    }
    const ox=spacing*side;
    function vert(dx,dy,offset,tint){
      const x=ox+dx,y=eyeY+dy+slope*dx*side;
      return face.vert(x,y,surfaceZ(x,y)+offset,0,0,tint,[0,0,1]);
    }
    // Curved, dark lenses sit against the sloping orbital bone. Two
    // narrow reflections follow the upper marquee across each cornea.
    const segments=front?22:far?8:12;
    const ring=(r,z,tint)=>{
      const offset=face.pos.length/3;
      for(let k=0;k<segments;k++){
        const a=k*tau/segments,s=sin(a),c=cos(a);
        const y=s*(.38+.62*Math.abs(s));
        const shade=color(tint);
        if(!far)shade.lerp(color(0x334656),Math.max(0,y)*.24);
        vert(rx*r*c,ry*r*y,z,shade);
      }
      return offset;
    };
    const band=(i,j)=>{
      for(let k=0;k<segments;k++)face.quad(i+k,i+(k+1)%segments,j+(k+1)%segments,j+k);
    };
    if(!far)band(ring(1.109,-.019,0x675552),ring(1.024,.011,0x15202a));
    const outer=ring(1.024,.011,0x080c12),inside=ring(.665,.039,0x04070c);
    band(outer,inside);
    const center=vert(0,0,.055,color(0x03060b));
    for(let k=0;k<segments;k++)face.tri(inside+k,inside+(k+1)%segments,center);
    if(!far){
      const n=front?9:5;
      for(let j=0;j<=n;j++){
        const t=j/n,px=-.61+.79*t,py=.365+.155*sin(t*Math.PI)-.081*side*px;
        const streak=.081*Math.max(0,sin(t*Math.PI))**.61;
        const z=.057-.031*(px*px+py*py);
        const k=vert(rx*px,ry*(py-streak),z,color(0x495e76));
        vert(rx*px,ry*(py+streak),z,color(0xa1bec5));
        if(j)face.quad(k-2,k,k+1,k-1);
      }
      if(front){
        const v=vert(rx*.42,ry*-.277,.052,color(0x4f655e));
        vert(rx*.616,ry*-.281,.042,color(0x8c7666));
        vert(rx*.538,ry*-.166,.048,color(0x8c9389));
        face.tri(v,v+1,v+2);
      }
    }
  }
  if(front)volume(head,0xf1e9dc,0,-.114,surfaceZ(0,-.114)-.009,.032,.031,.019,0,10,5);
  const lipY=mid-.69*h;
  const skull=head.geometry(),normal=skull.attributes.normal;
  // The duplicate longitude vertices meet at the same smooth crown.
  for(let i=0;i<cols;i++){
    normal.setXYZ(i,0,-1,0);
    normal.setXYZ(cols*rows+i,0,1,0);
  }
  return {head:skull,eyes:face.geometry(),eyeY,lipY,lipZ:surfaceZ(0,lipY)+.008,top:mid+h};
}

// Separate forearms keep elbows bent when waving or clapping. Lower
// tiers get individually rounded fingertips and a small opposable thumb.
function limbs(level){
  const arm=new Surface(),fore=new Surface(),front=!level,far=level===2;
  const n=front?9:far?4:5,r=front?5:3;
  volume(arm,0xffffff,0,.114,0,.057,.181,.054,0,n,r,-.19);
  volume(fore,0xffffff,0,.105,0,.047,.172,.046,0,n,r,-.106);
  volume(fore,0xf4f4ef,0,.262,.023,.061,.095,.058,.054,n,r,.086);
  if(front){
    for(let j=-1;j<=1;j++)
      volume(fore,0xfffbef,.057*j,.372+.022*(1-Math.abs(j)),.036,.022,.121,.023,-j*.29,7,4,-.069);
    volume(fore,0xf1efe5,0,.275,.075,.032,.066,.033,0,7,4);
  }
  return [arm.geometry(),fore.geometry()];
}

// Bake the contact under the chin, shoulders and cushion into their own
// surfaces. This is stable from every camera with no shadow-map pass.
function upholstery(level,seat){
  const front=!level;
  const s=new Surface();
  volume(s,0xffffff,0,0,0,1,1,1,0,front?14:level===1?8:6,front?8:level===1?5:3,seat?.13:.245,(ink,p)=>{
    const shadow=seat?Math.exp(-3.3*p.x*p.x-1.83*(p.y-.16)**2):
      Math.exp(-3.65*p.x*p.x-8.3*(p.y-.65)**2);
    const k=seat?.16+.84*fade(-.83,.53,p.y):.28+.72*fade(-.76,.18,p.y);
    ink.multiplyScalar(k*(1-.84*shadow));
    if(seat)ink.r*=1+.67*fade(.26,.89,p.y);
    else ink.b*=1+.43*fade(.53,.89,Math.abs(p.x));
  });
  if(seat&&front){
    volume(s,0xffefdc,0,-.54,.49,1.02,.36,2.1,0,11,5,0,(ink,p)=>{
      ink.multiplyScalar(.23+.56*Math.abs(p.x)+.18*p.z-.13*p.y);
    });
  }
  return s.geometry();
}

function sweater(){
  const s=new Surface();
  for(const [h,r,t] of [[-.307,.114,.018],[-.434,.202,.014],[-.478,.21,.008]]){
    for(let i=0;i<=15;i++){
      const a=tau*i/15;
      for(let j=0;j<=4;j++){
        const b=Math.PI*(j/4-.45);
        const k=s.vert((r+t*cos(b))*sin(a),h+t*sin(b)-.035*cos(a),
          (.84*r+t*cos(b))*cos(a)-.038,0,0,color(0xffedcf,.53+.36*sin(b)),
          [sin(a)*cos(b),sin(b),cos(a)*cos(b)]);
        if(i&&j)s.quad(k-6,k-1,k,k-5);
      }
    }
  }
  return s.geometry();
}

// Profiled visor, six stitched panels and a little cloth button.
function cap(){
  const s=new Surface();
  volume(s,0xffffff,0,0,0,.255,.158,.214,0,24,9,-.196,(ink,p)=>{
    const seam=Math.cos(6*Math.atan2(p.x,p.z));
    ink.multiplyScalar((seam>.994?.75:1)*(.59+.56*fade(-.43,.69,p.y)));
  });
  volume(s,0xffd9aa,0,.153,0,.036,.021,.036,0,8,4);
  volume(s,0xffedde,0,-.028,.198,.264,.026,.176,0,16,5);
  return s.geometry();
}


function spectators(parent){
  const random=rng(542378),photographer=rng(332),detail=rng(1806),seats=[],batches=[],press=[];
  const skins=[0xa4c3a5,0xc8c5a6,0xaaa8c7,0xb3bbbf,0x9bb4a4,0x92aab1,0xbfada4,
    0xadbfac,0x94a7bb,0xa7b996,0x8eb5a7,0xc6cbc2,0xacaaaf,0xabbfc9];
  const shirts=[0x376275,0xc24955,0x974768,0x409590,0x4c4570,0xc58042,0x1f5784,0x0d8f9d];
  const tissue=new T.MeshStandardMaterial({vertexColors:true,roughness:.476});
  const jersey=new T.MeshStandardMaterial({vertexColors:true,roughness:.73});
  const eye=new T.MeshBasicMaterial({vertexColors:true});
  const lips=new T.MeshBasicMaterial({color:0x201d25});
  const chair=new T.Object3D();
  const actors=(name,g,m,n)=>{
    const b=batch(parent,name,g,m,n,true);batches.push(b);return b;
  };
  const rowsByDeck=levels.map(([r,,rows,s,run])=>
    Array.from({length:rows},(_,j)=>Math.floor((arc*(r+j*run)-.87)/(.892*s))));
  const capacity=rowsByDeck.map(rows=>sections*rows.reduce((a,b)=>a+b));
  const caps=actors('Team caps',cap(),jersey,capacity[0]);
  const neck=new Surface();
  volume(neck,0xbcb6c4,0,-.261,-.047,.077,.186,.083,0,9,5,-.127);
  const necks=actors('Necks',neck.geometry(),tissue,capacity[0]+capacity[1]);
  const costume=rng(3756);
  for(const [level,[r,y,rows,s,run,rise]] of levels.entries()){
    const counts=rowsByDeck[level],total=capacity[level];
    const seatsBack=level<2?batch(parent,'Velvet seats',upholstery(level,true),jersey,total):null;
    const models=profiles.slice(0,[5,4,3][level]).map((_,type)=>{
      const {head,eyes,eyeY,lipY,lipZ,top}=forms(type,level);
      return {heads:actors('Spectators '+level+' · '+type,head,tissue,total),
        eyes:actors('Eyes',eyes,eye,total),eyeY,lipY,lipZ,top};
    });
    const [upper,lower]=limbs(level);
    const arms=actors('Upper arms',upper,tissue,total*2);
    const hands=actors('Hands in the air',lower,tissue,total*2);
    const mouths=actors('Chants',new T.CircleGeometry(1,level?8:14),lips,total);
    const bodies=actors('Team colors',upholstery(level,false),jersey,total);
    const sweaters=level===0?actors('Varsity stripes',sweater(),jersey,total):null;
    for(let j=0;j<rows;j++){
      const count=counts[j],radius=r+run*j;
      for(let i=0;i<sections;i++)for(let k=0;k<count;k++){
        const stagger=(j%2?.18:-.18)*s;
        const a=arc*i+((k+.5)/count-.5)*(arc-.96/radius)+(stagger+random.range(-.054,.054)*s)/radius;
        const size=s*random.range(.86,1.13),angle=-a+random.range(-.14,.14);
        const h=y+j*rise+random.range(-.083,.086)*s+.38*(size-s);
        const kind=random.int(0,models.length-1),{heads,eyes,eyeY,lipY,lipZ,top}=models[kind];
        const id=heads.count++;eyes.count++;
        const seat=bodies.count++;mouths.count++;arms.count+=2;
        hands.count+=2;
        const spill=.82+.15*cos(a*sections)+.14*Math.cos(a*5-.65*j);
        const kLight=[1.16,.93,.72][level]*random.range(.85,1.12)*spill*(1-.16*j/rows);
        const skin=color(random.pick(skins),kLight);
        const neckIndex=level<2?necks.count++:-1;
        if(neckIndex>=0)necks.setColorAt(neckIndex,skin);
        const shirt=color(random()<.47?shirts[i%shirts.length]:random.pick(shirts),kLight);
        heads.setColorAt(id,skin);
        const sleeves=detail()<.6?shirt:skin;
        for(let limb=2*seat;limb<=2*seat+1;limb++){
          arms.setColorAt(limb,sleeves);hands.setColorAt(limb,skin);
        }
        bodies.setColorAt(seat,shirt);
        const stripe=sweaters&&detail()<.48?sweaters.count++:-1;
        if(stripe>=0)sweaters.setColorAt(stripe,color(detail.pick([butter,mint,0xff9f67,0xfff4d8]),kLight));
        eyes.setColorAt(id,color(0xfffbf3,[.97,.785,.56][level]*(.57+.45*kLight)));
        const hat=!level&&costume()<.117?caps.count++:-1;
        if(hat>=0)caps.setColorAt(hat,color(costume.pick([0xba3747,0x247f89,0xe9ac5b,0x59537c]),kLight));
        if(level<2){
          chair.position.set((radius+.234)*sin(a),y+j*rise-.562*s,-(radius+.234)*cos(a));
          chair.rotation.y=-a;
          chair.scale.set(.427*s,.53*s,.205*s);
          chair.updateMatrix();seatsBack.setMatrixAt(seatsBack.count,chair.matrix);
          seatsBack.setColorAt(seatsBack.count++,color(level===0?0x7a2c47:0x26334e,kLight));
        }
        const spectator={x:radius*sin(a),y:h,z:-radius*cos(a),a,size,kind,lipY,lipZ,neckIndex,
          phase:random()*tau,rate:random.range(8.9,13.9),excited:random.range(.64,1.21),
          dip:Math.atan2(h-.43,radius),yaw:angle,seat,id,heads,eyes,eyeY,arms,hands,mouths,bodies,
          sweaters,stripe,hat,top,style:detail.int(0,5),side:detail()<.5?1:-1,
          width:detail.range(.895,1.095),mood:detail.range(.68,1.15),level,
          reach:random.range(.43,.87),lean:random.range(-.17,.17),delay:random()*.14};
        seats.push(spectator);
        if(photographer()<[.24,.14,.074][level])
          press.push({...spectator,period:photographer.range(1.5,3.34)});
      }
    }
  }
  // The seating plan is known now. Only upload the occupied seats.
  for(const b of batches)if(b.count!==b.instanceMatrix.count){
    b.instanceMatrix=new T.InstancedBufferAttribute(new Float32Array(b.count*16),16)
      .setUsage(T.DynamicDrawUsage);
    if(b.instanceColor)b.instanceColor=new T.InstancedBufferAttribute(b.instanceColor.array.slice(0,b.count*3),3);
  }
  const m=new T.Matrix4(),local=new T.Matrix4(),root=new T.Matrix4(),vector=new T.Vector3();
  const head=new T.Matrix4(),joint=new T.Vector3();
  const rotation=new T.Euler();
  const flashes=flashbulbs(parent,press);
  function pose(t,volume,hush,gasp){
    const time=t-hush*Math.max(0,t-34.83);
    for(let i=0;i<seats.length;i++){
      const {x,y,z,a,size,phase,rate,excited,dip,yaw,seat,id,heads,eyes,eyeY,arms,hands,mouths,bodies,
        reach,lean,delay,sweaters,stripe,hat,top,style,side:favorite,width,mood,level,kind,lipY,lipZ,neckIndex}=seats[i];
      const beat=time*rate+phase,wave=.5+.5*sin(2.6*time-4*a);
      const cheer=volume*excited*(.72+.28*wave);
      const startled=gasp*fade(41+delay,41.23+delay,t);
      const sway=.035*sin(time*2.36+phase)+cheer*.067*sin(beat*.52);
      const bounce=cheer*(.086+.128*sin(beat))+.016*sin(time*3.4+phase)-.09*hush+.129*startled;
      const rock=lean+sway-.1*startled;
      root.makeRotationFromEuler(rotation.set(dip*.44-.061*startled,yaw,rock*.55,'YXZ'));
      root.scale(vector.setScalar(size));
      root.setPosition(x+sway*size*cos(a)+startled*.062*sin(a),y+bounce*size,z+sway*size*sin(a)-startled*.062*cos(a));
      const glance=.138*sin(time*1.79+phase)*(.6+.4*cos(beat*.36))*(1-hush);
      const nod=-.084+.056*sin(time*2.4+phase)+cheer*(.084*sin(beat-.5)-.097);
      local.makeRotationFromEuler(rotation.set(dip*.56+nod-.152*startled,glance,rock*.59+.077*cheer*sin(beat*.61),'YXZ'));
      local.scale(vector.set(width,1.02-.067*width+.04*cos(phase),1)).setPosition(0,.031+.018*cos(phase),0);
      head.multiplyMatrices(root,local);
      heads.setMatrixAt(id,head);
      if(neckIndex>=0)necks.setMatrixAt(neckIndex,root);
      if(hat>=0){
        local.makeRotationFromEuler(rotation.set(-.054,lean*1.96,lean,'YXZ'));
        const fit=profiles[kind][0]/.23;
        local.scale(vector.set(fit,1.12,1.18)).setPosition(0,top*.728,-.035);
        caps.setMatrixAt(hat,m.multiplyMatrices(head,local));
      }
      const blink=fade(.086,.018,Math.abs((time+phase*1.88)%4.93-2.43))*(1-.62*volume)*(1-hush);
      const eyelid=(1+startled*.054)*(1-.876*blink)*(.963+.037*mood);
      local.makeScale(1,eyelid,1).setPosition(0,eyeY*(1-eyelid),0);
      eyes.setMatrixAt(id,m.multiplyMatrices(head,local));
      local.makeScale(.204*width,.29+.032*cheer,.168).setPosition(0,level===2?-.471:-.565,-.042);
      bodies.setMatrixAt(seat,m.multiplyMatrices(root,local));
      if(stripe>=0){
        local.makeScale(width,1,1).setPosition(0,.016*cheer,0);
        sweaters.setMatrixAt(stripe,m.multiplyMatrices(root,local));
      }
      const open=.009+.013*cheer*(1+.42*sin(beat+.68))+.013*startled-.002*hush;
      local.makeRotationX(.26).scale(vector.set(.061*mood*(1-.29*startled),open,1));
      local.setPosition(0,lipY,lipZ);
      mouths.setMatrixAt(seat,m.multiplyMatrices(head,local));
      const clap=style===2&&level!==2?volume:0;
      for(let j=0;j<2;j++){
        const side=2*j-1;
        const single=(style===1||style===4)&&side!==favorite;
        const up=Math.min(1,cheer*(single?.158:1.64))*(1-clap);
        const pump=.5+.5*sin(beat+j*1.31);
        const restDown=style===0||style===4&&side===favorite||style===1&&side!==favorite;
        const resting=1-Math.max(up,startled,clap);
        const turn=2.68-.37*reach-up*(1.45+.56*pump)+.32*clap-1.21*startled
          +resting*(restDown?.38:.135*sin(phase+j));
        const swing=up*(.375*sin(beat*.83+2*j)+.133);
        const reachOut=style===5?.5:.25;
        local.makeRotationFromEuler(rotation.set(reachOut+.29*clap,-.08*side,-side*turn,'ZXY'));
        local.scale(vector.set(1,1+.18*up,1));
        local.setPosition(.158*side*width,level===2?-.354:-.422,.026);
        arms.setMatrixAt(seat*2+j,m.multiplyMatrices(root,local));
        joint.set(0,.247,0).applyMatrix4(local);
        const low=restDown?-2.52:style===5?-1.57:-1.08;
        const rest=low+.38*sin(phase+1.37*j+time*2.53)+.53*reach;
        const foreTurn=rest*resting+swing-.87*startled-clap*(.48+.65*pump);
        const lift=reachOut+.51*(1-up)+.13*clap-.53*startled;
        local.makeRotationFromEuler(rotation.set(lift,0,-side*foreTurn,'ZXY'));
        local.scale(vector.set(1,1+.105*up-.23*startled,1));
        local.setPosition(joint);
        hands.setMatrixAt(seat*2+j,m.multiplyMatrices(root,local));
      }
    }
    for(const b of batches)b.instanceMatrix.needsUpdate=true;
    flashes(t,volume,hush);
  }
  return pose;
}

// A short, cold burst on a camera just ahead of a spectator's face.
function flashbulbs(parent,press){
  const n=64,bytes=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const d=Math.hypot(x+.5-n/2,y+.5-n/2)*2/n;
    bytes.set([215,241,255,Math.round(255*Math.min(1,1.53*Math.exp(-d*d*82)+.48*Math.exp(-d*d*6)))],4*(x+y*n));
  }
  const map=new T.DataTexture(bytes,n,n);
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  const b=batch(parent,'Press cameras',new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map,transparent:true,blending:T.AdditiveBlending,depthWrite:false}),press.length,true);
  const o=new T.Object3D();
  return (t,volume,hush)=>{
    b.count=0;b.instanceMatrix.array.fill(0);
    for(const {x,y,z,a,phase,period,size,dip} of press){
      const dt=(t+phase)%period;
      if(dt>.143||hush||volume<.1)continue;
      o.position.set(x-.475*sin(a),y+.064,z+.475*cos(a));
      o.rotation.set(dip,-a,0,'YXZ');
      o.scale.setScalar(size*2.27*(1-dt/.143)*volume);
      o.updateMatrix();b.setMatrixAt(b.count++,o.matrix);
    }
    b.visible=b.count>0;
    b.instanceMatrix.needsUpdate=true;
  };
}

// Switch each length of tubing on from left to right, then wake the row
// immediately above it. After the reveal only the marquee bulbs chase.
function lighting(parent){
  const sweep=[],marquee=parent.getObjectByName('Marquee lights');
  for(const name of ['Neon piping','Colored spill','Marquee lights','Aisle lights']){
    const mesh=parent.getObjectByName(name),instanced=mesh.isInstancedMesh;
    const p=instanced?mesh.instanceMatrix:mesh.geometry.attributes.position;
    const attr=instanced?mesh.instanceColor:mesh.geometry.attributes.color;
    const base=attr.array.slice(),n=instanced?mesh.count:p.count;
    const start=new Float32Array(n),angle=new Float32Array(n);
    attr.setUsage(T.DynamicDrawUsage);
    for(let i=0;i<n;i++){
      const index=instanced?16*i+12:i*3;
      const x=p.array[index],y=p.array[index+1],z=p.array[index+2];
      angle[i]=Math.atan2(x,-z);
      start[i]=4.85+.34*Math.max(0,y+1)/14+.235*(.5+.5*sin(angle[i]));
    }
    sweep.push({attr,base,start,angle,bulbs:mesh===marquee});
  }
  const neon=parent.getObjectByName('Neon piping').material;
  const spill=parent.getObjectByName('Colored spill').material;
  const eyes=parent.getObjectByName('Eyes').material;
  let previous;
  return (t,volume,hush,gasp)=>{
    const level=.831+.257*volume-.423*hush+.12*gasp;
    neon.color.setScalar(level);
    spill.color.setScalar(.69*level);
    marquee.material.color.setScalar((.022+.98*fade(4.96,5.37,t))*(level+.17));
    eyes.color.setScalar(.032+.86*fade(4.83,5.56,t)-.167*hush);
    const phase=t<4.85?0:t>5.55?2:1;
    for(const {attr,base,start,angle,bulbs} of sweep){
      if(!bulbs&&phase===previous&&phase!==1)continue;
      const a=attr.array;
      for(let i=0;i<start.length;i++){
        let q=.025+.975*fade(start[i],start[i]+.096,t);
        if(bulbs)q*=.65+.83*Math.pow(.5+.5*cos(12*angle[i]-t*6),3)*(1-hush);
        a[i*3]=q*base[i*3];a[i*3+1]=q*base[i*3+1];a[i*3+2]=q*base[i*3+2];
      }
      attr.needsUpdate=true;
    }
    previous=phase;
  };
}

export function arena(scene){
  const root=new T.Group();
  root.name='Universe Eating Championship · grandstand';
  scene.add(root);
  building(root);
  const crowd=spectators(root),illuminate=lighting(root);
  let poseTime;
  function animate(t){
    const volume=fade(5.16,5.60,t)*fade(11.37,10.4,t)+fade(23.66,24.07,t)*fade(34.81,34.60,t);
    const hush=fade(34.6,34.82,t);
    const gasp=fade(41,41.09,t)*fade(46.6,45.43,t);
    illuminate(t,volume,hush,gasp);
    // While the audience holds its breath the same matrices can stay on
    // the GPU. Skip only after every delayed reaction has settled.
    const at=(t>=34.83&&t<=41)||t>=46.6?34.83:t>=41.38&&t<=45.43?41.38:t;
    if(at!==poseTime){
      crowd(at,volume,hush,gasp);
      poseTime=at;
    }
  }
  animate.root=root;
  animate(0);
  return animate;
}
