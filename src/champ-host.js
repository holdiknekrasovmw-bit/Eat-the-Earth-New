import {articulation} from './alien-dialogue.js';
import * as T from 'three/webgpu';
import {V,group,mat,box,ball,ring,cyl,tube,Surface,TAU,fade,mix,clamp,rng,indexedNormals} from './lib.js';
import {stroke,shape,soften} from './figure-mesh.js';
import {batch} from './static.js';
import {track} from './neighbor-motion.js';
import {neck} from './champ-neck.js';

const {sin,cos,abs}=Math,up=V(0,1,0);
const satin=c=>mat(c,.32,.16), lacquer=c=>mat(c,.24,.42), soft=c=>mat(c,.47);
const ink=soft(0x132044),cream=soft(0xfff4db);
const tux=satin(0x075568),silk=satin(0x0c263f),scarlet=satin(0xef3053);
const gold=lacquer(0xffb444),lemon=lacquer(0xffdc80),copper=lacquer(0xc6682a);
const light=new T.MeshBasicMaterial({color:0xfffbe7}),amber=new T.MeshBasicMaterial({color:0xffbd3f});
const bell=(v,w)=>Math.exp(-((v/w)**2));
const sides=[-1,1];
const cue=(points,...keys)=>keys.map(k=>track(points.map(p=>[p[0],p[k]])));

function stripe(p,m,x,y,z,r,w){
  const hoop=ring(p,m,x,y,z,r,w,28,7);
  hoop.rotation.x=Math.PI/2;
  return hoop;
}

// Rounded upper vault, high cheek bones and a very narrow mandible.
// Height, half-width, half-depth and forward offset of each section.
const [faceWidth,faceDepth,offset]=cue([
  [-.397,.002,.006,.147],[-.381,.065,.094,.131],[-.325,.125,.181,.097],
  [-.247,.174,.249,.071],[-.158,.245,.301,.047],[-.066,.324,.33,.022],
  [.036,.384,.378,-.017],[.149,.432,.419,-.036],[.255,.448,.435,-.045],
  [.364,.423,.409,-.057],[.465,.361,.359,-.061],[.532,.269,.264,-.067],
  [.581,.154,.16,-.069],[.602,.056,.06,-.069],[.605,.001,.001,-.069]
],1,2,3);
function relief(x,y){
  const q=abs(x),u=(q-.174)/.143,v=(y-.037-.574*(q-.174))/.111;
  const d=Math.hypot(u,v);
  return .021*bell(q-.229,.089)*bell(y+.091,.072)
    +.017*bell(d-1.005,.231)-.032*bell(d,.81)
    +.019*bell(q,.039)*bell(y+.087,.051)
    -.007*bell(q-.019,.009)*bell(y+.117,.019)
    +.013*bell(q,.085)*bell(y+.292,.055);
}
function faceZ(x,y){
  const w=faceWidth(y);
  return offset(y)+faceDepth(y)*Math.sqrt(Math.max(0,1-(x/w)**2))+relief(x,y);
}
function pixels(size,paint,tile=false){
  const data=new Uint8ClampedArray(size*size*4);
  const random=rng(size+77);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const k=4*(j*size+i);
    paint((i+.5)/size,(j+.5)/size,data,k,random);data[k+3]=255;
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),size,size);
  if(tile)map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=4;map.needsUpdate=true;
  return map;
}
let skinGrain,eyePaint,brocade;
function satinWeave(){
  return brocade??=pixels(128,(u,v,d,k,r)=>{
    const a=u*TAU,b=v*TAU;
    const value=225+9*sin(38*a+.73*cos(31*b))+7*cos(28*b-.95*sin(36*a))
      +9*(r()+r()-1)+6*sin(10*a+9*b);
    d[k]=d[k+1]=d[k+2]=value;
  },true);
}
function fabric(color,roughness=.42){
  const cloth=mat(color,roughness,.126,{vertexColors:true,map:satinWeave()});
  cloth.color.multiplyScalar(1.29);return cloth;
}
function skinFinish(){
  return skinGrain??=pixels(128,(u,v,d,k,r)=>{
    const a=u*TAU,b=v*TAU,m=r()+r()+r()-1.5;
    const bloom=sin(7*a+5*b+1.23*sin(8*a))+cos(9*b-6*a+.6*sin(11*b));
    d[k]=247+7*m+1.1*bloom;d[k+1]=245+11*m+2.1*bloom;d[k+2]=244+12*m+2.5*bloom;
  },true);
}
function skull(parent){
  const skin=new Surface(),cols=112,rows=78;
  const aqua=new T.Color(0x8ac1b3),shade=new T.Color(0x497f82),malar=new T.Color(0x91b4a4);
  const glow=new T.Color(0xb2d1b8),c=new T.Color(),socket=new T.Color(0x3b6268);
  const temple=new T.Color(0x849baa);
  for(let j=0;j<=rows;j++){
    const y=mix(-.397,.605,(1-cos(Math.PI*j/rows))*.5);
    const w=faceWidth(y),d=faceDepth(y),shift=offset(y);
    for(let i=0;i<cols;i++){
      const phi=i*TAU/cols,a=phi-.42*sin(phi),x=sin(a)*w,q=abs(x);
      const depth=cos(a)*d,front=fade(.002,.153,depth),z=shift+depth+relief(q,y)*front;
      const orbit=Math.hypot((q-.174)/.153,(y-.037-.574*(q-.174))/.117);
      c.copy(shade).lerp(aqua,.32+.68*front)
        .lerp(glow,.35*bell(y-.387,.239)*front)
        .lerp(temple,.38*bell(q-.347,.084)*bell(y-.145,.184))
        .lerp(malar,.59*front*bell(q-.231,.133)*bell(y+.113,.097))
        .lerp(socket,.78*front*bell(orbit,.982))
        .lerp(shade,.54*front*bell(y+.114,.023)*bell(q,.035))
        .multiplyScalar(1-.17*bell(orbit-1,.187)*front-.138*bell(y+.26,.036)*front);
      const k=skin.vert(x,y,z,(x+.2*z)*2.86,(y-.37*z)*2.86,c);
      if(j){
        const l=i===0?k+cols-1:k-1;
        skin.quad(l-cols,k-cols,k,l);
      }
    }
  }
  const head=skin.finish(parent,mat(0xffffff,.536,.017,{vertexColors:true,map:skinFinish()}));
  const slits=group(parent);
  for(const s of sides){
    const vents=[[.011,-.092,.0006],[.014,-.101,.0038],[.019,-.113,.0056],
      [.023,-.12,.0041],[.026,-.125,.0005]];
    stroke(slits,0x162e36,vents.map(([q,y,r])=>[q*s,y,faceZ(q,y)+.0025,r]),9,.53);
    stroke(slits,0x91c6ae,vents.map(([q,y,r])=>[(q+.007)*s,y,faceZ(q+.007,y)+.0017,r*.51]),7,.41);
  }
  batch(slits);
  const pos=head.geometry.attributes.position,mandible=[];
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i);
    if(y<-.283)mandible.push(i,y,pos.getZ(i),fade(-.283,-.365,y));
  }
  pos.setUsage(T.DynamicDrawUsage);head.frustumCulled=false;
  return a=>{
    for(let i=0;i<mandible.length;i+=4){
      const d=.017*a*mandible[i+3],k=mandible[i];
      pos.setY(k,mandible[i+1]-d);pos.setZ(k,mandible[i+2]-.22*d);
    }
    pos.needsUpdate=true;
  };
}

// The ceiling strips, audience and gold trim reflected in a dark cornea.
// Move the reflected strip slightly as the host turns and glances aside.
function eyeFinish(){
  if(eyePaint)return eyePaint;
  const map=pixels(192,(u,v,d,k)=>{
    const x=(u-.5)*2.36,y=(v-.5)*2.36,r=Math.hypot(x,y);
    const h=y+.42*x*x+.064*x;
    const vault=bell(h-.56,.31),floor=bell(h+.716,.192);
    const edge=fade(.784,1,r);
    const strip=bell(h-.562,.057)*bell(x+.253,.428);
    const key=bell(h-.372,.095)*bell(x+.453,.116);
    const band=bell(h-.439,.032)*bell(x-.357,.33);
    const trim=bell(h+.572,.016)*bell(x-.04,.651);
    const secondary=bell(h+.459,.022)*bell(x+.077,.398);
    const glint=bell(x+.379,.046)*bell(h-.414,.043);
    const sparkle=strip*.52+key*.77+band*.24+glint*.83;
    d[k]=5+14*vault+4*floor+8*edge+194*sparkle+62*trim+14*secondary;
    d[k+1]=9+23*vault+11*floor+18*edge+236*sparkle+37*trim+47*secondary;
    d[k+2]=18+28*vault+16*floor+22*edge+252*sparkle+13*trim+45*secondary;
  });
  eyePaint=new T.MeshBasicMaterial({vertexColors:true,map});
  return eyePaint;
}
function eyeSocket(parent,s){
  const n=42,rows=20,eye=new Surface(),lid=new Surface();
  const c=new T.Color(),shaded=new T.Color(0x918b9a),lit=new T.Color(0xfdfdff);
  const colors=[0x82afa4,0x689793,0x719b90,0x567676,0x3c555d,0x172833,
    0x101f2e,0x172c35,0x4f756d,0x7bada0,0x89bba7,0x739791,0x78ac9b];
  const columns=[];
  for(let i=0;i<=n;i++){
    const u=sin((i/n-.5)*Math.PI),v=Math.max(0,1-u*u)**.748;
    const x=.174*s+.144*u,y=.037+.083*s*u;
    columns.push({u,v,x,y});
    for(let j=0;j<=rows;j++){
      const e=j/rows;
      c.copy(shaded).lerp(lit,.97-.397*e**6-.318*(1-e)**8-.29*abs(u)**6);
      const k=eye.vert(0,0,0,0,0,c,[0,0,1]);
      if(i&&j)eye.quad(k-rows-2,k-1,k,k-rows-1);
    }
    for(let j=0;j<colors.length;j++){
      const k=lid.vert(0,0,0,0,0,new T.Color(colors[j]));
      if(i&&j&&j!==6)lid.quad(k-colors.length-1,k-1,k,k-colors.length);
    }
  }
  const globe=eye.finish(parent,eyeFinish(),false,false);
  const lids=lid.finish(parent,mat(0xffffff,.54,0,{vertexColors:true,side:T.DoubleSide}),false,false);
  for(const m of [globe,lids]){
    m.frustumCulled=false;m.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
  }
  const {position,uv}=globe.geometry.attributes;
  uv.setUsage(T.DynamicDrawUsage);
  const edge=lids.geometry.attributes.position;
  const loft=[-.004,.003,.006,.007,.006,.004,.004,.009,.011,.009,.008,.003,-.004];
  const offsets=[];
  return (t,blink,gazeX,gazeY,accent)=>{
    const open=1-blink,low=-.1-.783*open,high=-.1+(.975+.06*accent+.059*s*sin(t*2.54))*open;
    for(let i=0;i<=n;i++){
      const {u,v,x,y}=columns[i],k=i*(rows+1),h=.111*v;
      const floor=y+h*low,ceiling=y+h*high;
      const depth=py=>faceZ(x,py)+.002+.079*v*Math.max(0,1-((py-y)/(h||1))**2)**.791;
      for(let j=0;j<=rows;j++){
        const yy=mix(floor,ceiling,j/rows);
        position.setXYZ(k+j,x,yy,depth(yy));
        uv.setXY(k+j,.5+.424*u-.82*gazeX,.5+(yy-y+.043*u*s)/.258-.63*gazeY);
      }
      const under=y-h-.022*v,over=y+h+.029*v;
      offsets[0]=under;offsets[1]=mix(under,floor,.27);offsets[2]=mix(under,floor,.58);
      offsets[3]=floor-.011*v;offsets[4]=floor-.005*v;offsets[5]=floor;
      offsets[6]=ceiling;offsets[7]=ceiling+.006*v;offsets[8]=ceiling+.01*v;
      offsets[9]=ceiling+.016*v;offsets[10]=mix(offsets[9],over,.31);
      offsets[11]=mix(offsets[9],over,.76);offsets[12]=over;
      for(let j=0;j<colors.length;j++){
        const py=offsets[j];
        edge.setXYZ(i*colors.length+j,x,py,depth(py)+loft[j]*v);
      }
    }
    position.needsUpdate=uv.needsUpdate=edge.needsUpdate=true;
    indexedNormals(lids.geometry);
  };
}

// Time, jaw opening, smile width. Stops and closures are explicit so
// scrubbing over the silent beat before "somebody" holds the same grin.
const [jaw,width]=cue([
  [17,.42,1],[18,.24,.97],[18.45,.08,.88],
  [18.6,.37,.65],[18.78,.2,.81],[18.95,.63,.86],[19.13,.16,1],
  [19.27,.83,1],[19.49,.24,1.04],[19.63,.4,.91],[19.79,.14,.84],
  [19.91,.26,.91],[20.1,.72,.94],[20.26,.15,.99],[20.4,.43,.76],
  [20.55,.3,1.04],[20.69,.48,.67],[20.82,.16,.85],[21.04,.64,.57],
  [21.22,.25,1],[21.42,.57,.79],[21.57,.09,.95],[21.77,.35,1.07],
  [21.9,.14,1],[22.04,.58,.87],[22.19,.11,.78],[22.34,.82,1],
  [22.48,.035,.97],[22.59,.34,1.03],[22.75,.44,.71],[22.91,.16,.81],
  [23.05,.33,.94],[23.15,.03,.95],[23.42,.211,1.06],[23.79,.29,1.085],
  [23.96,.08,1],[24.18,.83,.82],[24.39,0,.83],[24.54,.77,.69],
  [24.77,.34,1.08],[24.97,.12,.98],[25.14,.56,1.03],[25.31,.11,.96],
  [25.43,.39,.96],[25.61,.12,.68],[25.76,.44,.81],[25.91,.11,.9],
  [26.16,.98,.93],[26.56,.83,1.04],[26.81,.42,1.06],[26.95,.19,1.08],
  [27.42,.43,1.07],[28.35,.26,1.08],[29.4,.31,1.06]
],1,2);
// A very small asymmetric smile, with a held beat between the two
// statements. The lip rolls close over a recessed, toothless mouth.
function mouth(parent){
  const lip=new Surface(),n=42;
  const hues=[0x75a395,0x749b8c,0x94bdab,0x375157,0x1a1a2a,
    0x583141,0x895561,0x242031,0x111623,0x223138,0x45675e,0x77aa9b];
  const cols=[];
  for(let i=0;i<=n;i++){
    const u=2*i/n-1,v=Math.sqrt(Math.max(0,1-u*u));
    cols.push({u,v});
    for(let j=0;j<hues.length;j++){
      const k=lip.vert(0,0,0,0,0,new T.Color(hues[j]),[u*.39,-.25,1]);
      if(j&&i)lip.quad(k-hues.length-1,k-1,k,k-hues.length);
    }
  }
  const m=lip.finish(parent,mat(0xffffff,.68,0,{vertexColors:true,side:T.DoubleSide}),false,false);
  m.frustumCulled=false;
  const pos=m.geometry.attributes.position;pos.setUsage(T.DynamicDrawUsage);
  const shine=[-.003,.004,.009,.007,.003,.003,.004,.003,.002,.004,.006,-.003];
  return (t,a,w)=>{
    const smile=.41+.59*bell(t-23.54,.303)+.38*fade(26.23,27.07,t);
    let k=0;
    for(const {u,v} of cols){
      const x=.118*w*u;
      const line=-.189+smile*w*(.034*u*u+.013*u);
      const high=line+(.003+.014*a)*v,low=line-(.004+.064*a)*v;
      const gap=high-low,tongue=low+gap*.278*fade(.17,.74,a)*Math.max(0,1-u*u*2.46);
      const rows=[low-.017*v,low-.012*v,low-.006*v,low,low+.017*gap,
        low+.033*gap,tongue,tongue,mix(tongue,high,.54),high,high+.005*v,high+.014*v];
      for(let j=0;j<rows.length;j++){
        const y=rows[j];pos.setXYZ(k++,x,y,faceZ(x,y)+.0021+shine[j]*v);
      }
    }
    pos.needsUpdate=true;
  };
}

// Horizontal sections through the jacket, from cutaway hem to neckline.
const [coatX,coatZ]=cue([
  [-.117,.282,.196],[-.075,.318,.216],[.23,.268,.204],[.485,.353,.242],
  [.651,.428,.247],[.735,.404,.229],[.791,.313,.201],[.85,.149,.133]
],1,2);
const chest=(x,y)=>coatZ(y)*Math.sqrt(Math.max(0,1-(x/coatX(y))**2));
function suit(p){
  const body=new Surface(),n=56,base=new T.Color(0x096279),lightFold=new T.Color(0x086a76);
  const dye=new T.Color();
  for(let j=0;j<=35;j++){
    const y=mix(-.117,.85,j/35);
    for(let i=0;i<n;i++){
      const a=i/n*TAU,x=coatX(y)*sin(a);
      const front=fade(0,.82,cos(a));
      const gathers=.0046*bell(y-.256,.127)*sin(76*y+23*abs(x));
      const shoulder=.014*bell(y-.681,.089)*bell(abs(x)-.289,.069);
      const fold=bell(abs(x)-.14,.012)*fade(.38,.48,y);
      const z=coatZ(y)*cos(a)+front*(gathers+shoulder-.005*fold);
      dye.copy(base).lerp(lightFold,.33+.28*sin(5*a)).multiplyScalar(
        (.93-.36*fade(.66,.903,y))*(1-.25*fold+gathers*29)*(.9+.1*cos(21*a+5*y)));
      const k=body.vert(x,y,z,(x+.64*z)*3.6,(y-.22*z)*3,dye);
      if(j){const l=i?k-1:k+n-1;body.quad(l-n,k-n,k,l)}
    }
  }
  body.finish(p,fabric(0xffffff));
  cyl(p,cream,0,.85,0,.181,.094,28,.146);
  ball(p,silk,0,-.059,0,.312,.135,.21,28);
  // Pleated bib and the folded silk lapels have independent contours.
  const [inner,outer]=cue([
    [.243,.002,.002],[.393,.058,.152],[.596,.125,.291],[.659,.146,.342],
    [.676,.151,.259],[.753,.175,.304],[.833,.155,.16]
  ],1,2);
  const detail=(p,m,x0,x1,lift,bulge)=>{
    const cloth=new Surface();
    for(let j=0;j<=46;j++){
      const y=mix(.243,.833,j/46);
      for(let i=0;i<=12;i++){
        const a=i/12,x=mix(x0(y),x1(y),a),z=chest(x,y)+lift+bulge*sin(a*Math.PI);
        const glow=.9+.13*sin(a*5.1)-.16*bell(a-.93,.09)-.11*bell(a,.1);
        const k=cloth.vert(x,y,z,x*4.4+.82*y,y*3.4-x*.59,glow);
        if(i&&j)cloth.quad(k-14,k-13,k,k-1);
      }
    }
    const weave=fabric(m,.312);weave.side=T.DoubleSide;
    cloth.finish(p,weave);
  };
  detail(p,0xfff3d7,y=>-inner(y),inner,.01,.01);
  for(const s of sides){
    detail(p,0x0c4056,s<0?y=>-outer(y):inner,s<0?y=>-inner(y):outer,.017,.016);
    for(const [edge,r,hue] of [[outer,.009,gold],[inner,.005,lemon]]){
      const pts=Array.from({length:59},(_,j)=>{
        const y=mix(.245,.829,j/58),x=s*edge(y);return [x,y,chest(x,y)+.02];
      });
      tube(p,hue,pts,r,58,6);
    }
    for(let i=1;i<=3;i++){
      const x=i*s*.028;
      tube(p,cream,[.505,.633,.762].map(y=>[x,y,chest(x,y)+.02]),.005);
    }
    // Tiny pick stitches follow the rolled silk edge at an even offset.
    for(let i=0;i<25;i++){
      const y=.355+.0184*i;
      const stitch=[0,.0045,.009].map(t=>{
        const h=y+t,x=s*(inner(h)+.014);
        return [x,h,chest(x,h)+.0254,t===.0045?.0016:.0007];
      });
      stroke(p,0x86a9a2,stitch,5);
    }
    for(const y of [.01,.124,.236]){
      const x=s*.096,z=chest(x,y);
      ball(p,copper,x,y,z+.005,.033,.033,.015,14);
      ball(p,gold,x,y+.004,z+.012,.026,.026,.015,14);
    }
    // Bow tie wings flare from the central cabochon.
    const wing=group(p,.022*s,.794,.244,s*.26);
    const ribbon=new Surface();
    for(let j=0;j<=16;j++){
      const v=sin(j*Math.PI/32),r=(.028+.057*v)*Math.sqrt(1-v**16);
      for(let i=0;i<24;i++){
        const a=i*TAU/24;
        const crease=.5+.5*cos(a*4+.4*v);
        const k=ribbon.vert(.18*s*v,.013*v+cos(a)*r,r*sin(a)*(.57+.21*crease),
          1.03*v,.51*cos(a),(.46+.54*v)*(.68+.32*crease));
        if(j){
          const l=i?k-1:k+23;
          if(s<0)ribbon.quad(l-24,k-24,k,l);else ribbon.quad(k-24,l-24,l,k);
        }
      }
    }
    const bow=fabric(0xb91e38,.32);bow.side=T.DoubleSide;ribbon.finish(wing,bow);
    for(const d of sides)stroke(wing,0x820d29,[
      [.024*s,d*.012,.023,.001],[.052*s,d*.019,.029,.004],
      [.086*s,d*.031,.032,.005],[.138*s,d*.047,.038,.0005]
    ],7);
  }
  box(p,gold,0,.797,.26,.091,.11,.091,.027,2);
  ball(p,scarlet,0,.797,.306,.029,.035,.015,20);
  ball(p,cream,-.009,.81,.32,.006,.007,.003);
  for(const y of [.47,.555,.64,.725]){
    ball(p,silk,0,y,chest(0,y)+.016,.019,.019,.011,14);
    ball(p,gold,0,y,chest(0,y)+.025,.009);
  }
  const pin=group(p,.213,.626,chest(.213,.626)+.042,.29);
  ball(pin,gold,0,0,0,.039,.039,.038,18);
  stripe(pin,lemon,0,0,0,.063,.007).rotation.set(1.21,0,.41);
  ball(pin,cream,-.012,.014,.033,.009);
  ball(pin,lemon,.059,.034,.018,.008);
  const pocket=group(p,.257,.431,chest(.257,.431)+.011,.65);
  pocket.rotation.z=.128;
  for(let i=0;i<3;i++)box(pocket,scarlet,(i-1)*.029,.017-.007*i,0,.06,.077,.009,.003).rotation.z=.51-.22*i;
  box(pocket,tux,0,-.008,.007,.183,.052,.027,.009);
  box(pocket,gold,0,.014,.025,.173,.008,.009,.003);
  batch(p);
}

// A levitating broadcast microphone with a ribbed grille and an on-air lamp.
function microphone(p){
  const mic=group(p);
  box(mic,copper,0,0,-.008,.225,.321,.163,.081,3);
  box(mic,gold,0,.002,.006,.226,.317,.169,.081,3);
  const grille=new Surface();
  const wire=pixels(128,(u,v,d,k,random)=>{
    const a=TAU*u*12,b=TAU*v*12;
    const woven=cos(a+b)+cos(a-b),spark=bell(woven-1.34,.51);
    const gain=1+.21*woven+1.43*spark+.19*random();
    d[k]=gain*22;d[k+1]=gain*43;d[k+2]=gain*59;
  },true);
  for(let j=0;j<=24;j++){
    const v=sin((j/24-.5)*Math.PI),y=.012+.133*v;
    const w=.108*Math.sqrt(Math.max(0,1-v**6));
    for(let i=0;i<=24;i++){
      const a=(i/24-.5)*Math.PI;
      const x=w*sin(a),z=.029+.073*cos(a)*(1-v**6)**.44;
      const k=grille.vert(x,y,z,a*.72,y*9.5,.74+.26*cos(a));
      if(i&&j)grille.quad(k-26,k-25,k,k-1);
    }
  }
  grille.finish(mic,mat(0xffffff,.46,.13,{vertexColors:true,map:wire}));
  for(let i=-4;i<=4;i++){
    const v=i*.204,w=.109*Math.sqrt(1-v**6),y=.012+.133*v;
    const rail=Array.from({length:13},(_,k)=>{
      const a=(k/12-.5)*Math.PI;
      return [w*sin(a),y,.033+.077*cos(a)*(1-v**6)**.44];
    });
    tube(mic,lemon,rail,.0069,20,8);
  }
  box(mic,gold,0,.013,.112,.028,.238,.017,.007);
  box(mic,copper,0,.013,.12,.008,.216,.004,.002);
  ball(mic,gold,0,-.004,.12,.041,.041,.011,20);
  ball(mic,silk,0,-.004,.128,.034,.034,.009,20);
  ball(mic,scarlet,0,-.004,.137,.023,.023,.009,20);
  ring(mic,lemon,0,-.004,.146,.031,.0038).scale.y=.32;
  ball(mic,light,-.007,.003,.147,.005);
  for(const s of sides){
    cyl(mic,copper,.128*s,0,0,.035,.056,24).rotation.z=Math.PI/2;
    cyl(mic,lemon,.152*s,0,0,.024,.015,24).rotation.z=Math.PI/2;
    box(mic,silk,.16*s,0,0,.004,.032,.005,.002).rotation.x=.44;
    for(let i=0;i<3;i++)box(mic,silk,s*(.019+.022*i),.146-.006*i,.039,
      .008,.014,.055,.003).rotation.x=.487;
  }
  tube(mic,gold,[[-.137,0,0],[-.137,-.148,0],[-.104,-.187,0],[0,-.193,0],
    [.104,-.187,0],[.137,-.148,0],[.137,0,0]],.014,36,10);
  cyl(mic,tux,0,-.246,0,.045,.094,22,.033);
  for(let i=0;i<3;i++)stripe(mic,copper,0,-.217-i*.009,0,.038,.003);
  const base=shape(mic,0xfdb548,soften([
    [-.346,.031,.031],[-.328,.081,.081],[-.313,.098,.098],
    [-.301,.094,.094],[-.281,.052,.052],[-.266,.041,.041]
  ],.009),24);
  base.material=mat(0xffffff,.25,.42,{vertexColors:true});
  stripe(mic,lemon,0,-.245,0,.042,.009);
  stripe(mic,light,0,-.314,0,.096,.005);
  stripe(mic,amber,0,-.367,0,.054,.006);
  stripe(mic,light,0,-.398,0,.027,.004);
  batch(mic);
  return mic;
}

// Two-bone solver. The elbow pole is kept down and out as the wrists
// cross the shoulder line. Leg poles are forward for the side steps.
function limb(root,tip,joint,axis,length,upper,lower){
  const aim=V(),pole=V(),mid=V(),dir=V();
  function pose(piece,a,b){
    piece.position.copy(a);
    piece.scale.y=dir.subVectors(b,a).length();
    piece.quaternion.setFromUnitVectors(up,dir.normalize());
  }
  return ()=>{
    const d=aim.subVectors(tip,root).length();
    aim.normalize();
    pole.copy(axis).addScaledVector(aim,-aim.dot(axis)).normalize();
    mid.lerpVectors(root,tip,.5).addScaledVector(pole,Math.sqrt(Math.max(0,length**2-.25*d*d)));
    pose(upper,root,mid);pose(lower,mid,tip);
    joint.position.copy(mid);
  };
}
function leg(p,s){
  const hip=V(.146*s,-.067,0),thigh=group(p),shin=group(p),shoe=group(p);
  const knee=ball(p,silk,0,0,0,.11,.11,.111,16);
  cyl(thigh,silk,0,.5,0,.134,1,18,.11);
  cyl(shin,silk,0,.5,0,.11,1,18,.105);
  cyl(shin,tux,0,.92,0,.112,.16,18);
  ball(shoe,silk,0,-.033,.061,.13,.079,.208,22);
  ball(shoe,ink,0,-.082,.063,.13,.032,.211,20);
  ball(shoe,lemon,0,.021,.091,.087,.018,.038,14);
  batch(shin);batch(shoe);
  const solve=limb(hip,shoe.position,knee,V(s*.14,0,1),.369,thigh,shin);
  return step=>{
    const phase=(step+(s>0?1:0))*.5,i=Math.floor(phase),a=phase-i;
    const start=i*2-(s>0?1:0);
    const from=start<=1?0:start===6?6:start-.5,to=start<0?0:start>=4?6:start+1.5;
    const plant=mix(from,to,fade(0,.5,a)),swing=sin(Math.PI*clamp(a/.5,0,1));
    const offset=(step-plant)*1.82/6;
    shoe.position.set(.181*s+offset*cos(p.rotation.y),-.786+.097*swing,
      .031*swing+offset*sin(p.rotation.y));
    shoe.rotation.set(-swing*.142,.24*s,-.084*swing);
    solve();
  };
}

// Each gloved finger has a continuous set of cross-sections. Bending
// the joints changes their tangents, including the rounded finger pads.
function glove(p,s){
  const hand=group(p),palm=group(hand);
  const hue=0xfff4db;
  shape(palm,hue,soften([
    [-.129,.052,.047,0,0,.89,.71],[-.09,.057,.045,0,0,.91,.83],
    [-.051,.079,.044,.001,-s*.008,.86,.97],[-.003,.099,.048,.003,-s*.008,.82],
    [.043,.103,.038,0,-s*.004,.83],[.068,.096,.033,.001,0,.78],
    [.083,.081,.027,.002,0,.89,.91],[.091,.028,.016,.002,0,.96,.85]
  ],.012),24,(v,c,x,z)=>{
    const pad=bell(x*s+.491,.398)*bell(v.y+.022,.045);
    v.z+=.012*pad*fade(0,1,z);
    c.multiplyScalar(1-.08*pad-.119*bell(v.y-.066,.019));
  });
  const palmLine=(a,b,c)=>stroke(palm,0xe8c7af,[a,b,c],8);
  palmLine([-.048*s,.047,.038,.0003],[.012*s,.037,.045,.0021],[.066*s,.043,.037,.0003]);
  palmLine([-.069*s,.024,.041,.0003],[-.03*s,.002,.055,.0021],[-.015*s,-.035,.048,.0003]);
  batch(palm);
  const fingers=new Surface(),n=14,sections=20;
  const col=new T.Color(),fingerBase=new T.Color(hue);
  for(let digit=0;digit<5;digit++){
    for(let j=0;j<=sections;j++){
      const q=j/sections;
      const gain=.81+.19*fade(.015,.32,q)-.083*bell(q-.4,.038)-.092*bell(q-.72,.03);
      for(let i=0;i<n;i++){
        col.copy(fingerBase).multiplyScalar(gain*(.957+.043*cos(TAU*i/n)));
        const k=fingers.vert(0,0,0,0,0,col);
        if(j){const l=i?k-1:k+n-1;fingers.quad(l-n,k-n,k,l)}
      }
    }
  }
  const surface=fingers.finish(hand,mat(0xffffff,.63,0,{vertexColors:true}));
  surface.frustumCulled=false;
  const g=surface.geometry,pos=g.attributes.position;
  pos.setUsage(T.DynamicDrawUsage);g.attributes.normal.setUsage(T.DynamicDrawUsage);
  const side=V(),normal=V(),tangent=V(),center=V(),point=V(),base=V();
  const lengths=[.139,.152,.14,.111,.142];
  function pose(t,pointing,clap,present,holding){
    let k=0;
    for(let digit=0;digit<5;digit++){
      const thumb=digit===4;
      const curl=mix(.222+.062*digit+.145*sin(t*4+.18*digit+s),.096,clap);
      const grip=holding*(thumb?.62:.92)+(thumb?.664*pointing:digit?pointing:0);
      const length=lengths[digit];
      const spread=thumb?-s*(.969-.443*pointing+.132*cos(t*3.2)):
        s*(digit-1.5)*(.176+.037*present-.121*grip-.097*clap);
      const start=thumb?.038:.094;
      const bend=thumb?.31+.5*pointing:mix(curl,1.07,grip)-.114*pointing*(digit===0);
      const fan=thumb?1:1-.75*grip;
      if(thumb)center.set(-s*.062,-.025,.017);
      else center.set(s*(digit-1.5)*.045,.049-.006*abs(digit-1),-.001);
      const r=thumb?.034:.0275-.00131*digit;
      const fingerSide=sin(spread),fingerUp=cos(spread);
      side.set(fingerUp,-fingerSide,0);
      for(let j=0;j<=sections;j++){
        const q=j/sections,knuckle=fade(.31,.54,q),tip=fade(.565,.772,q);
        const angle=start+bend*(.49+.42*knuckle+.37*tip)+grip*(.64+.69*knuckle+.58*tip);
        tangent.set(fingerSide*cos(angle),fingerUp*cos(angle),sin(angle));
        normal.crossVectors(side,tangent).normalize();
        if(j)center.addScaledVector(tangent,length/sections);
        const section=1-.089*q+.05*bell(q-.398,.088)+.029*bell(q-.66,.069);
        const cap=Math.sqrt(Math.max(.0001,1-clamp((q-.823)/.177,0,1)**2));
        const radius=r*section*cap*(thumb?1+.417*(1-q)**2:1+.31*bell(q,.212));
        base.copy(center);base.x+=s*.005*fan*sin(q*Math.PI);
        for(let i=0;i<n;i++){
          const a=i*TAU/n;
          point.copy(base).addScaledVector(side,radius*sin(a)).addScaledVector(normal,radius*cos(a)*.93);
          pos.setXYZ(k++,point.x,point.y,point.z);
        }
      }
    }
    pos.needsUpdate=true;indexedNormals(g);
  }
  return {hand,pose};
}

// One sleeve bends continuously about the elbow. Carry each ring's frame
// along the arm and gather fabric at the elbow and above the cuff.
function sleeve(p,shoulder,elbow,wrist){
  const cloth=new Surface(),rings=36,n=20,col=new T.Color();
  const seam=new T.Color(0x58bfc5),jacket=new T.Color(0x096279);
  const steps=[];
  for(let j=0;j<=rings;j++){
    const a=j/rings,t=mix(-.115,.923,a);
    const folds=bell(t-.5,.085)+.61*bell(t-.75,.093);
    const r=t<0?.133*Math.sqrt(1-(t/.118)**2):
      .124-.042*t+.014*bell(t-.035,.115)+.009*bell(t-.673,.16);
    steps.push({t,folds,r});
    for(let i=0;i<n;i++){
      const theta=i*TAU/n;
      const crease=sin(103*t+2.17*cos(theta)+.254*sin(theta*3));
      col.copy(jacket).lerp(seam,.095*cos(theta)**8)
        .multiplyScalar((.82+.131*crease*folds)*(.9+.1*sin(theta))*(1-.12*bell(t-.91,.035)));
      const k=cloth.vert(0,0,0,theta*.31+t*.18,t*2.8,col);
      if(j){const l=i?k-1:k+n-1;cloth.quad(l-n,k-n,k,l)}
    }
  }
  const surface=cloth.finish(p,fabric(0xffffff,.417));
  surface.frustumCulled=false;
  const g=surface.geometry,pos=g.attributes.position;
  pos.setUsage(T.DynamicDrawUsage);g.attributes.normal.setUsage(T.DynamicDrawUsage);
  const a=V(),b=V(),side=V(),normal=V(),center=V(),out=V(),tangent=V();
  return ()=>{
    a.subVectors(elbow.position,shoulder);
    b.subVectors(wrist,elbow.position);
    let k=0;
    normal.set(0,0,1);
    for(const {t,folds,r} of steps){
      const v=clamp((t-.352)/.296,0,1);
      const f=Math.max(0,t-.648)+.148*v*v;
      center.copy(shoulder).addScaledVector(a,2*(t-f)).addScaledVector(b,2*f);
      tangent.lerpVectors(a,b,v).normalize();
      side.crossVectors(tangent,normal);
      if(side.lengthSq()<.00001)side.crossVectors(tangent,up);
      side.normalize();normal.crossVectors(side,tangent).normalize();
      for(let i=0;i<n;i++){
        const theta=i*TAU/n;
        const d=r+.0068*folds*sin(103*t+2.17*cos(theta)+.254*sin(theta*3));
        out.copy(center).addScaledVector(side,d*sin(theta)).addScaledVector(normal,d*cos(theta));
        pos.setXYZ(k++,out.x,out.y,out.z);
      }
    }
    pos.needsUpdate=true;indexedNormals(g);
  };
}
const [reach,rise,forward,tilt]=cue([
  [16.6,.47,.31,.12,-1.9],[17.23,.98,.71,.13,-1.25],[17.72,.969,1.24,.118,-.78],
  [18.13,.849,1.036,.293,-.39],[18.53,.655,.716,.46,-.22],[18.88,.775,1.18,.355,.08],
  [19.33,.763,1.243,.289,.146],[19.62,.738,1.108,.379,-.11],
  [20.04,.835,.882,.52,-.76],[20.5,.687,.76,.535,-1.35],
  [20.99,.93,1.021,.36,-.93],[21.63,1.13,.866,.201,-1.22],
  [22.24,.938,.854,.298,-.98],[22.98,.648,.733,.45,-.45],
  [23.6,.422,.583,.548,.5],[24.18,.685,.91,.526,-.42],
  [24.62,.79,1.127,.322,-.53],[25.24,.46,.763,.564,.285],
  [25.75,.422,.55,.469,.68],[26.22,1.054,1.019,.475,-1.08],
  [26.89,1.088,.828,.452,-1.37],[27.45,.951,.761,.562,-1.568],
  [28.1,.949,.691,.495,-1.31]
],1,2,3,4);
function arm(p,s){
  const shoulder=V(.363*s,.625,0),wrist=V(),upper=group(p),lower=group(p);

  const joint=group(p),coat=sleeve(p,shoulder,joint,wrist);
  cyl(lower,gold,0,.793,0,.097,.033,24);
  cyl(lower,lemon,0,.741,0,.096,.011,24);
  cyl(lower,copper,0,.824,0,.092,.018,24);
  cyl(lower,cream,0,.911,0,.081,.181,24,.069);
  cyl(lower,soft(0xf0dbbd),0,.852,0,.083,.026,24);
  cyl(lower,cream,0,.97,0,.074,.041,24);
  ball(lower,gold,.071*s,.921,.024,.014,.032,.014,14);
  ball(lower,scarlet,.08*s,.926,.027,.008,.018,.009,12);
  batch(lower);
  const solve=limb(shoulder,wrist,joint,V(.68*s,-1,-.41),.436,upper,lower);
  const {hand,pose}=glove(p,s);
  hand.scale.set(.963,1.097,.965);
  const clapRotation=new T.Euler(),clapPose=new T.Quaternion();
  return (t,flourish,applause,beat)=>{
    const point=fade(18.42,18.73,t)-fade(19.48,20.04,t),a=t+(s<0?.081:0);
    let x=reach(a),y=rise(a),z=forward(a),roll=tilt(a);
    const present=fade(25.63,26.21,t),holding=s<0?1-fade(24.08,24.23,t):0;
    if(s<0){
      const low=fade(17.47,18.31,t)-present;
      const aside=fade(19.61,20.74,t)-fade(22.15,23.43,t);
      x=mix(x,.721+.073*cos(4*t)+.32*aside,low);
      y=mix(y,.387+.083*sin(4*t)+.383*aside,low);
      z=mix(z,.33-.064*aside,low);
      roll=mix(roll,-1.41-.43*cos(t*3.71)+.51*aside,low);
      y+=.235*present;
      roll+=.66*present;
      const grip=1-fade(24.16,24.49,t),wind=bell(t-23.94,.174),throwing=fade(23.98,24.23,t);
      x=mix(x,.447+.074*sin(4*t)+.116*aside-.135*wind+.44*throwing,grip);
      y=mix(y,.765+.063*cos(4*t)+.101*aside-.182*wind+.327*throwing,grip);
      z=mix(z,.418+.034*cos(5.2*t),grip);
      roll=mix(roll,-1.39+.142*sin(3*t)+.314*wind-.652*throwing,grip);
    }
    const flinch=bell(t-25.46,.145);
    y+=.215*flinch;z+=.048*flinch;roll+=.368*flinch;
    const twist=.37*flourish+.136*sin(t*3.1);
    hand.position.set(s*mix(x,.049+.335*beat,applause),
      mix(y,.748+.066*beat+.047*sin(5*t)-.044*s,applause),
      mix(z,.568-.058*beat+.024*s,applause));
    hand.rotation.set(.091-.31*point,-s*twist,s*roll,'YXZ');
    // Roll the palms in first, then incline them across one another in
    // the plane of contact, so the fingers don't pass through the hands.
    clapRotation.set(.394+.31*s,-s*(Math.PI*.5-.25*beat),0,'XYZ');
    hand.quaternion.slerp(clapPose.setFromEuler(clapRotation),applause);
    pose(t,s>0?point:0,applause,present,holding);
    wrist.set(0,-.088,0).applyQuaternion(hand.quaternion).add(hand.position);
    solve();coat();
    return hand;
  };
}

const lift=track([[16.5,-2.46],[16.84,-1.83],[17.47,.127],[17.74,-.054],[18.07,.012],[18.31,0],
  [34.44,0],[34.56,.06],[34.98,-2.48]]);
const [nod,lean,turn]=cue([
  [16.7,.27,-.23,-.59],[17.46,-.18,.076,.117],[17.84,.132,-.093,-.029],
  [18.41,.021,.054,-.089],[18.94,.205,-.077,.092],[19.33,.029,-.139,.098],
  [19.85,.114,.029,.007],[20.25,.189,.059,-.117],[20.89,-.064,-.002,.027],
  [21.51,.022,-.115,.176],[22.28,.161,.097,-.119],[22.99,.047,.111,-.063],
  [23.61,.179,-.038,.018],[23.96,.301,-.167,.019],[24.18,-.047,.094,-.023],
  [24.75,.056,.133,-.098],[25.13,.172,-.031,.025],[25.82,.327,-.148,.142],
  [26.23,-.125,.094,.078],[26.91,.11,.079,.146],[27.45,.209,-.13,.282],
  [28.42,.14,.052,.162],[29.46,.07,.067,.116]
],1,2,3);
const blinks=[17.78,19.65,21.63,23.32,25.71,27.84,30.13,32.4,34.39];

export function host(scene){
  const stage=group(scene,0,0,-1.9,0,'Championship host');
  const actor=group(stage),chest=group(actor),head=group(chest,0,1.32,0);
  const legs=sides.map(s=>leg(actor,s));
  suit(group(chest));
  const chin=skull(group(head));
  const follow=neck(head,0x81b2a4,.083,V(0,.811,-.013),V(0,-.205,-.062));
  chest.scale.x=.847;head.scale.x=1.147;
  const eyes=sides.map(s=>eyeSocket(head,s)),say=mouth(head);
  const hands=sides.map(s=>arm(chest,s)),mic=microphone(stage);
  mic.name='Announcer microphone';
  const release=24.155,launch=V(),rotation=V(),handle=V();
  stage.visible=false;
  function animate(t){
    stage.visible=t>=16.5&&t<35;
    if(!stage.visible)return;
    const side=fade(24.15,26.03,t),step=side*6,high=lift(t);
    const clap=fade(27.91,28.51,t),phase=TAU*(3.13*(t-28.51)+.098*sin(3*t));
    const beat=(.5-.5*cos(phase))**1.23*(1-.76*bell(t-31.06,.56));
    const bounce=bell(t-17.47,.228)-.48*bell(t-17.78,.16)+.29*bell(t-26.25,.201);
    const accent=bell(t-18.98,.38)+bell(t-20.95,.36)+bell(t-22.42,.28)+
      bell(t-23.65,.27)+bell(t-24.21,.24)+bell(t-26.36,.49);
    const breathe=.014*sin(4.1*t)-.012*accent+.016*clap*sin(phase*.5);
    const dip=.083*bell(t-23.94,.223)+.162*bell(t-25.778,.278);
    const hop=.049*sin(Math.PI*step)**2;
    stage.position.y=high;
    actor.position.x=-1.82*side;
    actor.rotation.y=.476*side;
    for(const move of legs)move(step);
    const watchFall=fade(24.16,24.69,t)-fade(24.7,25.35,t),impact=bell(t-25.46,.137);
    chest.position.set(.032*sin(t*2.57)-.09*bell(t-25.9,.397)-.135*impact,breathe+hop-dip-.091*impact,-.062*impact);
    chest.rotation.set(.031+.069*accent+.58*dip,.047*sin(t*2.87),.21*lean(t)+.024*cos(t*4),'YXZ');
    const voice=articulation('host',t)||articulation('earth',t);
    const open=(voice ? .055+.87*voice.open : t>=18.45&&t<=26.67 ? .055 : jaw(t))+clap*.083*(1+sin(5*t));
    head.scale.y=1+.005*open+.017*bounce;
    head.position.y=1.391-.004*open+.013*sin(4*t);
    head.rotation.set(.075+.49*nod(t)-chest.rotation.x+.011*sin(t*5.1)+clap*.022*sin(phase*.5),
      turn(t)-chest.rotation.y+.037*cos(t*4.35),lean(t)*.54+clap*.037*sin(t*4),'YXZ');
    head.rotation.x+=.192*impact-.49*watchFall;
    head.rotation.y+=.27*watchFall+.35*bell(t-31.31,.602);
    head.rotation.z+=.19*impact;
    // Nod about the joint behind the jaw, not through the skull center.
    head.position.z=.036+.261*sin(head.rotation.x);
    follow();
    let blink=0;
    for(const time of blinks)blink+=bell(t-time,.077);
    blink+=bell(t-25.412,.087);
    const watch=fade(26.56,27.44,t)-.73*fade(29.31,30.71,t);
    for(const move of eyes)move(t,blink,-.039*turn(t)+.018*watch,.04*(nod(t)-.146)-.017*watch,accent);
    const grin=voice ? .955+.094*voice.wide-.35*voice.round : width(t);
    say(t,open,grin);chin(open);
    const glove=hands[0](t,side,clap,beat);
    hands[1](t,side,clap,beat);
    mic.visible=t<25.16;
    if(t<=release){
      // Pin the handle inside the fingers, without inheriting the scale
      // of the glove or the host's narrow suit.
      actor.updateMatrix();chest.updateMatrix();glove.updateMatrix();
      mic.rotation.set(-.151+.06*sin(t*3.65),-.216+.06*sin(4*t),-.156+.058*sin(2.84*t)+.41*fade(24,release,t));
      mic.position.set(0,.039,.079).applyMatrix4(glove.matrix).applyMatrix4(chest.matrix).applyMatrix4(actor.matrix);
      mic.position.add(handle.set(0,.251,0).applyQuaternion(mic.quaternion));
    }else if(mic.visible){
      const a=t-release;
      mic.position.copy(launch);
      mic.position.x-=4.79*a;mic.position.y+=a*(3.76-4.91*a);mic.position.z+=.39*a;
      mic.rotation.set(rotation.x+2.1*a,rotation.y+1.41*a,rotation.z+9.05*a);
    }
  }
  // Sample the release pose once, including for a seek into mid-flight.
  animate(release);launch.copy(mic.position);rotation.setFromEuler(mic.rotation);
  stage.visible=false;
  return animate;
}
