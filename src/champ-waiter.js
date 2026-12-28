import {articulation} from './alien-dialogue.js';
// The maître d' works in millimetres, with +Z towards the diner.
import * as T from 'three/webgpu';
import {V,group,oval,sides,color,shape,soften,sweep,stitch,patch,tube} from './figure-mesh.js';
import {Surface,ring,fade,mix} from './lib.js';
import {neck} from './champ-neck.js';

const ink=0x151832,coat=0x16233b,lapel=0x234460,grey=0xb1aecb,
  red=0xe93141,berry=0x871437,gold=0xffb73b,ivory=0xfff7e1;
const material=(roughness,metalness=0)=>new T.MeshStandardMaterial({vertexColors:true,roughness,metalness});
const satin=material(.55),cotton=material(.78),glaze=material(.3,.13);
const windowed=(a,b,c,d,t)=>fade(a,b,t)-fade(c,d,t);
const stroke=(p,c,pts,r=1)=>sweep(p,c,pts,r,[0,0,1],9,4);


// Optical finishes are baked once in lens coordinates. The reflected
// stadium follows the convex glass, with the hot solar limb below it.
const sq=x=>x*x;
const bell=x=>Math.exp(-x*x);
function glassMap(n,paint){
  const data=new Uint8ClampedArray(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(i+.5)*2/n-1,y=(j+.5)*2/n-1;
    const k=(j*n+i)*4;
    paint(x,y,Math.hypot(x,y),data,k);
    data[k+3]=255;
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),n,n);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  return new T.MeshBasicMaterial({map,toneMapped:false});
}
function smokedCrystal(){
  return glassMap(256,(x,y,r,data,k)=>{
    const bend=1+.36*r*r,u=x*bend,v=y*bend+.23*x*x;
    const dome=fade(.02,.94,y),rim=fade(.62,1,r);
    const rail=bell((v-.16)/.025)+.56*bell((v-.24)/.014);
    const bulbs=bell((v-.32)/.041)*Math.max(0,Math.cos(23*u))**8;
    const arch=fade(.31,.52,v)*fade(.69,.62,v)*(.32+.68*Math.max(0,Math.cos(13*u)));
    const light=bell((v-.76)/.065)*fade(.75,.45,Math.abs(u+.19));
    const reflection=rail*.39+bulbs*.7+.46*arch+light*.57;
    const diagonal=u-.37*y+.5;
    const strip=(bell(diagonal/.08)+.54*bell((diagonal-.16)/.034))*fade(.02,.86,y);
    const solarRadius=Math.hypot(x+.26,y+1.35),h=solarRadius-.879;
    const theta=Math.atan2(x+.26,y+1.35);
    const eruption=.036*Math.sin(9*theta)+.014*Math.sin(28*theta);
    const fire=fade(.012,-.033,h+.006*Math.sin(43*theta));
    const halo=bell((h+eruption)/.129),edge=bell(h/.035),corona=bell(h/.37);
    const eddy=Math.sin(11*x-18*y)+.54*Math.cos(19*y+33*x);
    const convection=Math.sin(34*x+15*y+2*eddy)*Math.sin(27*y-37*x+.91*eddy);
    const golden=fire*(.896+.086*convection+.038*Math.sin(61*theta+28*h+eddy));
    const contrast=1-.54*fade(.953,1,r);
    data[k]=contrast*(6+6*dome+26*rim+87*reflection+146*strip+104*corona+140*halo+229*golden+114*edge);
    data[k+1]=contrast*(12+43*dome+21*rim+212*reflection+125*strip+11*corona+41*halo+179*golden+130*edge);
    data[k+2]=contrast*(34+77*dome+36*rim+238*reflection+130*strip+22*corona+6*halo+36*golden+75*edge);
  });
}

function obsidian(){
  return glassMap(192,(x,y,r,data,k)=>{
    const v=y+.29*x*x-.063*x,u=x*(1+.29*r*r)-.19*y;
    const dome=fade(-.18,.91,v),rim=fade(.64,1,r);
    const sky=bell((v-.39)/.205)*(.38+.62*bell((u+.42)/.61));
    const strip=bell((v-.434)/.096)*fade(.65,.22,Math.abs(u+.49));
    const softbox=bell((u+.486)/.141)*bell((v-.406)/.17);
    const second=bell((u+.249)/.029)*bell((v-.366)/.132);
    const floor=bell((v+.53)/.09)*fade(.8,.19,Math.abs(u-.34));
    const gloss=strip*.45+softbox*.68+.41*second;
    data[k]=3+9*dome+20*rim+30*sky+195*gloss+12*floor;
    data[k+1]=4+11*dome+16*rim+32*sky+206*gloss+18*floor;
    data[k+2]=9+20*dome+29*rim+44*sky+228*gloss+39*floor;
  });
}
function lens(parent,material,w,h,d,z,curve,name){
  const geo=new T.SphereGeometry(1,44,16,0,Math.PI);
  const {position,uv}=geo.attributes;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),height=position.getZ(i);
    uv.setXY(i,.5+.5*x,.5+.5*y);
    position.setXYZ(i,x*w,y*h,z+d*(height*(1-curve)+height*height*curve));
  }
  geo.computeVertexNormals();
  const o=new T.Mesh(geo,material);
  o.name=name;parent.add(o);
  return o;
}

// The texels are anchored in tailoring space before the jaw moves.
function weave(thread){
  const size=128,data=new Uint8ClampedArray(size*size*4);
  let state=6212;
  function jitter(){state=(1664525*state+1013904223)>>>0;return state/4294967296-.5}
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=2*Math.PI*i/size,y=2*Math.PI*j/size,k=(j*size+i)*4;
    const yarn=Math.sin(25*(x+y))*Math.sin(24*(x-y))+.62*Math.sin(27*x+4*y);
    const fleck=.42*Math.sin(11*y+Math.sin(7*x))+.45*Math.cos(18*x+3*y)+jitter();
    const pigment=233+(thread?18*yarn+11*jitter():6*fleck+12*jitter());
    data[k]=pigment;data[k+1]=pigment;data[k+2]=pigment;data[k+3]=255;
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  const m=material(thread?.64:.51);
  m.color.setScalar(1.09);m.map=map;
  return m;
}
function finish(parent,name,cloth){
  const {position:p,uv}=stitch(parent,name,cloth).geometry.attributes;
  const scale=cloth.roughness>.55?263:174;
  for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+.54*p.getZ(i))/scale,(p.getY(i)+.2*p.getZ(i))/scale);
  return p;
}

function uniform(parent,wool){
  const g=group(parent);
  shape(g,coat,soften([[-156,150,121],[-146,167,132],[-68,158,129],[122,147,121],
    [270,167,138],[454,206,149],[548,237,145],[604,249,125],[650,229,110],
    [682,164,92],[697,91,71]],32),32,(p,c,x,z)=>c.multiplyScalar(.77+.23*z));
  shape(g,ivory,[[663,114,104],[671,117,109],[724,102,96],[763,92,89],[769,91,88],
    [773,89,86],[774,83,79],[769,75,74]],40,(p,c,x,z)=>c.multiplyScalar(.87+.13*z-.21*fade(768,774,p.y)));
  patch(g,0xffefda,[[0,268,156],[-34,390,172],[-88,551,174],[-127,634,125],
    [-94,699,102],[0,700,126],[94,699,102],[127,634,125],[88,551,174],[34,390,172]],18,35);
  for(const s of sides){
    const q=group(g);q.scale.x=s;
    // Peaked lapels with double welt, turned collar and gold piping.
    patch(q,lapel,[[0,239,149],[14,344,156],[129,693,95],[209,626,74],
      [149,592,124],[210,601,99],[173,504,123],[96,366,150]],14,42);
    tube(q,gold,[[2,263,155],[40,402,179],[84,534,177],[130,687,100]],3.1);
    tube(q,0x457086,[[5,254,152],[97,372,150],[175,506,124],[207,598,99]],3.8);
    stroke(q,0x697e92,[[43,340,165,.6],[95,474,174,1.4],[137,643,122,.5]]);
    stroke(q,0xe6d4c0,[[9,377,179,.2],[15,499,188,2],[19,597,181,.5]]);
    stroke(q,0xf0ddce,[[26,406,176,.1],[36,489,184,2],[46,592,175,.5]]);
    patch(q,ivory,[[0,694,138],[93,759,50],[120,687,100],[88,593,155]],12,20);
    for(const y of [48,135,222]){
      oval(q,0x89502c,49,y,128,15,15,7,0,0,0,12);
      oval(q,gold,49,y,132,12,12,7,0,0,0,12);
    }
    oval(q,berry,67,653,170,55,52,27,0,.16,.2,16);
    shape(q,red,soften([[597,3,4,169,99],[605,25,14,176,89],[627,45,23,179,70],
      [654,54,27,182,66],[685,45,23,177,75],[706,24,15,170,94],[710,4,4,166,108]],11),18);
    for(const k of sides){
      stroke(q,0xa41b37,[[19,653,203,2],[58,654+k*12,207,5],[97,654+k*25,199,.5]]);
      stroke(q,0xf65a50,[[20,653+k*8,203,.5],[49,654+k*18,208,2],[88,654+k*31,199,.2]]);
    }
  }
  oval(g,0xb91b2f,0,651,189,36,40,30);
  oval(g,red,0,656,196,33,36,30);
  for(const y of [405,478,551])oval(g,ink,0,y,184,9,9,8,0,0,0,12);
  patch(g,ivory,[[134,443,133],[138,488,141],[169,470,133],[190,484,109],[180,434,116]],10,6);
  stroke(g,coat,[[115,442,146,8],[155,449,141,11],[195,461,117,7]]);
  const pin=group(g,148,554,149);
  oval(pin,gold,0,0,0,22,22,12);
  oval(pin,red,0,0,7,17,17,10);
  const hoop=ring(pin,gold,0,0,9,33,3.3,30);
  hoop.scale.y=.26;hoop.rotation.z=.36;
  finish(g,'Dinner jacket',wool);
}

// The cranium, orbital folds, nose, and mouth use the same contour.
// Section order is height, half-width, half-depth and center along Z.
const contour=soften([[-325,4,5,76],[-320,30,32,77],[-306,51,61,71],
  [-277,76,95,61],[-227,105,127,48],[-176,134,155,37],[-125,164,178,27],
  [-81,194,196,18],[-34,223,214,9],[18,246,229,2],[87,269,246,-8],
  [155,284,257,-17],[217,286,254,-22],[272,277,246,-27],[326,255,229,-31],
  [375,219,202,-35],[413,170,163,-36],[441,111,109,-35],[454,62,61,-34],
  [459,4,5,-33]],9);
function relief(x,y){
  const a=Math.abs(x),u=(a-116)/95,v=(y-30-54*u)/75,d=u*u+v*v;
  const orbital=-17*bell(d/.88)+8*bell((d-1.23)/.52);
  const bridge=15*bell(a/31)*bell((y+41)/67);
  const nose=18*bell(a/35)*bell((y+97)/25);
  const cheek=8*bell((a-137)/43)*bell((y+57)/43);
  const temple=-8*bell((a-200)/30)*bell((y-23)/57);
  return orbital+bridge+nose+cheek+temple-5*bell(x/48)*bell((y+205)/12);
}
function faceDepth(x,y){
  let lo=0,hi=contour.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(contour[mid][0]<y)lo=mid;else hi=mid;
  }
  const a=contour[lo],b=contour[hi],t=(y-a[0])/(b[0]-a[0]);
  const r=Math.sqrt(Math.max(0,1-sq(x/mix(a[1],b[1],t))));
  return mix(a[3],b[3],t)+r*mix(a[2],b[2],t)+relief(x,y)*fade(.06,.48,r);
}

function skull(parent,skinMaterial){
  const g=group(parent),cool=color(0x605e83),crown=color(0xd2cee6),blush=color(0xd8acb9);
  shape(g,grey,contour,88,(p,c,x,z)=>{
    const front=fade(.06,.48,z),a=Math.abs(p.x),y=p.y,u=(a-116)/95;
    const orbit=bell(u*u+sq((y-30-54*u)/81))*front;
    const cheek=bell((a-139)/49)*bell((y+69)/57)*front;
    const cheekShade=bell((a-89)/37)*bell((y+122)/44)*front;
    const chin=bell((y+206)/10)*bell(a/37)*front;
    c.lerp(crown,.46*fade(105,410,y)).lerp(cool,.72*orbit+.22*cheekShade)
      .lerp(blush,.24*cheek+.16*front*bell(a/32)*bell((y+95)/24));
    c.multiplyScalar((.86+.13*z)*(.76+.24*fade(-324,-227,y))*(1-.21*chin));
    p.z+=relief(p.x,y)*front;
  });
  for(const s of sides){
    const slit=[[10,-82,.2],[11,-89,3.6],[16,-100,4.3],[21,-105,2.5],[25,-107,.26]];
    const mark=slit.map(([x,y,r])=>[s*x,y,faceDepth(x,y)+.47,r]);
    sweep(g,0x251d39,mark,.68,[0,0,1],10,4);
    const fold=slit.map(([x,y,r])=>[s*(x+3),y-4,faceDepth(x+3,y-4)+.15,r*.51]);
    sweep(g,0xc2bbcc,fold,.94,[0,0,1],8,4);
  }
  const skin=finish(g,'Cranium',skinMaterial);
  skin.setUsage(T.DynamicDrawUsage);
  const chin=[];
  for(let i=0;i<skin.count;i++){
    const y=skin.getY(i),z=skin.getZ(i),weight=fade(-181,-239,y)*fade(-110,52,z);
    if(weight>0)chin.push([i,y,z,weight]);
  }
  let last=0;
  return amount=>{
    if(amount===last)return;
    last=amount;
    for(const [i,y,z,w] of chin){
      skin.setY(i,y-9*w*amount);
      skin.setZ(i,z-2*w*amount);
    }
    skin.needsUpdate=true;
  };
}

// An almond-shaped, pupil-less cornea. The lids meet over the center of
// the curved eye, covering the reflection as they travel across it.
function eye(parent,s,glass){
  const n=48,columns=[];
  for(let i=0;i<=n;i++){
    const u=i*2/n-1,span=Math.max(0,1-u*u)**.82;
    const x=s*(116+95*u),base=31+54*u;
    const h=span*69;
    const depth=[];
    for(let j=0;j<=36;j++)depth.push(faceDepth(x,base+h*(j/12-1.5)));
    columns.push({x,base,h,span,depth});
  }
  function zAt({span,depth},v){
    const t=(v+1.5)*12,i=Math.floor(t);
    return mix(depth[i],depth[i+1],t-i)+span*(5+36*Math.max(0,1-v*v));
  }
  function cell(surface,k,forward){
    if(forward)surface.quad(k-n-2,k-n-1,k,k-1);
    else surface.quad(k-n-1,k-n-2,k-1,k);
  }
  const globe=new Surface(),white=color(0xffffff);
  for(let j=0;j<=24;j++)for(let i=0;i<=n;i++){
    const col=columns[i],v=j/12-1,y=col.base+v*col.h;
    const k=globe.vert(col.x,y,zAt(col,v),.5+s*(i/n-.5)*.92,.515+.019*s+(y-31)/220,white);
    if(i&&j)cell(globe,k,s>0);
  }
  const lens=new T.Mesh(globe.geometry(),glass);
  lens.name='Obsidian cornea';parent.add(lens);
  function lid(sign){
    const skin=new Surface(),outer=sign*1.39;
    const folds=[
      [0,1.4,0x252438],[.024,3,0x47405f],[.064,4.3,0x8f89a5],[.113,5.1,0xbcb3c9],
      [.188,3,0x9b95b2],[.253,2.5,0x837b99],[.32,3.7,0x9d96b1],[.43,4.9,0xb7afc5],
      [.57,4,grey],[.71,3,grey],[.83,2,grey],[.94,.6,grey],[1,-1.4,grey]
    ];
    for(let j=0;j<folds.length;j++)for(let i=0;i<=n;i++){
      const c=color(folds[j][2]).multiplyScalar(.81+.19*columns[i].span);
      const k=skin.vert(0,0,0,0,0,c);
      if(i&&j)cell(skin,k,sign*s>0);
    }
    const sheet=skin.finish(parent,satin);
    sheet.name=sign>0?'Upper lid':'Lower lid';sheet.frustumCulled=false;
    const geo=sheet.geometry,pos=geo.attributes.position;
    pos.setUsage(T.DynamicDrawUsage);
    let previous;
    return edge=>{
      if(edge===previous)return;
      previous=edge;
      for(let j=0;j<folds.length;j++){
        const [f,d]=folds[j],v=mix(edge,outer,f);
        for(let i=0;i<=n;i++){
          const col=columns[i];
          pos.setXYZ(j*(n+1)+i,col.x,col.base+v*col.h,zAt(col,v)+d*(.36+.64*col.span));
        }
      }
      pos.needsUpdate=true;geo.computeVertexNormals();
    };
  }
  const upper=lid(1),lower=lid(-1);
  return (blink,look,ask,glare,doubt)=>{
    const scrutiny=s>0?-.085*ask:.119*ask;
    upper(mix(.899-.046*look-scrutiny-.17*glare-.041*doubt,-.147,blink));
    lower(mix(-.954+.083*glare,-.116,blink));
  };
}

function lips(parent){
  const surface=new Surface(),n=28;
  const colors=[0x9f94b1,0xa99bb3,0x70617f,0x3b283f,0xab5264,0x372034,0x170f23,
    0xbda6a0,0xe8d9cb,0x3b2d4b,0x7e728f];
  for(let j=0;j<colors.length;j++)for(let i=0;i<=n;i++){
    const k=surface.vert(0,0,0,0,0,color(colors[j]));
    if(i&&j)surface.quad(k-n-2,k-n-1,k,k-1);
  }
  const mouth=surface.finish(parent,satin);
  mouth.name='Diction';mouth.frustumCulled=false;
  const geo=mouth.geometry,pos=geo.attributes.position;
  pos.setUsage(T.DynamicDrawUsage);
  let previousOpen,previousRound,previousWide;
  return (open,round,wide)=>{
    if(open===previousOpen&&round===previousRound&&wide===previousWide)return;
    previousOpen=open;previousRound=round;previousWide=wide;
    for(let i=0;i<=n;i++){
      const u=i*2/n-1,k=Math.sqrt(Math.max(0,1-u*u));
      const x=u*(47-20*round+7*wide),neutral=-167-6*u*u+2*u;
      const upper=neutral+k*(2+open*8),lower=neutral-k*(3+open*30),gap=upper-lower;
      const rows=[lower-7*k,lower-4*k,lower,lower+.055*gap,lower+(.055+open*.19)*gap,lower+(.055+open*.24)*gap,
        upper-.21*gap*wide,upper-.2*gap*wide,upper,upper+.6*k,upper+4*k];
      const lift=[-1,3,4,2,2,1,1,2,2,3,0];
      for(let j=0;j<rows.length;j++){
        const y=rows[j],z=faceDepth(x,y)+1.55+k*(lift[j]+6*round+open*2);
        pos.setXYZ(j*(n+1)+i,x,y,z);
      }
    }
    pos.needsUpdate=true;geo.computeVertexNormals();
  };
}
function sunglasses(parent){
  // Twin telescoping temples. Each amber rim pops open on its own beat.
  const crystal=smokedCrystal();
  const mounts=sides.map(s=>{
    const g=group(parent,0,24,327,s*.18);
    const hinge=group(g);hinge.scale.x=s;
    lens(hinge,crystal,99,91,17,-3,.64,'Stadium reflection');
    const frame=group(hinge);
    const rim=ring(frame,gold,0,0,0,101,8,64,12);
    rim.scale.y=.915;
    ring(frame,0x77412b,0,0,3,94,2.15,64,6).scale.y=.915;
    ring(frame,0xffe985,0,0,6,98,1.4,64,6).scale.y=.915;
    stroke(frame,gold,[[91,24,-3,7],[122,25,-16,7],[146,19,-89,6],[170,4,-217,6],[166,-16,-282,5]]);
    oval(frame,0x813e25,107,22,4,11,12,7,0,0,0,12);
    oval(frame,0xffef9d,107,22,9,8,8,5,0,0,0,12);
    stroke(frame,0x8d5231,[[103,18,13,1],[107,22,14,1],[111,26,13,1]]);
    const {position,color:shade,normal}=stitch(frame,'Rolled gold',glaze).geometry.attributes;
    const gleam=color(0xffefaf),tint=new T.Color();
    for(let i=0;i<position.count;i++){
      const a=Math.atan2(position.getY(i),position.getX(i));
      const y=normal.getY(i),sx=s*normal.getX(i);
      const stripe=bell((y-.4)/.17)+.67*bell((y+.57)/.162)+bell((sx+.48)/.17);
      const shadeFactor=.66+.27*Math.sin(4*a+.61)+.13*y;
      tint.fromBufferAttribute(shade,i).multiplyScalar(shadeFactor).lerp(gleam,Math.min(1,stripe*.64));
      shade.setXYZ(i,tint.r,tint.g,tint.b);
    }
    return g;
  });
  const bridge=group(parent,0,29,347);
  stroke(bridge,gold,[[-32,0,-5,7],[-18,10,1,6],[0,13,4,6],[18,10,1,6],[32,0,-5,7]]);
  stitch(bridge,'Bridge',glaze);
  const sparkle=group(parent,181,94,336);
  for(const k of [0,1]){
    const star=oval(sparkle,0xfff8d8,0,0,0,6,k?34:52,4,0,0,k*Math.PI/2-.2);
    star.material=new T.MeshBasicMaterial({color:0xfff8d8,toneMapped:false});
  }
  return t=>{
    crystal.map.offset.set(.025*Math.sin(2.4*t),.084*fade(42.76,43.21,t)-.064);
    const show=fade(42.63,42.79,t),expand=fade(42.74,42.94,t);
    bridge.visible=show>0;
    bridge.scale.setScalar(show);
    mounts.forEach((g,i)=>{
      g.visible=show>0;
      g.position.x=sides[i]*(21+96*expand);
      const k=fade(42.75+i*.043,42.973+i*.043,t);
      g.scale.set(.07*show+.978*expand,.057*show+1.078*k+.09*windowed(42.91,43.008,43.008,43.117,t),show);
      g.rotation.z=sides[i]*.063*(1-k);
    });
    const flash=windowed(43.16,43.29,43.29,43.45,t);
    sparkle.visible=flash>0;sparkle.scale.setScalar(flash);sparkle.rotation.z=.72*flash;
  };
}

function glove(parent,s,leather=ivory){
  const palm=group(parent);palm.scale.x=-s;
  shape(palm,leather,soften([[-41,16,16],[-32,35,33],[-12,44,39],[3,46,39],
    [14,43,36],[29,51,37],[54,63,39],[82,65,34],[96,59,27],[106,30,19]],9),26,
    (p,c,x,z)=>{
      const knuckle=fade(60,98,p.y)*Math.cos(12*x);
      p.z+=2.1*knuckle;p.y-=10*x*x*fade(58,102,p.y);
      c.multiplyScalar(.92+.07*z-.14*bell((p.y-11)/6)+.047*knuckle);
    });
  sweep(palm,leather,[[26,30,6,15],[43,47,15,25],[66,68,24,22],[77,88,29,18],
    [76,107,38,16],[71,116,44,10],[67,119,47,.5]],1,[0,0,1],14,4);
  stroke(palm,0xe2cbae,[[3,24,35,.3],[22,42,37,1.8],[34,71,35,1.3],[55,87,26,.2]]);
  stroke(palm,0xe2cbae,[[-49,64,20,.6],[-24,66,34,1.4],[1,73,36,1.2],[24,72,31,.1]]);
  for(const x of [-1,0,1]){
    stroke(palm,0xf5dec3,[[14*x,16,-34,.4],[19*x,39,-36,1.8],[21*x,58,-37,2],[23*x,80,-32,.6]]);
  }
  stitch(palm,'Palm',cotton);
  const fingers=[];
  for(let i=0;i<4;i++){
    const digit=group(parent,-s*(i-1.5)*29,[77,86,89,86][i],1);
    const h=[66,88,104,91][i],r=[15,17,18,17][i];
    sweep(digit,leather,[[0,-8,-2,r],[0,h*.18,-1,r+1.5],[0,h*.43,2,r],
      [0,h*.66,8,.93*r],[0,h*.85,17,.92*r],[0,h,29,.83*r],
      [0,h+7,38,.57*r],[0,h+9,42,.6]],.96,[0,0,1],10,3);
    stitch(digit,'Kid glove',cotton);
    fingers.push(digit);
  }
  return lift=>{
    fingers.forEach((digit,i)=>{
      digit.rotation.x=.084+(1-lift)*(.52-.056*i)+.076*(3-i)*lift;
      digit.rotation.z=s*(i-1.5)*(.04+.134*lift);
    });
  };
}

function linen(parent,wool){
  const cloth=group(parent);
  const mat=wool.clone();mat.side=T.DoubleSide;
  // A continuous pleated napkin draped over the forearm. The two tails
  // have different lengths and a double stripe woven along the hems.
  for(const s of sides){
    const canvas=new Surface();
    const rows=[[-353,82,ivory],[-346,82,ivory],[-345,82,red],[-341,82,red],[-340,82,ivory],
      [-334,82,ivory],[-333,82,red],[-322,82,red],[-321,82,ivory],[-313,82,ivory],[-312,82,gold],[-308,82,gold],[-307,82,ivory],
      [-297,81,ivory],[-222,77,ivory],[-133,73,ivory],[-58,72,ivory],[0,74,ivory],
      [29,71,ivory],[57,55,ivory],[73,29,ivory],[78,0,ivory]];
    rows.forEach(([y,z,c],j)=>{
      for(let i=0;i<=32;i++){
        const u=i/16-1,d=fade(70,-320,y),fold=Math.sin(8*u+.72*d)*9+Math.sin(14*u+1.7)*4;
        const k=canvas.vert(u*(89+15*d),y+d*(u*11+fold*.7+(s<0?-34:0))+fold*(1-d)*.27,
          s*(z+d*fold)+(1-d)*fold*.38,u*.64,y/215,color(c).multiplyScalar(.925+fold*.011));
        if(j&&i)canvas.quad(k-34,k-33,k,k-1);
      }
    });
    canvas.finish(cloth,mat);
  }
  return cloth;
}

function arm(parent,s,wool,fork,flight=false){
  const cuff=flight?0x394662:ivory,trim=flight?0x8092ab:gold;
  const shoulder=V(221*s,584,0);
  const sleeve=group(parent),forearm=group(parent),hand=group(parent);
  shape(sleeve,coat,soften([[-67,6,6],[-61,41,42],[-27,78,74],[14,85,81],
    [136,75,70],[246,67,65],[274,70,67],[288,64,62],[306,68,65],[328,62,59],
    [347,64,61],[383,47,43],[405,6,6]],17),24,(p,c,x,z)=>{
      const crease=bell((p.y-288)/39);
      p.y+=crease*(14*x+6*z);
      c.multiplyScalar(.93-.14*crease+.06*z);
    });
  finish(sleeve,'Sleeve',wool);
  shape(forearm,coat,soften([[-52,8,9],[-35,46,47],[3,64,63],[47,68,67],
    [78,65,65],[95,70,64],[114,66,64],[138,64,60],[232,58,57],[254,60,59],[283,64,62],[290,59,59]],16),24,
    (p,c,x,z)=>{p.y+=14*x*bell((p.y-90)/48);c.multiplyScalar(.91+.09*z)});
  shape(forearm,cuff,[[286,58,56],[293,59,57],[318,56,55],[334,58,56],[341,56,53],[345,49,49]],28);
  shape(forearm,trim,[[265,62,61],[269,63,62],[276,63,62],[279,62,61]],24);
  shape(forearm,trim,[[251,61,60],[253,62,61],[255,61,60]],24);
  for(const k of sides){
    oval(forearm,trim,55*k,318,0,8,13,13,0,0,0,12);
    oval(forearm,red,59*k,318,0,7,8,8,0,0,0,12);
  }
  finish(forearm,'French cuff',wool);
  const curl=glove(hand,s,flight?0x4f607b:ivory);
  const napkin=s>0&&!flight?linen(parent,wool):null;
  if(fork){
    // Fingers wrap across the enamel, with the thumb in front.
    hand.add(fork);
    fork.rotation.set(.03,-.32,-Math.PI*.5,'ZXY');
    fork.position.set(472,72,53);fork.scale.set(1.57,2.06,1.66);
  }
  const axis=V(0,1,0),elbow=V(),wrist=V(),ray=V(),pole=V(),v=V();
  function point(g,a,b,L){
    g.position.copy(a);v.subVectors(b,a);
    g.scale.y=v.length()/L;
    g.quaternion.setFromUnitVectors(axis,v.normalize());
  }
  return (lift,display,step)=>{
    if(fork){
      wrist.set(-337-62*lift,96+734*lift,307+158*lift);
      hand.rotation.set(.03,.22,3.64-1.91*lift,'ZXY');
      curl(-1.82);
    }else if(s<0){
      wrist.set(-317-280*lift-164*display,267+533*lift+172*display,418-65*lift+38*display);
      hand.rotation.set(1.18-.77*lift-.24*display,.04+.32*lift,2.23-1.52*lift-.23*display,'ZYX');
      curl(.12+.88*lift+.54*display);
    }else{
      if(flight)wrist.set(324,313,435);
      else wrist.set(163,412+step*6,297);
      hand.rotation.set(.025,3.21,1.96,'ZYX');
      curl(.19);
    }
    // Solve a two-link arm in the shoulder / wrist / elbow-pole plane.
    ray.subVectors(wrist,shoulder);
    const L=ray.length();ray.normalize();
    if(s<0)pole.set(-.6,-1,-.48);
    else pole.set(1,-.71,.69);
    pole.addScaledVector(ray,-pole.dot(ray)).normalize();
    const along=(L*L+348*348-341*341)/(2*L);
    elbow.copy(shoulder).addScaledVector(ray,along).addScaledVector(pole,Math.sqrt(Math.max(0,348*348-along*along)));
    point(sleeve,shoulder,elbow,348);point(forearm,elbow,wrist,341);
    hand.position.copy(wrist);
    if(napkin){
      napkin.position.copy(elbow).lerp(wrist,.451);
      v.subVectors(wrist,elbow);
      napkin.rotation.set(.034*step,Math.atan2(-v.z,v.x)-Math.PI,.023*step,'YXZ');
    }
  };
}

function legs(parent){
  return sides.map(s=>{
    const g=group(parent,90*s,-50,0);
    shape(g,coat,[[-796,75,84],[-783,82,89],[-723,76,80],[-433,63,74],[-226,82,90],[-39,89,100],[34,82,88]],18);
    oval(g,ink,0,-794,39,87,56,146);
    oval(g,0x0f1226,0,-830,42,91,20,154);
    stitch(g,'Patent leather',satin);
    return g;
  });
}

// The same aliens on their ship, long before the championship. All
// uniform pieces are baked together except the illuminated intake badge.
function flightSuit(parent,wool,kit){
  const g=group(parent),graphite=0x192239,steel=0x667991;
  shape(g,coat,soften([[-156,150,121],[210,158,133],[483,203,149],[599,255,138],
    [643,239,121],[685,154,108],[700,117,93]],26),36);
  // High neck guard, swept back to clear the moving jaw.
  shape(g,ink,[[652,120,114],[676,128,117],[745,112,97],[791,127,110],[795,96,79],
    [776,84,79],[751,75,71]],32,(p,c,x,z)=>{p.y-=(Math.max(0,z)*59)*fade(678,778,p.y)});
  for(const s of sides){
    const q=group(g);q.scale.x=s;
    patch(q,graphite,[[3,304,149],[158,426,121],[225,607,98],[168,678,104],[3,594,168]],22,37);
    patch(q,0x334662,[[5,482,184],[5,601,176],[169,693,97],[222,642,99],[167,553,144]],12,25);
    patch(q,0x293955,[[171,636,109],[217,695,65],[317,638,28],[341,569,25],[255,573,99]],62,25);
    tube(q,steel,[[4,608,177],[71,645,156],[135,675,128],[165,696,99]],4);
    tube(q,red,[[68,536,186],[108,553,174],[150,578,153],[173,598,142]],6);
    tube(q,steel,[[222,689,70],[289,651,62],[316,629,45]],5);
    for(let k=0;k<3;k++){
      patch(q,ink,[[12,307-51*k,155],[119,377-51*k,139],[131,341-51*k,123],[10,263-51*k,148]],13,11);
    }
  }
  oval(g,steel,0,558,185,58,58,16);
  oval(g,ink,0,558,194,51,51,15);
  finish(g,'Flight suit',wool);
  const core=kit.own(new T.MeshBasicMaterial({color:0xff2a16,toneMapped:false}));
  kit.ring(parent,core,0,558,208,36,3.1,32).rotation.x=0;
  kit.ball(parent,core,0,558,206,16,16,9);
}

export function steward(scene,kit,fork){
  const body=group(scene,0,0,0,0,fork?'First officer':'Captain');
  const wool=weave(true),skin=weave(false),glass=obsidian();
  for(const m of [wool,skin,glass]){kit.own(m);kit.own(m.map)}
  flightSuit(body,wool,kit);
  const gesture=arm(body,-1,wool,fork,true),brace=arm(body,1,wool,null,true);
  const head=group(body,0,1200,0,0,'Head');
  const jaw=skull(head,skin);
  const follow=neck(head,grey,55,V(0,690,-6),V(0,-162,-35));
  const eyes=sides.map(s=>eye(head,s,glass)),say=lips(head);
  if(fork)head.scale.set(1.094,.926,1);
  body.traverse(o=>{if(o.geometry)kit.own(o.geometry)});
  return {body,head,pose({yaw,pitch,roll,blink,glare,lift,lean,open=0,round=0,wide=0}){
    head.rotation.set(pitch,yaw,roll,'YXZ');
    head.position.z=22+175*Math.sin(pitch)+lean;
    head.position.y=1200-.23*lean;
    follow();
    glass.map.offset.set(.064*yaw,-.061*pitch);
    for(const gaze of eyes)gaze(blink,pitch,roll,glare,roll);
    jaw(open);say(open,round,wide);
    gesture(lift,0,0);brace(0,0,0);
  }};
}

export function waiter(scene){
  const root=group(scene,0,0,-1.42,0,'Maître d’');
  root.scale.setScalar(.001);
  const shoes=legs(root),body=group(root);
  const wool=weave(true),skinMaterial=weave(false);
  uniform(body,wool);
  const pose=arm(body,-1,wool),carry=arm(body,1,wool);
  const head=group(body,0,1200,0,0,'Head');
  const jaw=skull(head,skinMaterial);
  const follow=neck(head,grey,55,V(0,690,-6),V(0,-162,-35));
  const glass=obsidian(),eyes=sides.map(s=>eye(head,s,glass)),say=lips(head),shades=sunglasses(head);
  const pulse=(t,c,r)=>Math.exp(-(((t-c)/r)**2));
  function animate(t){
    root.visible=t>=34.6;
    if(!root.visible)return;
    const slide=fade(34.6,37.2,t),walking=windowed(34.6,34.95,36.64,37.2,t);
    // The diner still has the fork. Take one discreet step out of its path.
    const aside=fade(44.02,45.13,t),track=fade(45.25,46.08,t),brace=fade(46.91,47.21,t);
    const cross=Math.sin(4*Math.PI*aside);
    root.position.x=.32+3.62*(1-slide)+1.347*aside;
    const phase=(t-34.6)*9.7,step=Math.sin(phase)*walking+.55*cross;
    const look=1-fade(37.08,37.58,t)+windowed(39.79,40.23,41.8,42.46,t);
    const ask=windowed(38.52,39.25,39.66,40.22,t);
    const doubt=windowed(37.71,38.08,38.31,38.62,t)-.53*windowed(38.86,39.15,39.52,39.86,t);
    const lift=windowed(40.295,41.04,41.58,42.44,t);
    const display=windowed(34.6,35.38,36.82,37.58,t);
    const blink=windowed(37.19,37.34,37.39,37.63,t)+windowed(39.67,39.84,39.91,40.13,t)+
      windowed(42.1,42.21,42.25,42.46,t);
    const glare=fade(41.13,42.49,t);
    shoes.forEach((leg,i)=>{
      leg.rotation.z=.245*step*sides[i];
      leg.position.y=-50+walking*32*Math.max(0,sides[i]*Math.cos(phase))+58*Math.max(0,sides[i]*cross);
      leg.position.x=90*sides[i]+182*cross;
    });
    body.position.y=3.8*Math.sin(3.2*t)+15*step*step;
    body.rotation.set(.011+.021*look,-.091-.69*walking-.054*look-.26*aside,.016*step-.062*cross,'YXZ');
    head.rotation.set(.052+.167*look+.028*pulse(t,38.13,.17)-.109*ask+.041*pulse(t,43.05,.13),
      -.087-.116*look+.34*walking-.089*doubt,.006-.1*ask-.015*step,'YXZ');
    head.rotation.x+=.14*aside+.094*track-.071*brace;
    head.rotation.y+=-.21*aside+.18*track-.17*brace;
    head.rotation.z+=.13*track-.155*brace;
    head.position.z=34+17*ask-21*brace+217*Math.sin(head.rotation.x);
    follow();
    glass.map.offset.set(.014*look+.021*doubt,-.054*look+.017*ask);
    for(const gaze of eyes)gaze(blink,look,ask,glare,doubt);
    // “Room / for / de-ssert?” Rounded vowel, closed M, teeth, then
    // the long final stressed vowel. Speech is independent of frame rate.
    const voice=articulation('waiter',t);
    const open=voice?.open||0;
    jaw(open);
    say(open,voice?.round||0,voice?.wide||0);
    pose(lift,display,step);carry(0,0,step);shades(t);
  }
  animate(0);
  return animate;
}
