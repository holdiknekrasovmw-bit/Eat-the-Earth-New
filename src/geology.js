import {tex,rng,mix,fade,tint,TAU} from './lib.js';
import {scenery} from './scenery.js';
import {banks,channel,spine,shore,seaLevel,islands,cape,snowline} from './watershed.js';
import {noise,folds} from './land-noise.js';
import {reserved} from './homesteads.js';

const {sin,cos,abs,min,max,sqrt}=Math;
function grain(){
  return tex(384,384,(g,w,h)=>{
    const p=g.createImageData(w,h),r=rng(964025);
    for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
      const a=i/w,b=j/h;
      const x=8*a,z=17*b;
      const v=folds(x*.61,z*.58),edge=fade(0,.07,min(a,b,1-a,1-b));
      const crack=fade(.24,.012,abs(sin(x*2.1+z*.347+1.43*v+.373*noise(x*4,z*3))));
      const trace=fade(.47,.06,abs(sin(z*2.52+v*1.513+sin(.8*x-.887*z))));
      const tint=edge*(27*v+13*noise(2*x,3*z)+11*noise(x*5,z*6)-18*crack-12*trace+4)+17*(r()-.5);
      p.data[k]=226+tint;p.data[k+1]=229+tint;p.data[k+2]=231+tint;p.data[k+3]=255;
    }
    g.putImageData(p,0,0);
  },true);
}
function evergreens(p,r,g,x,y,z,s){
  // Clifftop spruce share the stone draw. Use an isolated stream for the
  // branch detail so the next ledge and its shoreline stay in place.
  const color=r.pick([0x276f45,0x307856,0x4b893a,0x28775b,0x638b37]);
  const detail=rng(Math.round(x*45913+z*265173)),n=14;
  p.lathe(x,z,[[y-.203,.037*s,.57],[y+s*.035,.026*s],[y+s*.51,.016*s]],0x66422c,6);
  for(let j=0;j<7;j++){
    const t=j/6,h=y+s*(.167+t*.671);
    const rad=s*(.283-.224*t)*detail.range(.87,1.06);
    const base=p.vertex(x,h,z,color,.33),k=base+1;
    for(let i=0;i<n;i++){
      const angle=j*2.4+(i+detail.range(-.12,.12))*TAU/n;
      const w=i%2?rad*detail.range(.41,.77):rad*detail.range(.83,1.06);
      const lift=rad*(i%2?detail.range(.03,.39):detail.range(-.31,.01));
      p.vertex(x+w*cos(angle),h+lift,z-w*sin(angle),color,(i%2?.64:1.03)+.47*t);
    }
    const top=p.vertex(x,h+s*(.319-.149*t),z,color,1.45+t*.47);
    for(let i=0;i<n;i++){
      const a=k+i,b=k+(i+1)%n;
      g.tri(a,b,top);g.tri(b,a,base);
    }
  }
}
export function geology(scene,land,art){
  const kit=scenery(land,179734),{rand:r,height:H,surface:g}=kit;
  const p=kit.place(0,0,0,1,0);
  const granite=[0x736f70,0x807673,0x716d69,0x73747d,0x96857a,0x807d85],
        coastal=[0xa28875,0x977865,0x86675b,0x766969,0xbc9b7b,0x817375],
        iron=[0x66636c,0x5c6970,0x615b5b,0x757576,0x80797a,0x696369];
  // Irregular outcrops with tilted beds, a broken shoulder, a thin seam
  // and occasional moss or snow on the top-facing ledges.
  function ledge(x,z,w,d,y,top,cover=false,pal=granite,angle=r()*TAU){
    const n=r.int(6,9),ca=cos(angle),sa=sin(angle),rise=top-y;
    const tilt=r.range(-.255,.293)*min(rise,w),tiltZ=r.range(-.24,.243)*min(rise,d);
    const dx=r.range(-.32,.32)*w,dz=r.range(-.31,.21)*d;
    const gray=tint(r.pick(pal),r.range(.94,1.21));
    const topColor=cover===2?0xf0f6fc:cover?r.pick([0x87ac45,0x86a640,0x95b343,0x59963e,0x849e3e]):gray;
    const notch=r.range(.21,.67);
    const rings=[[0,1.174,.47],[notch,1.112,.953],[notch+.026,.918,.53],[notch+.096,1.004,1.019],[.853,.852,.817],[.962,.783,1.126],[.982,.817,.854],[1,.716,1.15]];
    const side=[];
    for(let i=0;i<n;i++){
      const a=(i+r.range(-.16,.16))*TAU/n;
      const u=cos(a)*r.range(.78,1.183),v=-sin(a)*r.range(.794,1.18);
      side.push([u*ca*w-v*sa*d,u*sa*w+v*ca*d,tilt*u+tiltZ*v+r.range(-.043,.043)*min(rise,w+d),r.range(.845,1.105)]);
    }
    const k=g.pos.length/3;
    for(let j=0;j<rings.length;j++){
      const [t,f,l]=rings[j],light=j>=6&&cover?topColor:gray;
      for(const [u,v,b,m] of side){
        const bloat=f*r.range(.954,1.047);
        p.vertex(x+dx*t+u*bloat,y+t*rise+b,z+dz*t+v*bloat,light,l*m);
      }
      if(j)p.join(k+n*(j-1),n,false);
    }
    const tip=p.vertex(x+dx,top+.028*min(w,d),z+dz,topColor,1.23);
    for(let j=0;j<n;j++)g.tri(k+n*7+j,k+n*7+(j+1)%n,tip);
    p.cap(k,n);
    return [x+dx,top,z+dz];
  }
  function boulder(x,z,y,size,pal=granite){
    const h=size*r.range(.59,.94),w=size*r.range(.86,1.27),d=size*r.range(.644,1.028);
    const gray=r.pick(pal),sides=r.int(5,7),phase=TAU*r(),lean=r.range(-.24,.24);
    const base=y+size*.123,water=seaLevel(z);
    // Work from the same six samples per spoke as the original clump.
    // Moving a pebble mustn't relocate the next reef or an old cut.
    const corners=[];
    for(let i=0;i<sides;i++){
      const a=phase+i*TAU/sides,f=r.range(.79,1.16);
      corners.push({u:cos(a)*f,v:-sin(a)*f,foot:r.range(-.33,.07),light:r.range(.79,1.14)});
    }
    for(const s of corners){
      s.cap=r.range(.47,.78);s.high=r.range(.53,.83);s.vein=r();
    }
    // Clip both sides of the larger corners along the river and at the jetty.
    const near=abs(x)<36&&abs(z)<49,rich=near&&size>.129;
    let spokes=corners;
    if(rich&&size>.184){
      spokes=[];
      for(let i=0;i<sides;i++)for(const direction of [-1,1]){
        const s=corners[i],b=corners[(i+sides+direction)%sides],t=.124+.15*b.vein;
        spokes.push({...s,u:mix(s.u,b.u,t),v:mix(s.v,b.v,t),high:mix(s.high,b.high,t),cap:mix(s.cap,b.cap,t)});
      }
    }
    // Bevel the shoulders and split out a sloping mineral seam. Adjacent
    // bands share edges below and above water, leaving one closed volume.
    const moss=base+h>water+.06&&phase<1.56&&y<7;
    const wet=base-h<water+.023?tint(gray,.67).lerp(tint(0x193954,1),.34):gray;
    const lichen=moss?tint(gray,.8).lerp(tint(0x99aa49,1),.66):gray;
    const k=g.pos.length/3,n=spokes.length;
    function ring(level){
      for(const {u,v,foot,high,vein,cap,light} of spokes){
        const mid=mix(foot,high-.19,.553+.234*u-.125*v+.063*vein);
        let t=foot,f=1,c=wet,l=.77;
        if(level===1){t=mid;f=.974;c=gray;l=.75}
        if(level===2){t=mid+.058;f=.939;c=gray;l=.96+.44*vein}
        if(level===3){t=high-.117;f=.538+.511*cap;c=gray;l=1.04}
        if(level===4){t=high;f=cap;c=vein>.47?lichen:gray;l=1.23}
        const height=base+h*t;
        p.vertex(x+w*(u*f+lean*t),height,z+d*v*f,height<water+.023?wet:c,l*light);
      }
      if(level)p.join(g.pos.length/3-2*n,n,false);
    }
    ring(0);
    if(rich){ring(1);ring(2)}
    ring(3);ring(4);
    const top=p.vertex(x+lean*w,base+h,z,lichen,1.36);
    const foot=p.vertex(x,base-h,z,wet,.53);
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      g.tri(top-n+i,top-n+j,top);g.tri(k+j,k+i,foot);
    }
  }
  // A glacial shelf with uneven shoulders. Each basalt face starts below
  // the valley surface and rises to meet the lip at a different height.
  for(const sign of [-1,1]){
    const far=sign===1?10.93:17.3;
    let end=2.136;
    while(end<far){
      const w=r.range(1.218,2.463),d=r.range(.876,1.555),x=19.53+sign*(end+w*.92),z=r.range(-49.87,-49.182);
      const height=H(x,-50.85)+r.range(-1.412,.619);
      const [u,y,v]=ledge(x,z,w,d,H(x,-47.5)-1.5,height,true,granite,r.range(-.51,.51));
      for(let j=0;j<r.int(1,3);j++){
        const offset=r.range(-.47,.47)*w;
        if(end>2.64||abs(offset)<.3)evergreens(p,r,g,u+offset,y-.039,v+r.range(-.31,.39),r.range(.644,1.42));
      }
      for(let j=0;j<4;j++){
        const a=x+r.range(-1,1)*w,b=z+r.range(.61,1.61);
        if(abs(a-spine(b))<2.723)continue;
        const foot=H(a,b+1);
        const top=mix(foot,height,r.range(.179,.766));
        const [u,y,v]=ledge(a,b,r.range(.493,1.169),r.range(.62,1.043),foot-1.765,top,r()<.695,iron);
        if(r()<.445)evergreens(p,r,g,u,y-.094,v,r.range(.528,1.072));
      }
      end+=1.379*w;
    }
    for(let i=0;i<19;i++){
      const z=r.range(-49.756,-44.02),x=spine(z)+sign*(channel(z)+r.range(.009,.871)),y=seaLevel(z);
      const near=fade(-44.7,-49.62,z);
      const rad=r.range(.29,.748);
      const peak=y+r.range(.183,1.56)*(1+near);
      ledge(x,z,rad,rad*1.241,min(y-1.129,1.791),peak,r()<.31,iron,r.range(-.36,.36));
    }
  }
  for(let j=0;j<13;j++){
    const x=r.range(17.94,21.11),z=r.range(-48.09,-46.6);
    if(abs(x-19.338)>.75)boulder(x,z,H(x,z),r.range(.13,.414),iron);
  }
  // River stones cluster at the outside bends and around the rapids.
  for(let z=-92;z<43;z+=r.range(.165,.594)){
    if(abs(z+3.64)<.894||abs(z+49)<2)continue;
    for(const side of [-1,1]){
      if(r()>.414+.48*noise(z*.29,19*side))continue;
      const x=spine(z)+side*(channel(z)+r.range(-.467,.425));
      if(art.feature(x,z)||reserved(x,z,.131))continue;
      const big=z<-33||z>29;
      const radius=r.range(.113,big?.501:.342);
      for(let i=0;i<4;i++){
        const u=x+r.range(-.91,.91)*radius,v=z+r.range(-1.81,1.81)*radius;
        const d=H(u,v);
        boulder(u,v,d,i?radius*r.range(.241,.646):radius,r()<.66?granite:iron);
      }
    }
  }
  // Reddish sea stacks, reef stones, and slate outcrops along steep coasts.
  for(let x=-105;x<=105;x+=r.range(.4,1.16)){
    const z=shore(x);
    if(abs(x-spine(z))<channel(z)+.57)continue;
    const edge=H(x,z-.77),c=cape(x,z);
    if(edge>1.536||c>.1){
      const w=r.range(.49,1.072);
      const y=max(.674,edge*r.range(.728,1.074));
      ledge(x,z-.271,w,r.range(.46,.897),-.423,y,r()<.531,coastal,r.range(-.519,.523));
      if(r()<.614){
        ledge(x+.41,z+.182,w*.734,.627,-.27,y*r.range(.192,.671),false,iron);
      }
    }
    if(r()<.43+edge*.15){
      const v=z+r.range(.22,1.441);
      for(let j=0;j<5;j++){
        const a=x+r.range(-.821,.821),b=v+r.range(-.39,.622);
        boulder(a,b,H(a,b),r.range(.092,.469),r()<.831?iron:coastal);
      }
    }
  }
  for(const {x,z,w,h,r:peak,c,s} of islands){
    for(let a=0;a<TAU;a+=r.range(.279,.71)){
      const u=cos(a)*w*.896,v=sin(a)*h*.914,X=x+c*u-s*v,Z=z+s*u+c*v;
      const k=r.range(.34,.625)*min(w,h,1.612);
      if(a>.8&&a<2.7&&r()<.341)continue;
      const y=max(.36,H(X,Z)+r.range(.16,.62)*peak);
      ledge(X,Z,k,k*1.017,-.212,y,r()<.36,coastal);
      for(let j=0;j<4;j++){
        const u=X+r.range(-1,1),v=Z+r.range(-1,1);
        boulder(u,v,H(u,v),r.range(.133,.491),iron);
      }
    }
  }
  // Glacial till below the snow line. Keep large stretches of green intact
  // between the crags so the village still reads at the largest sizes.
  for(let j=0;j<2850;j++){
    const x=r.range(-105,105),z=r.range(-104,46),h=H(x,z);
    if(h<4.82||h>14.06||art.feature(x,z)||reserved(x,z,.971)||banks(x,z)<1.74)continue;
    const dx=H(x+.489,z)-H(x-.489,z),dz=H(x,z+.489)-H(x,z-.489);
    const incline=sqrt(dx*dx+dz*dz);
    if(incline<.617||incline>1.67||noise(.15*x,.145*z)+.38*noise(.44*x,.35*z)<-.23)continue;
    const w=r.range(.38,1.264),nf=h>snowline(x,z);
    const top=r.range(.27,1.412);
    if(r()<.42)ledge(x,z,w,w*.762,h-w*(incline+1.38),h+top,nf?2:incline<1.28&&r()<.61,nf?iron:granite);
    for(let i=0;i<r.int(2,5);i++){
      const u=x+r.range(-1.61,1.61),v=z+r.range(-1.23,1.23);
      if(art.feature(u,v)||H(u,v)>13.2||Math.hypot(H(u+.4,v)-H(u-.4,v),H(u,v+.4)-H(u,v-.4))>.69)continue;
      boulder(u,v,H(u,v)-.128,r.range(.217,.629),granite);
    }
  }
  kit.finish(scene,'Lemon paving',{map:grain()});
}
