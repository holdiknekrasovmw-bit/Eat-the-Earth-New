import {CatmullRomCurve3} from 'three/webgpu';
import {V,group,box,fade,mix,TAU} from './lib.js';
import {color,dark,lit,oval,seam,sides} from './figure-mesh.js';
import {lay,panel,buttonAt,fasten} from './figure-tailor.js';

const brass=0xe5a444,amber=0xd19854,denim=0x46586c;
const edge=0x233344,thread=0xe9bb7a;

// Flat twill tape. Parallel-transport the broad side over the shoulder
// and round the two woven edges. Brass hardware sits on the webbing.
function suspender(g,points){
  const path=new CatmullRomCurve3(points.map(p=>V(...p)));
  const side=V(1,0,0),normal=V(),p=V(),rows=[];
  const count=49;
  for(let i=0;i<=count;i++){
    const t=i/count,tangent=path.getTangentAt(t);
    side.addScaledVector(tangent,-tangent.dot(side)).normalize();
    normal.crossVectors(side,tangent).normalize();
    const center=path.getPointAt(t);
    rows.push({center,across:side.clone(),normal:normal.clone()});
  }
  function sample(u,v,z=0){
    const row=rows[Math.round(v*count)],f=u*2-1;
    return p.copy(row.center).addScaledVector(row.across,24*f).addScaledVector(row.normal,z-3*f*f).toArray();
  }
  // Use explicit rear and edge bands so the strap is readable on the
  // back as well as the front.
  let sampleAt=(u,v,paint)=>{
    paint.multiplyScalar(1-.18*fade(.83,.99,Math.abs(2*u-1)));
    return sample(u,v,2);
  };
  panel(g,denim,sampleAt,{nu:10,nv:count,bevel:.355,depth:1});
  const cords=(x,dye,z,r)=>seam(g,dye,rows.map((row,i)=>sample(x,i/count,z)),r,69);
  for(const x of [0,1]){
    cords(x,edge,-2,5.18);
    cords(x?.878:.122,thread,2.38,1.12);
  }
  cords(.5,denim,-14,14);
}

export function overalls(g,c,zAt){
  const profile=(x,y)=>{
    const expected=y<146?Math.sqrt(Math.max(0,1-(x/190)**2))*147:0;
    return mix(zAt(x,y),expected,fade(141,48,y));
  };
  // The unattached side has fallen over. The line of gravity starts
  // just beneath the button and gradually loses slope at the far hip.
  const border=u=>296-223*u**.8+15*Math.cos(Math.PI*u)-18*Math.sin(Math.PI*u);
  const apron=(u,v,t)=>{
    const x=mix(-145,146,u)+(1-u)*(18*v*v);
    const y=mix(34+5*u,border(u),v);
    const z=profile(x,y)+7+.57*4*u*(1-u)*v*13;
    if(t)t.multiplyScalar(.88+.14*v-.15*(1-u)**3);
    return [x,y,z];
  };
  panel(g,denim,apron,{depth:9,nu:39,nv:24});
  const stitchOn=(sample,dye,r,points,n=28)=>{
    const coords=points.map(([u,v,h])=>{
      const p=sample(u,v);p[2]+=h??1.65;return p;
    });
    seam(g,dye,coords,r,n);
  };
  const line=(len,f)=>Array.from({length:len},(_,i)=>f(i/(len-1)));
  stitchOn(apron,edge,3.8,line(27,u=>[u,.975,.94]),39);
  stitchOn(apron,amber,1.19,line(29,u=>[u,.924,1.54]),38);
  stitchOn(apron,thread,1.15,line(18,v=>[.028,v,1.74]),30);
  const flap=(u,v,t)=>{
    const x=mix(-86,112,u)+v*8;
    const high=border(.228+.606*u)-4;
    const low=91+11*u-14*Math.sin(u*Math.PI);
    const y=mix(low,high,v);
    const z=profile(x,y)+19+4.3*Math.cos(4.1*u)*v+9.2*(1-u)*v;
    if(t)t.multiplyScalar(.874+.114*u+.109*v);
    return [x,y,z];
  };
  panel(g,c.pants,flap,{nu:24,nv:16,depth:9});
  stitchOn(flap,amber,1.45,line(25,u=>[u,.071]));
  stitchOn(flap,amber,1.21,line(15,v=>[.063,v]));
  const fold=(u,v,t)=>{
    const a=flap(u,.931);
    const x=a[0]+v*14*(1-u),y=mix(a[1],a[1]-13-(1-u)**2*56,v);
    if(t)t.multiplyScalar(.841+.184*v);
    return [x,y,profile(x,y)+29+8*Math.sin(v*Math.PI)];
  };
  panel(g,0x596b79,fold,{nu:27,nv:8,turn:true,depth:7});
  stitchOn(fold,thread,1.19,line(22,u=>[u,.79]));
  const [x,y,z]=fold(.096,.664);
  fasten(g,amber,x,y,z,6.85,false);
  const clip=group(g,-108,281,124,-.214);
  clip.rotation.z=.226;
  seam(clip,0x985225,[[-24,42,2],[-28,39,2],[-27,7,1],[-18,2,0],[0,-10,1],[17,0,1],
      [27,7,1],[27,39,2],[20,42,2],[-19,42,2],[-24,42,2]],4.6,48);
  seam(clip,brass,[[-24,42,4],[-28,39,4],[-27,7,3],[-18,2,2],[0,-10,3],[17,0,3],
      [27,7,3],[27,39,4],[20,42,4],[-19,42,4],[-24,42,4]],3.34,52);
  box(clip,brass,0,15,7,59,6,7,2);
  const clasp=fasten(clip,brass,0,-10,7,16,false);
  oval(clasp,0xbf7439,0,0,7,8,8,1.32);
  oval(clasp,0xf7c76d,0,0,8,6.91,6.91,1.67);
  suspender(g,[[-113,297,125],[-119,338,119],[-130,384,113],[-141,444,107],
    [-148,463,83],[-146,474,36],[-145,472,-12],[-138,458,-64],[-120,411,-91],
    [-95,296,-107],[-75,189,-112],[-54,74,-124],[-51,37,-132]]);
  panel(g,c.pants,(u,v,t)=>{
    const x=(u-.5)*mix(277,59,v)-51*v,y=20+123*v;
    return [x,y,-Math.sqrt(Math.max(.1,1-(x/195)**2))*mix(151,114,v)-5];
  },{turn:true,nu:26,nv:12,bevel:.9,depth:1.1});
  // Small mechanic's name tape with one continuous embroidered initial.
  const badge=group(g,86,356,zAt(86,356)+3,.294);
  badge.rotation.z=-.071;
  box(badge,0x873626,0,-2,-1,94,40,11,5,2);
  box(badge,c.trim,0,0,1,91,36,11,5,3);
  for(let k=-3;k<=3;k++)for(const s of sides)
    box(badge,0xce9d67,k*11,s*14,6.98,6.4,1.1,1.08);
  seam(badge,0x834031,[[-19,-8,7],[-8,9,7],[-6,8,7],[-5,-3,7],[8,9,7],[6,-6,7],
    [11,-6,7],[17,-1,7]],2.14,28);
}
export function pocket(g,c,side,zAt){
  const panelAt=(u,v,t)=>{
    const r=u*2-1,h=131,
      x=side*(145+r*(54+5*(1-v))+14*(1-v)),
      y=-13+v*h-10*u+16*r**6*(1-v)**4;
    const fold= Math.sin(v*Math.PI)*Math.cos(.49*Math.PI*r);
    if(t)t.multiplyScalar(.814+.174*v+.142*fold);
    return [x,y,zAt(x,y)+11.3+8.6*fold];
  };
  const hem=(u,v,t)=>{
    const [x,y,z]=panelAt(u,.858+.171*v);
    t.multiplyScalar(.931+.09*Math.cos(12*TAU*u));
    return [x,y,z+3.51+1.33*Math.cos(12*TAU*u)];
  };
  const turn=side<0;
  panel(g,c.shirt,panelAt,{depth:14,nu:26,nv:13,turn});
  panel(g,lit(c.shirt,.223),hem,{depth:8,nu:60,nv:6,turn});
  const edge=Array.from({length:29},(_,j)=>{
    const u=j/28,[x,y,z]=panelAt(u,.017);return [x,y,z-.857];
  });
  seam(g,dark(c.edge,.966),edge,1.86,29);
  for(const u of [.01,.99])seam(g,lit(c.shirt,.118),Array.from({length:18},(_,j)=>{
    const [x,y,z]=panelAt(u,j/18);return [x,y,z-.74];
  }),1.944,18);
}

// The waistband follows the pelvis. Below the curved pocket opening
// everything, including the topstitch and wear, follows the leg.
export function waistband(g,c,guide){
  const dungarees=c.id==='mack';
  const gold=dungarees?amber:0xc18c57;
  lay(g,dark(c.pants,.61),guide,[[0,7],[0,-36],[-2,-67],[-13,-89],[-23,-95]],2.21,2.51);
  lay(g,gold,guide,[[13,-6],[14,-38],[13,-71],[1,-89],[-12,-96]],1.01,2.56);
  if(!dungarees)return;
  for(const y of [13,37])
    lay(g,amber,guide,[[-146,y],[-81,y],[0,y],[86,y],[154,y]],1.34,2.5,54);
  for(const s of sides){
    const x=s*137;
    panel(g,denim,(u,v,t)=>{
      const px=x+u*16-8,y=v*53;
      return [px,y,guide(px,y)+4.96+2.9*Math.sin(v*Math.PI)];
    },{nu:4,nv:8,depth:6});
    buttonAt(g,brass,guide,x,25,7,6,false);
  }
}

export function denimLeg(g,c,side,h,d,cloth,soften){
  const {pants,cuff}=c;
  const guide=cloth(g,pants,soften([
    [-d+28,84,90,0,0,.85,.62],[-d+79,107,110,0,0,.814,.65],
    [-d+113,105,106,1,0,.813],[-d+141,117,104,5,0,.842],
    [-d+159,112,105,6,0,.86],[-d+199,92,102,7,0,.84],[-h-98,94,99,3,0,.826],
    [-h-69,102,106,5,0,.836],[-h-40,106,109,5,0,.842],[-h-12,103,111,9,0,.868],
    [-h+16,97,109,6,0,.858],[-h+49,96,105,0,0,.874],[-h+115,94,114,-7,0,.912],
    [-158,104,127,-9,0,.87],[-75,111,133,-11,0,.811],[-17,103,137,-11,0,.827],
    [6,83,128,-11,0,.848],[24,66,93,-14]],16),(p,t,x,z)=>{
    const bias=side*x;
    const knee=fade(-h+99,-h+13,p.y)*fade(-h-115,-h-13,p.y);
    const wear=knee*fade(.268,.873,z)*(.782+.135*Math.sin(p.y*.287+17*x)+.073*Math.cos(x*24-p.y*.033));
    const fold=fade(.196,.985,Math.abs(x))*knee*.82+fade(-d+216,-d+94,p.y)*.86;
    const pinch=Math.sin((p.y+x*28+side*27)*.086+z*1.6);
    t.lerp(color(cuff),wear*.46);
    t.lerp(color(0xa7784c),wear*fade(.36,.61,bias)*.478);
    t.multiplyScalar(.835+.133*pinch*fold+.212*z+.107*bias);
    p.x+=x*6.7*fold*pinch;
    p.y+=x*13+10*fold*x;
    p.z+=z*10.3*fold*pinch;
  },64);
  const curve=[[side*11,-29],[side*34,-66],[side*64,-94],[side*91,-116],[side*105,-123]];
  lay(g,edge,guide,curve,4.36,1.9);
  lay(g,amber,guide,curve.map(([x,y])=>[x-2*side,y-7]),1.49,1.94);
  buttonAt(g,brass,guide,side*19,-43,5.81,4.08,false);
  const seamPath=[[80,-144],[76,-197],[72,-257],[75,-321],[84,-382],[86,-427],
    [75,-473],[79,-515],[89,-567],[84,-632]].map(([x,y])=>[side*x,y]);
  lay(g,0x344154,guide,seamPath,2.7,.84,78);
  lay(g,0xbc925e,guide,seamPath.map(([x,y])=>[x+2.61*side,y]),1.06,1.41,78);
  cloth(g,cuff,[[-d+30,84,78,0,0,.814,.54],[-d+32,108,109,0,0,.84,.723],
    [-d+41,117,116,0,0,.836],[-d+54,118,118,0,0,.842],[-d+96,121,117,0,0,.84],
    [-d+102,118,115,0,0,.837],[-d+108,114,110,0,0,.833,.79],[-d+110,102,98,0,0,.846,.73]],
    (p,t,x,z,i)=>{
      p.y+=13.62*side*x-5*z;
      t.lerp(color(0xa9967d),.341);
      t.multiplyScalar(.914+.087*Math.cos(x*71)+.038*z);
    },68);
}

export function khakiPocket(leg,c,guide,side){
  const seamPath=[[38,-24],[63,-61],[102,-95],[127,-112],[141,-119]].map(([x,y])=>[x*side,y]);
  lay(leg,0x996142,guide,seamPath,3.01,1.55);
  lay(leg,0xffd79c,guide,seamPath.map(([x,y])=>[x-3*side,y-6]),1.51,1.69);
  lay(leg,0xbf875d,guide,[[77*side,-49],[88*side,-99],[85*side,-168]],1.88,1.33);
}

export function skirt(g,c,cloth){
  const dot=c.id==='dot';
  const rows=dot?[[-354,313,237,11],[-350,329,253,11],[-335,328,251,12],[-303,323,244,11],
    [-272,322,237,10],[-192,309,222,8],[-138,293,212,4],[-82,266,195,-3],[-36,244,183,-3],[61,195,145,-3]]:
    [[-238,211,184,-8],[-234,238,216,-9],[-215,236,215,-9],[-214,236,215,-9],[-189,228,206,-7],
    [-136,214,188,-6],[-82,194,163,-4],[-28,171,137,-3],[11,143,118,-2],[53,121,95,1],[73,113,92,1]];
  const fabric=cloth(g,c.pants,rows,(p,t,x,z,i)=>{
    const a=Math.atan2(x,z),h=fade(54,dot?-327:-214,p.y);
    const panels=dot?11:13;
    const angle=panels*a+.779+.193*h;
    const fold=Math.sin(angle)+.421*Math.sin(angle*2);
    const cut=fade(.58,1,Math.sin(angle-.74));
    const hColor=1+.074*h*fold-(dot?.131:.203)*h*cut;
    const r=h*fold*(dot?8.12:6.3);
    p.x+=x*(r+4.11*h);
    p.z+=z*(r+4.3*h);
    p.y+=x*(dot?8:5)+h*(dot?6:15)*x*x+h*8*z+3.41*fold*h;
    if(!dot&&(i<=2||Math.abs(Math.abs(a)-.623)<.088&&i<=8))t.set(c.trim);
    t.multiplyScalar(hColor*(i===0?.41:1));
  },dot?132:182);
  if(!dot){
    cloth(g,lit(c.shirt,.215),[[42,121,96,1,0,1,.64],[45,128,103,1],[52,128,104,1],
      [67,124,101,1],[73,123,98,1],[77,117,93,1]],(p,t,x,z,i)=>{
      p.y+=x*5.1;t.multiplyScalar(i===1||i===4?.858:1);
    },64);
  }
}
