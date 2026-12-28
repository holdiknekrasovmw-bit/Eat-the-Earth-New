import * as T from 'three/webgpu';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';
import {V,clamp,fade,TAU,Surface,tex} from './lib.js';

// Sculpt a right hand around the stem of the fork. Each digit bends
// through three joints. A small blend at each joint closes the skin.
export function handGeometry(size=118){
  const span=310,step=span/size,cx=28,cy=-277,cz=0;
  const field=new MarchingCubes(size,undefined,false,false,86000);
  const data=field.field;
  data.fill(-55);field.isolation=0;
  function section(a,b,smooth){
    const [x,y,z,r]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z,dr=b[3]-r;
    const den=1/(dx*dx+dy*dy+dz*dz+.0001),margin=Math.max(r,b[3])+smooth+3*step;
    const l=[cx,cy,cz].map((m,i)=>Math.max(0,Math.floor(size*.5+(Math.min(a[i],b[i])-margin-m)/step)));
    const h=[cx,cy,cz].map((m,i)=>Math.min(size,Math.ceil(size*.5+(Math.max(a[i],b[i])+margin-m)/step)));
    for(let k=l[2];k<h[2];k++)for(let j=l[1];j<h[1];j++)for(let i=l[0];i<h[0];i++){
      const X=(i-size*.5)*step+cx-x,Y=(j-size*.5)*step+cy-y,Z=(k-size*.5)*step+cz-z;
      const t=clamp((X*dx+Y*dy+Z*dz)*den,0,1);
      const d=r+t*dr-Math.sqrt((X-t*dx)**2+(Y-t*dy)**2+(Z-t*dz)**2);
      const idx=i+size*(j+size*k),old=data[idx];
      const soft=Math.max(0,smooth-Math.abs(old-d));
      data[idx]=Math.max(old,d)+soft*soft/(4*smooth);
    }
  }
  function finger(s,...path){for(let i=1;i<path.length;i++)section(path[i-1],path[i],s)}
  // Shape the wrist, palm heel and two pads separately. A hollow behind
  // the handle keeps the last three fingers curled under its weight.
  finger(12,[30,-359,-13,32.15],[31,-350,-12,36.5],[47,-317,-6,36.9],[56,-283,-2,34],[59,-252,-1,31]);
  finger(10,[60,-332,-14,25],[73,-288,-10,26],[69,-250,-12,22]);
  finger(9,[38,-331,-19,25],[25,-303,-24,20],[22,-277,-23,16]);
  finger(8,[61,-306,6,25],[54,-264,9,25],[47,-236,5,20]);
  finger(7,[44,-301,12,23],[29,-278,14,21],[20,-251,6,16]);
  // A pinch just below the collar, with the index supporting the back
  // of the stem and the middle finger cradling its underside.
  finger(5.1,[65,-246,5,20.7],[58,-222,3,17],[44,-195,-4,15.45],
    [37,-188,-8,15.45],[20,-176,-15,13.55],[11,-174,-15.6,13.4],[-6,-177,-14.05,12.62]);
  finger(4.3,[72,-247,-10,19],[53,-236,-23,16.1],[34,-224,-27,15.8],
    [8,-215,-22,14.15],[-12,-214,-15,13.25],[-19,-215,-4,12.44],[-19,-216,7,11.95]);
  finger(4.1,[73,-270,-17,18.4],[43,-261,-34,14.77],[13,-248,-27,14.8],
    [-10,-244,-18,13.45],[-22,-243,-6,12.93],[-22,-245,4,11.6],[-18.2,-249,13.7,10.62]);
  finger(4.3,[65,-296,-16,17.5],[34,-296,-29,13.87],[12,-286,-26,13.35],
    [-10,-278,-18,11.94],[-21,-276,-7,11.62],[-21,-276,4,10.35],[-17.45,-278,12.67,9.77]);
  // A slightly flattened thumb pad, raised knuckle and full thenar fold.
  finger(9,[46,-310,13,27],[28,-283,26,24.65],[9,-254,28,20.6],
    [-1.3,-229,24.6,17.1],[-5.25,-210.6,25.5,15.47],[-5.82,-199,25.6,14.6],
    [-5,-185,24.8,14.28],[-2,-177,23.54,12.6]);
  finger(5,[11,-265,28,14],[4,-237,33,10.8],[.7,-219,34,7]);
  field.update();
  // Sample the finished surface, including the blend where the fingers
  // meet. Steep changes just above a vertex indicate a sheltered crease.
  function sample(x,y,z){
    const a=(x-cx)/step+size*.5,b=(y-cy)/step+size*.5,c=(z-cz)/step+size*.5;
    const i=Math.floor(a),j=Math.floor(b),k=Math.floor(c);
    if(i<0||j<0||k<0||i>=size-1||j>=size-1||k>=size-1)return -55;
    const t=a-i,u=b-j,w=c-k,s=size*size;
    const n=i+j*size+k*s;
    const row=h=>data[h]*(1-t)+data[h+1]*t;
    return (row(n)*(1-u)+row(n+size)*u)*(1-w)+(row(n+s)*(1-u)+row(n+s+size)*u)*w;
  }
  // Use an indexed skin. Shared vertices keep the folds closed when
  // the grip tightens. Model large palm shadows and the fine creases in
  // different scales so a knuckle reads from the eating distance.
  const g=new T.BufferGeometry(),positions=[],normals=[],colors=[],indices=[],seen=new Map();
  const point=V(),normal=V(),side=V(),across=V(),axis=V(0,1,0);
  const bell=x=>Math.exp(-x*x);
  const crease=(d,s=1.3)=>bell(d/s)+.45*bell((d+3.95)/1.2);
  const knuckles=[[42,-195,-5,18],[7,-174,-20,17],[39,-225,-28,22],[6,-216,-24,16],
    [-19,-214,3,14],[40,-259,-33,20],[9,-248,-25,18],[-20,-244,-6,14],
    [35,-293,-28,18],[-19,-276,-6,13],[-3,-209,36,18],[2,-183,21,19],[75,-250,-13,18]];
  for(let i=0;i<field.count;i++){
    point.fromArray(field.positionArray,i*3).multiplyScalar(span*.5);
    point.x+=cx;point.y+=cy;point.z+=cz;
    const {x,y,z}=point;
    const hash=Math.round((x+124)*256)*1e10+Math.round((y+448)*256)*1e5+Math.round((z+180)*256);
    if(seen.has(hash)){indices.push(seen.get(hash));continue}
    const n=positions.length/3;
    indices.push(n);seen.set(hash,n);
    normal.fromArray(field.normalArray,i*3).normalize();
    side.crossVectors(normal,axis);
    if(side.lengthSq()<.002)side.set(1,0,0);else side.normalize();
    across.crossVectors(normal,side);
    let ao=0;
    // A short hemisphere probe against the sculpt, with longer rays in
    // the gaps. This occlusion stays attached as the utensil rolls over.
    for(const d of [12,26]){
      const u=d*.49;
      for(const v of [side,across]){
        for(const t of [-d,d]){
          const depth=sample(x+normal.x*u+v.x*t,y+normal.y*u+v.y*t,z+normal.z*u+v.z*t);
          ao+=fade(-u-.4,u*.84,depth);
        }
      }
    }
    ao=1-.64*ao/8;
    const near=Math.hypot(x+1.4,(z-2.1)*1.16);
    const stem=(.58+.42*fade(7,27,near));
    const pad=fade(-27,-12,x)*fade(13,4,x)*fade(27,38,z);
    const saddle=fade(4,19,x)*fade(40,24,x)*fade(20,3,z);
    const inside=fade(20,10,x)*fade(-223,-212,y)*fade(-159,-169,y)*fade(10,-7,z);
    let folds=pad*(.165*crease(y+209-.194*x+.0031*x*x,1.75)+.057*crease(y+231+.19*x,1.84));
    folds+=inside*.118*crease(x-11.7+.068*(y+176),1.34);
    folds+=saddle*.081*crease(y+247+(x-28)*.48+(z-6)*.23,1.37);
    const back=fade(-10,-25,z);
    for(const [yy,xx,u] of [[-222,27,.38],[-255,24,.33],[-289,26,.25]]){
      const zone=bell((y-yy-u*(xx-x)) / 12);
      folds+=.126*back*zone*crease(x-xx-(y-yy)*u+.006*(y-yy)**2,1.34);
      folds+=.133*fade(-10,-28,x)*bell((y-yy-6)/10)*crease(z+6-.14*(y-yy),1.46);
    }
    const wrist=fade(-312,-343,y);
    folds+=.104*wrist*crease(y+347+(x-27)*.118,1.8);
    let flush=0;
    for(const [X,Y,Z,r] of knuckles)flush=Math.max(flush,Math.exp(-((X-x)**2+(Y-y)**2+(Z-z)**2)/(r*r)));
    const texture=.008*Math.sin(x*.38+z*.21)*Math.cos(.44*y)+.005*Math.sin(y*1.13-.9*x+1.41*z);
    const occ=ao*stem*(.54+.46*fade(-358,-332,y))*(1-folds);
    const tip=fade(-294,-202,y);
    const l=occ*(.979+texture+.039*normal.z);
    colors.push(l*(1+.071*flush),l*(1-.066*tip-.163*flush),l*(1-.071*tip-.133*flush));
    point.addScaledVector(normal,-folds*3.23+.28*flush);
    positions.push(...point.toArray());normals.push(...normal.toArray());
  }
  for(const [key,arr] of [['position',positions],['normal',normals],['color',colors]])
    g.setAttribute(key,new T.Float32BufferAttribute(arr,3));
  g.setIndex(indices);
  // Fit each nail to its finger pad. A warm nail bed, an understated
  // cuticle, then a thin pale free edge following the fingertip.
  const nails=new Surface();
  function plate(c,forward,out,w,h,tint=1){
    const start=V(...c),up=V(...forward).normalize(),face=V(...out).normalize();
    const right=V().crossVectors(up,face).normalize();
    up.crossVectors(face,right).normalize();
    const N=36,basis=nails.pos.length/3;
    function patch(a,b,r){
      const u=a*(.95+.05*b),v=b+.031*a*a;
      const p=start.clone().addScaledVector(right,w*u).addScaledVector(up,h*v);
      let lo=1,hi=23;
      for(let i=0;i<13;i++){
        const f=(lo+hi)*.5;
        if(sample(p.x+face.x*f,p.y+face.y*f,p.z+face.z*f)>0)lo=f;else hi=f;
      }
      const scatter=.57*(1-r*r);
      p.addScaledVector(face,hi+.19+scatter);
      const light=tint*(.858+.108*fade(-1,-.71,b))*(1-.107*fade(.85,1,r));
      const free=fade(.746,.896,b+.124*a*a);
      const base=.071*bell((b+.854+.205*a*a)*8);
      return nails.vert(p.x,p.y,p.z,a,b,new T.Color(light*(1+base+.084*free),
        light*(.914+base+.28*free),light*(.924+base+.249*free)));
    }
    patch(0,0,0);
    for(let j=1;j<=11;j++)for(let i=0;i<N;i++){
      const a=i/N*TAU,r=j/11;
      const shape=t=>Math.sign(t)*Math.pow(Math.abs(t),.8);
      const k=patch(shape(Math.cos(a))*r,shape(Math.sin(a))*r,r),q=i===N-1?k-N+1:k+1;
      if(j===1)nails.tri(basis,k,q);
      else nails.quad(k-N,k,q,q-N);
    }
  }
  plate([-4.7,-186.8,24.8],[.1,1,0],[.037,.065,1],9.34,11.77);
  plate([.7,-176,-14],[-1,-.09,0],[.013,.34,-1],8.38,10.18,.92);
  plate([-18.6,-215,1],[-.13,-.035,1],[-1,.18,.14],7.51,9.17,.924);
  plate([-21,-245,6],[.19,-.13,1],[-1,.063,.19],7.08,8.61,.87);
  plate([-20,-277,6],[.18,-.1,1],[-1,.116,.245],6.34,7.21,.887);
  field.geometry.dispose();
  return {surface:g,nail:nails.geometry()};
}
// Fitted sleeve. Distances follow the solved elbow and wrist. The cuff
// pivots on the wrist independently of the orientation of the utensil.
export const wristPoint=V(31,-352,-12);
export const gripScale=.698;
const wristDirection=V(-.33,-1,-.13).normalize();
// Fit the first-person palm heel to the same slightly flattened
// wrist section as the bare arm. A shallow overlap joins the meshes
// under matching surface normals, even at maximum flexion.
function fitHeel(surface){
  const {position,normal,color}=surface.attributes;
  const q=new T.Quaternion().setFromUnitVectors(V(0,-1,0),wristDirection);
  const inv=q.clone().invert(),p=V(),r=V(),v=V(),n=V();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);
    r.copy(p).sub(wristPoint).applyQuaternion(inv);
    const along=-r.y;
    if(along< -37||along>26)continue;
    const u=fade(-37,-4,along),depth=fade(8,26,along);
    const radius=35.75-.127*(along-2);
    const len=Math.max(.001,Math.hypot(r.x,r.z/.954));
    const x=r.x/len,z=r.z/(len*.954);
    v.set(x*radius,-along,.954*z*radius).applyQuaternion(q).add(wristPoint);
    p.lerp(v,u*(1-depth));
    p.toArray(position.array,i*3);
    v.set(x,0,z/.954).normalize().applyQuaternion(q);
    n.fromBufferAttribute(normal,i).lerp(v,u*(1-depth)).normalize().toArray(normal.array,i*3);
    v.fromBufferAttribute(color,i).lerp(r.setScalar(.977),u).toArray(color.array,i*3);
  }
}
// The cuff always has indexed float positions. Accumulate its face
// normals directly in the existing buffer in triangle order, including
// the original float rounding at each joint of the fabric.
export function sleeveNormals(geo){
  const ix=geo.index.array,p=geo.attributes.position.array,normal=geo.attributes.normal,n=normal.array;
  n.fill(0);
  for(let i=0;i<ix.length;i+=3){
    const a=3*ix[i],b=3*ix[i+1],c=3*ix[i+2];
    const u=p[c]-p[b],v=p[c+1]-p[b+1],w=p[c+2]-p[b+2];
    const r=p[a]-p[b],s=p[a+1]-p[b+1],t=p[a+2]-p[b+2];
    const x=v*t-w*s,y=w*r-u*t,z=u*s-v*r;
    n[a]+=x;n[a+1]+=y;n[a+2]+=z;
    n[b]+=x;n[b+1]+=y;n[b+2]+=z;
    n[c]+=x;n[c+1]+=y;n[c+2]+=z;
  }
  for(let i=0;i<n.length;i+=3){
    const x=n[i],y=n[i+1],z=n[i+2],scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
    n[i]=x*scale;n[i+1]=y*scale;n[i+2]=z*scale;
  }
  normal.needsUpdate=true;
}
function sleeve(root){
  // Short rows of interlocking cotton stitches. The repeat is much
  // smaller than the fluting of the cuff, and mipmaps out at a distance.
  const knit=tex(192,192,(g,w,h)=>{
    const im=g.createImageData(w,h);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const y=j/8,x=i/8+.006*Math.sin(j*.6+i*1.37);
      const u=Math.cos(TAU*(x+.23*Math.cos(TAU*y)));
      const v=Math.cos(TAU*(y-.27*Math.cos(TAU*x)));
      const k=i<4&&(j<4||j>=h-4)?255:236+u*7+v*7+10*Math.cos(x*Math.PI*4+.84*v)+4*Math.sin(i*13.57+j*51.89);
      im.data.set([k,k,k,255],4*(i+w*j));
    }
    g.putImageData(im,0,0);
  },true);
  const cloth=new T.MeshPhysicalMaterial({color:0x2d6a7a,roughness:.919,vertexColors:true,
    emissive:0x010307,map:knit,sheen:.28,sheenRoughness:.84,sheenColor:0x58878b});
  const g=new Surface(),n=96,stride=n+1;
  // Distance along the arm in metres, radius in model units, shadow.
  const rings=[
    [-.004,33,.34],[-.0067,47,.765],[-.0062,50,.94],[-.005,52,1],
    [-.0035,52.9,.982],[-.0025,52.6,.913],[-.0012,52.4,.82],[.0001,52.6,.97],
    [.002,53,1],[.006,53.4,1],[.015,54,.982],[.021,54.4,.95],[.0236,54.6,.876],
    [.0248,54.5,.754],[.0255,55,.866],[.027,54.3,.805],[.028,52,.67],[.0295,49,.466],
    [.0305,58,.612],[.0324,61,.84],[.035,64,.98],[.039,65,1],[.045,64,.979],
    [.052,62,.90],[.055,61,.821],[.058,62,.901],[.065,68,1],[.069,69,.967],
    [.074,66,.92],[.081,64,.858],[.087,65,.934],[.096,70,.995],[.115,71,1],[.131,73,1],
    [.147,76,1],[.165,78,1],[.18,80,.997],[.197,81,.994],[.217,82,.967],[.227,84,.987],[.234,87,1],
    [.24,84,.937],[.246,80,.858],[.251,83,.947],[.258,90,1],[.264,87,.964],
    [.273,84,.936],[.284,91,.99],[.29,92,.99],[.304,88,.93],[.324,91,.976],
    [.342,93,.984],[.361,94,1],[.364,94,1],[.366,94,1],[.369,94,1],[.383,95,1],
    [.404,98,1],[.414,99,1],[.416,100,1],[.417,100,1],[.42,100,1],[.431,101,.997],[.461,104,.988],[.532,113,.96],[.569,112,.96],[.587,109,.954],
    [.64,103,.91],[.74,91,.87]
  ];
  const local=[],path=rings.map(r=>r[0]);
  const muscle=new Float32Array(stride*rings.length);
  let covered=true;
  for(let j=0;j<rings.length;j++){
    const [d,r,c]=rings[j];
    for(let i=0;i<=n;i++){
      const a=i/n*TAU,k=d*1430;
      const cuff=1-fade(.027,.031,d),thread=cuff*fade(-.006,.002,d)*fade(.029,.025,d);
      const rib=thread*(.5-.5*Math.cos(a*32));
      const welt=fade(.030,.052,d)*fade(.121,.085,d);
      const fold=(1-cuff)*(2.5*Math.sin(6*a+k*.024)+1.79*Math.sin(4*a-k*.012)
        +welt*(2.7*Math.cos(5*a+k*.069)+1.83*Math.sin(3*a-k*.115)));
      const ripple=(1-cuff)*(Math.sin(3*a+.013*k)*Math.min(8,k*.052)
        +welt*(6*Math.sin(2*a+.057*k)+1.63*Math.sin(9*a-.014*k)));
      const radius=r+fold-rib*1.55;
      const v=V(Math.cos(a)*radius,ripple,Math.sin(a)*radius*.91);
      local.push(v);
      const seam=j===5||j===14;
      const threadColor=c*(1-.224*rib)*(seam?1.06:1);
      const u=g.vert(v.x+31,-352-k+v.y,v.z-12,i/n*7,(d+.02)*28,threadColor);
      if(j&&i)g.quad(u-stride-1,u-stride,u,u-1);
    }
  }
  const coat=g.finish(root,cloth,true,true);coat.name='Rolled cuff';coat.userData.sleeve=true;
  coat.frustumCulled=false;
  const geo=coat.geometry,pos=geo.attributes.position;
  // DynamicDraw forces uploads even without a version change in Three's
  // common renderer. Stream only the edits marked by the rig below.
  pos.setUsage(T.StreamDrawUsage);
  geo.attributes.normal.setUsage(T.StreamDrawUsage);
  const fore=V(),arm=V(),back=V(),axis=V(0,-1,0),wrist=wristPoint;
  const q=new T.Quaternion(),swing=new T.Quaternion(),center=V(),v=V(),tangent=V(),end=V(),previous=V();
  const incoming=V(),perp=V(),out=V(),neutral=wristDirection;
  // The last few rings close the sleeve behind the shoulder.
  function section(p,t){
    return p.copy(wrist).addScaledVector(fore,Math.min(t/.269,1))
     .addScaledVector(arm,clamp((t-.269)/.312,0,1))
     .addScaledVector(back,Math.max(0,t-.581));
  }
  function update(elbow,shoulder,torso,pressure){
    fore.subVectors(elbow,wrist);arm.subVectors(shoulder,elbow);back.copy(torso);
    // A circular bend keeps the inside of the elbow from turning
    // inside-out. Intersect its tangent lines at the solved elbow.
    const length=fore.length();
    incoming.copy(fore).normalize();out.copy(arm).normalize();
    const angle=incoming.angleTo(out),m=Math.tan(angle*.5);
    const at=Math.min(.196,.082*m),r=length*at/(.269*Math.max(1e-4,m));
    perp.copy(out).addScaledVector(incoming,-incoming.dot(out)).normalize();
    q.identity();previous.copy(axis);
    for(let j=0;j<rings.length;j++){
      const d=path[j],span=.027;
      if(at>.001&&Math.abs(d-.269)<at){
        const theta=(d-.269+at)*angle/(2*at);
        tangent.copy(incoming).multiplyScalar(Math.cos(theta)).addScaledVector(perp,Math.sin(theta));
        section(center,.269-at).addScaledVector(incoming,r*Math.sin(theta)).addScaledVector(perp,r*(1-Math.cos(theta)));
      }else if(d<.48){
        section(center,d);tangent.copy(d<.269?incoming:out);
      }else{
        section(center,d-span);section(end,d+span);
        tangent.subVectors(end,center).normalize();center.lerp(end,.5);
      }
      // Ribbing follows the heel of the palm. Ease both the plane
      // and its centre back to the forearm after the cuff. Rotating
      // the opening alone lets the wrist pass through the side.
      const weight=covered?.816*(1-fade(-.005,.115,d)):1-fade(.017,.13,d);
      tangent.lerp(neutral,weight).normalize();
      if(d<.132){
        const amount=d*length/.269*(covered?.892:1)*(1-fade(.035,.132,d));
        center.addScaledVector(tangent,amount).addScaledVector(incoming,-amount);
      }
      // Parallel-transport the previous ring to avoid a twist at the elbow.
      q.premultiply(swing.setFromUnitVectors(previous,tangent));
      previous.copy(tangent);
      for(let i=0;i<=n;i++){
        const k=j*stride+i;
        v.copy(local[k]);
        if(muscle[k]&&pressure)v.multiplyScalar(1+pressure*muscle[k]);
        v.applyQuaternion(q).add(center);
        pos.setXYZ(k,v.x,v.y,v.z);
      }
    }
    pos.needsUpdate=true;sleeveNormals(geo);
    // Average the two normals at the knit texture seam.
    const normal=geo.attributes.normal;
    for(let j=0;j<rings.length;j++){
      const k=j*stride;
      v.fromBufferAttribute(normal,k).add(end.fromBufferAttribute(normal,k+n)).normalize();
      normal.setXYZ(k,v.x,v.y,v.z);normal.setXYZ(k+n,v.x,v.y,v.z);
    }
  }
  // The sweater, terry wristband and rolled short sleeves follow the
  // same solved wrist. Size and contact are independent of appearance.
  const {color:tint,uv}=geo.attributes,base=tint.array.slice(),weave=uv.array.slice();
  const dye=new T.Color(),rest=local.map(v=>v.clone());
  // Preserve a single continuous surface through the bent elbow. Bare
  // skin has its own wrist, flexor and upper arm profiles; the knit ribs
  // and fabric ripples belong only to the sweater and wristband.
  function wear(c){
    const polo=c.id==='hal',tennis=c.id==='nia',sweater=c.id==='dot';
    const sleeveStart=polo?.417:.366,bulk=polo?1.13:tennis?.91:1;
    cloth.color.set(0xffffff);
    cloth.sheenColor.set(sweater?c.shirt:c.nail);
    covered=sweater;
    cloth.sheen=sweater?.27:.105;
    cloth.roughness=sweater?.919:.66;
    cloth.specularIntensity=sweater?1:.39;
    cloth.emissive.setHex(sweater?0x010307:0);
    uv.array.set(weave);muscle.fill(0);
    for(let j=0;j<rings.length;j++){
      const d=path[j]=!sweater&&j<2?-.011+.0025*j:rings[j][0];
      const band=tennis&&d>=.023&&d<.081;
      const bare=!sweater&&!band&&(tennis||d<sleeveStart);
      const rolled=!tennis&&!sweater&&d>=sleeveStart&&d<sleeveStart+.045;
      const cuff=sweater&&d<.03?c.stripe:c.shirt;
      dye.set(bare?c.skin:band?(d>.044&&d<.054?c.shirt:c.trim):rolled?c.edge:cuff);
      const size=bulk*(20*fade(.014,.183,d)+8*fade(.112,.215,d)-11*fade(.21,.267,d)
        +20*fade(.27,.385,d)+9*fade(.37,.44,d));
      const radius=35.36+size-9*fade(.001,-.011,d)+.74*fade(.003,.018,d);
      const extensor=fade(.013,.089,d)*fade(.224,.158,d),elbow=fade(.2,.261,d)*fade(.31,.265,d);
      const stitch=band?fade(.022,.031,d)*fade(.081,.068,d):0;
      for(let i=j*stride;i<(j+1)*stride;i++){
        const a=(i-j*stride)*TAU/n,x=Math.cos(a),z=Math.sin(a);
        if(bare||band){
          const ridge=(.023*Math.cos(3*a+7*d)+.028*Math.cos(2*a-1))*extensor;
          const bony=.031*elbow*Math.cos(3*a-.13);
          const rib=.58+.42*Math.cos(34*a);
          const r=radius*(1+ridge+bony)+(band?7.4+stitch*(3.7+.74*rib):0);
          local[i].set(x*r*(1+.038*elbow),0,z*r*(.954+.033*extensor));
          if(bare){
            muscle[i]=extensor*(.009+.011*Math.cos(2*a-.81)+.004*Math.cos(4*a+.21));
            uv.setXY(i,2/192,2/192);
          }
          const l=band?(.91+.088*rib)*(.73+.27*stitch):.977+.023*z*fade(.02,.14,d)-.022*extensor-.031*elbow;
          tint.setXYZ(i,l*dye.r,l*dye.g,l*dye.b);
        }else{
          local[i].copy(rest[i]);
          const l=base[i*3]*(rolled?.65+.35*fade(sleeveStart,sleeveStart+.006,d):1);
          tint.setXYZ(i,l*dye.r,l*dye.g,l*dye.b);
        }
      }
    }
    tint.needsUpdate=uv.needsUpdate=true;
  }
  return {update,wear};
}

// Reuse the sculpt across the picnic, street and ending. Each scene
// still needs its own buffers for finger pose, pressure and disposal.
let fittedHand;
export function gripModel(root){
  if(!fittedHand){
    fittedHand=handGeometry();
    fitHeel(fittedHand.surface);
  }
  const surface=fittedHand.surface.clone(),nail=fittedHand.nail.clone();
  // Rest-pose pores should follow the fingers when they grip a new tool.
  const p=surface.attributes.position,uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){
    uv[2*i]=(p.getX(i)+.46*p.getZ(i))/72;
    uv[2*i+1]=(p.getY(i)-.31*p.getZ(i))/72;
  }
  surface.setAttribute('uv',new T.BufferAttribute(uv,2));
  const skin=new T.MeshPhysicalMaterial({color:0xc98c70,roughness:.645,specularIntensity:.53,
    sheen:.192,sheenRoughness:.62,sheenColor:0xe1a887,vertexColors:true});
  const hand=new T.Mesh(surface,skin);hand.name='Right hand';
  hand.castShadow=hand.receiveShadow=true;root.add(hand);
  const plates=new T.Mesh(nail,new T.MeshPhysicalMaterial({color:0xe9ad99,roughness:.392,
    specularIntensity:.64,clearcoat:.072,vertexColors:true}));
  plates.receiveShadow=true;plates.name='Fingernails';root.add(plates);
  const reach=sleeve(root);
  // Curl the fingertips through a few millimetres when bearing down.
  const fingers=[hand,plates].map(m=>{
    const attr=m.geometry.attributes.position;
    const color=m.geometry.attributes.color;
    const start=attr.array.slice(),base=color.array.slice(),ids=[],delta=[],blush=[];
    color.setUsage(T.StreamDrawUsage);
    attr.setUsage(T.StreamDrawUsage);
    for(let i=0;i<attr.count;i++){
      const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i);
      // The thumb presses in, the index opposes it. Close the remaining
      // fingers around the bottom of the handle, rolling in at the tips.
      const t=fade(-305,-235,y)*fade(62,4,x);
      const a=fade(9,19,z)*fade(-269,-201,y)*fade(-20,-6,x);
      const lower=fade(-190,-217,y),curl=fade(18,-21,x)*lower;
      if(!t)continue;
      const xMove=1.24+curl*.92+.36*a;
      const yMove=-2.3+1.29*lower+.45*curl-1.58*a;
      const zMove=2.39-4.63*a+lower*(-1.39+curl*.88);
      ids.push(i);delta.push(t*xMove,t*yMove,t*zMove);
      blush.push(t*(.25+.6*a+.2*curl)*(m===plates?.147:.07));
    }
    return pressure=>{
      for(let i=0;i<ids.length;i++){
        const a=3*ids[i],k=i*3;
        attr.setXYZ(ids[i],start[a]+pressure*delta[k],start[a+1]+pressure*delta[k+1],start[a+2]+pressure*delta[k+2]);
        const tone=blush[i]*pressure;
        color.setXYZ(ids[i],base[a]*(1+.39*tone),base[a+1]*(1+tone),base[a+2]*(1+1.08*tone));
      }
      attr.needsUpdate=true;color.needsUpdate=true;
    };
  });
  let old=0;
  function update(elbow,shoulder,torso,pressure){
    if(Math.abs(old-pressure)>.006){
      for(const adjust of fingers)adjust(pressure);
      old=pressure;
    }
    reach.update(elbow,shoulder,torso,pressure);
  }
  function wear(c){
    skin.color.set(c.skin).multiply(new T.Color(.889,1.013,1.134));skin.sheenColor.set(c.nail);
    plates.material.color.set(c.nail);
    reach.wear(c);
  }
  return {update,wear};
}
