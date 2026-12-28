import {forestPaint} from './forest-paint.js';
import {rng,TAU} from './lib.js';
const {sin,cos}=Math;

// Reuse the forest palette. The field mesh has no pine needles, so the
// bottom of its single texture is available for straw, twine and end grain.
function orchardPaint(){
  const map=forestPaint(),g=map.image.getContext('2d'),r=rng(77427);
  // Individual flowers, orchard blossom and the dimple on a ripe apple.
  // Isolate them from the leaf and straw panels at adjacent mip levels.
  g.fillStyle='#fff9ef3c';g.fillRect(0,0,704,640);
  g.fillStyle='#fff7df';g.fillRect(704,0,320,640);
  for(const [x,y,w,center] of [[784,80,73,'#643627'],[944,80,73,'#ffce69'],
    [784,240,73,'#fd9b42']]){
    for(let j=0;j<171;j++){
      const a=j*2.4,c=cos(a)*w,s=sin(a)*w;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+c,y+s);
      g.strokeStyle=j%2?'#b8674327':'#ffffffdb';g.lineWidth=r.range(.8,3.7);g.stroke();
    }
    const k=w*.298;
    g.fillStyle=center;g.beginPath();g.arc(x,y,k,0,TAU);g.fill();
    for(let i=0;i<73;i++){
      const a=i*2.39996,d=k*Math.sqrt(i/73);
      g.fillStyle=i%3?'#ffd2646e':'#52292167';
      g.beginPath();g.arc(x+cos(a)*d,y+sin(a)*d,k*.112,0,TAU);g.fill();
    }
  }
  // Midrib and paired secondary veins on a curled leaf. Each half gets
  // its own value, continuing the fold over the fruit and the field rows.
  g.save();g.beginPath();g.rect(864,160,160,160);g.clip();
  g.fillStyle='#e2edc9';g.fillRect(864,160,160,160);
  g.fillStyle='#bbd8ab';g.fillRect(864,160,80,160);
  for(let i=0;i<9;i++)for(const side of [-1,1]){
    const y=325-i*17;
    g.beginPath();g.moveTo(944,y);
    g.quadraticCurveTo(944+side*46,y-17,944+side*80,y-61);
    g.strokeStyle='#51633829';g.lineWidth=6;g.stroke();
    g.strokeStyle='#faffde9b';g.lineWidth=2;g.stroke();
  }
  g.fillStyle='#faffcb';g.fillRect(943,160,3,160);g.restore();
  // Warm clusters stand out against the cooler leaves underneath.
  // The curved surface takes a different patch of this panel per branch.
  g.save();g.beginPath();g.rect(704,320,320,320);g.clip();
  g.fillStyle='#698342';g.fillRect(704,320,320,320);
  const petals=['#f8bfbd','#fff4da','#ffe8dc','#ffa8b6','#eb877d','#fff7e5'];
  for(let i=0;i<1024;i++){
    const x=r.range(698,1030),y=r.range(315,648),angle=r()*TAU,w=r.range(3,8);
    g.fillStyle='#512e365c';g.beginPath();g.ellipse(x,y+3,w*1.33,w,angle,0,TAU);g.fill();
    g.fillStyle=r.pick(['#456836','#73934c','#82aa47','#a1c968']);
    g.beginPath();g.ellipse(x+w*.7,y+3,w*1.84,w*.76,angle,0,TAU);g.fill();
    g.fillStyle=r.pick(petals);
    for(let j=0;j<5;j++){
      const a=angle+j*TAU/5;
      g.beginPath();g.ellipse(x+cos(a)*w*.53,y+sin(a)*w*.53,w*.629,w*.419,a,0,TAU);g.fill();
    }
    g.fillStyle='#b96849';g.beginPath();g.arc(x,y,w*.223,0,TAU);g.fill();
    g.fillStyle='#ffd35d';g.beginPath();g.arc(x+1,y-1,w*.167,0,TAU);g.fill();
  }
  g.restore();
  // The straw brush touches the bottom edge of the blossom panel.
  g.save();g.beginPath();g.rect(0,640,1024,384);g.clip();
  g.fillStyle='#f9f2de';g.fillRect(0,640,1024,384);
  const ink=['#fffae8','#d9c39e','#fffcf2','#fffdf6','#ba996f','#ffffff'];
  // The straw runs around the roll. The two binding ropes compress it.
  for(let i=0;i<5500;i++){
    const x=r.range(0,636),y=r.range(561,1024);
    g.lineWidth=r.range(1,4);g.strokeStyle=r.pick(ink);
    g.beginPath();g.moveTo(x,y);
    g.lineTo(x+r.range(-8,7),y+r.range(9,87));g.stroke();
  }
  for(const x of [131,507]){
    g.fillStyle='#87502767';g.fillRect(x-16,640,32,384);
    g.fillStyle='#69482d';g.fillRect(x-9,640,18,384);
    for(let i=-12;i<384;i+=12){
      for(const [shift,color] of [[0,'#b79961'],[3,'#ffefd1']]){
        g.beginPath();g.moveTo(x-5,640+i+shift);
        g.lineTo(x+5,646+i+shift);g.lineWidth=5;g.strokeStyle=color;g.stroke();
      }
    }
  }
  // Circular cut end, with an irregular spiral of packed straw.
  for(let i=0;i<1910;i++){
    const a=i*.1314,radius=.086*i+2.8;
    g.beginPath();
    g.arc(821,832,radius+r.range(-1.7,1.7),a,a+r.range(.25,.71));
    g.strokeStyle=i%49<7?'#b38d5e':r.pick(ink);
    g.lineWidth=r.range(1.2,4.9);g.stroke();
  }
  // Dark gaps between the concentric layers of rolled straw and a
  // brighter edge where the lit stalks project past the next wind.
  for(const [off,ink] of [[0,'#80412091'],[4,'#fff8c7bf']]){
    g.beginPath();
    for(let i=0;i<=400;i++){
      const a=i*.088,d=2+i*.367+off+1.55*sin(a*5)+.95*cos(3*a);
      g.lineTo(821+d*cos(a),832+d*sin(a));
    }
    g.strokeStyle=ink;g.lineWidth=3.45;g.stroke();
  }
  g.restore();
  // The narrow strip beyond the end of the hay roll fits a brushed
  // vertical grain for the trunks, small forks and orchard fencing.
  g.save();g.beginPath();g.rect(989,640,35,384);g.clip();
  for(let i=0;i<152;i++){
    const x=r.range(989,1024),y=r.range(567,1024),d=r.range(22,141);
    g.beginPath();g.moveTo(x,y);
    g.quadraticCurveTo(x+r.range(-4,5),y+d*.46,x+r.range(-3,3),y+d);
    g.strokeStyle=i%3?'#6732232a':'#fffff19a';g.lineWidth=r.range(.63,2.83);g.stroke();
  }
  g.restore();
  // Apple skin occupies the spare corner between the straw and the cut
  // end. Small cream freckles fade into the red cheeks in lower mips.
  g.fillStyle='#fff2db';g.fillRect(644,644,64,64);
  for(let i=0;i<133;i++){
    const x=r.range(645,707),y=r.range(645,707);
    g.fillStyle=i%4?'#fffffff0':'#a3432449';
    g.beginPath();g.ellipse(x,y,r.range(.22,.83),r.range(.32,.79),i,0,TAU);g.fill();
  }
  // Opposite corner. A mirrored half rib runs from the bright crown
  // into a warm crease. One strip repeats around the entire pumpkin.
  const skin=g.createLinearGradient(647,0,704,0);
  skin.addColorStop(0,'#ffe6ac');skin.addColorStop(.28,'#fff9e2');
  skin.addColorStop(.72,'#ffe7c8');skin.addColorStop(.9,'#e6a86a');
  skin.addColorStop(1,'#ae663c');
  g.fillStyle=skin;g.fillRect(644,955,64,65);
  for(let i=0;i<120;i++){
    g.fillStyle=i%3?'#fffced6a':'#b55c342d';
    g.fillRect(r.range(646,705),r.range(956,1009),r.range(.5,1.4),r.range(1,8));
  }
  return map;
}

export function orchard(surface,compact=false){
  const {uv}=surface;
  let end=0;
  // Fold the scenery projection into the timber strip. Complete pending
  // vertices before starting any shape with its own UV coordinates.
  const mirror=t=>Math.abs(t-4*Math.floor(t/4)-2)-1;
  function wood(){
    while(end<uv.length){
      uv[end]=.983+.011*mirror(uv[end]*36);
      uv[end+1]=.184+.156*mirror(uv[end+1]*12);
      end+=2;
    }
  }
  // A raised fold on each face gives even a small leaf a solid section.
  function blade(rows,u,h,v,a,length,width,rise,arch,paint,light,small=false){
    const x=cos(a),z=-sin(a),fold=arch/Math.hypot(length,rise);
    function p(t,b,k,gain){
      const along=length*t-rise*fold*k;
      const i=rows.vertex(u+x*along+z*width*b,h+rise*t+length*fold*k,
        v+z*along-x*width*b,paint,gain*light);
      uv[end++]=(944+68*b)/1024;uv[end++]=1-(307-134*t)/1024;
      return i;
    }
    const upper=p(.48,0,1,1.28),lower=p(.48,0,.067,.68);
    const start=p(0,0,0,.63);
    if(small){
      p(.51,-1,.37,.89);p(1,0,0,1.25);p(.43,1,.39,1.09);
    }else{
      p(.32,-.93,.48,.95);p(.69,-.84,.51,1.14);p(1,0,0,1.25);
      p(.72,.763,.458,1.13);p(.343,1,.52,.97);
    }
    const n=small?4:6;
    for(let j=0;j<n;j++){
      const b=start+j,c=start+(j+1)%n;
      surface.tri(upper,b,c);surface.tri(lower,c,b);
    }
    return fold;
  }
  function hedge(j,rows,u,h,v,w,paint){
    wood();
    // The last three vertices form one cross section through a row.
    // Flip the texture on alternate sections so its edges stay continuous.
    for(let i=0;i<3;i++){
      uv[end-6+2*i]=.11+.22*i+.041*sin(j);
      uv[end-5+2*i]=(j%2?.507:.881)+(i===1?.085:-.046)+.022*cos(i+j);
    }
    // Alternate sides of the furrow. Root the extra leaves in the slope
    // while the continuous core still carries the profile of the row.
    const [x,z]=rows.point(u,v),dist=x*x+z*z;
    if((compact||dist>410)&&j%9)return;
    const a=2.16*sin(17*x+41*z)+Math.PI*(j%2);
    for(let i=0;i<(dist<281?2:1);i++){
      const k=cos(39*x+11*z+i*2.7);
      blade(rows,u,h-w*.48,v,a+2.39*i,w*(.93+.24*k),w*(.36+.05*k),
        w*(.34+.29*i),w*.54,paint,1.13+.18*k,dist>410);
    }
  }
  function leaves(rows,u,h,v,w,rise,d,paint,n,r,blooming=false){
    wood();
    const [x,z]=rows.point(u,v);
    const phase=19*x+14*z,windbreak=rise>w*1.55;
    r??=rng(phase*1e5);
    const a=blooming?.844+.014*sin(7*z):.343+.067*sin(7*z);
    const b=blooming?.531+.014*cos(11*x):.688+.047*cos(11*x);
    const radius=blooming?.134:.243,lean=r.range(-.15,.15);
    const dist=x*x+z*z,near=!compact&&dist<208,detail=!compact&&dist<337;
    // Three staggered rings round the shoulders of the closed crown.
    const sides=near?n+2:compact?4:n;
    const scale=detail?(windbreak?.83:.775):.934;
    function put(dx,dy,dz,s,t,gain){
      const j=rows.vertex(u+w*scale*(dx+lean*dy),h+dy*rise*scale,v-dz*d*scale,paint,gain);
      uv[end++]=a+s*radius;uv[end++]=b+t*radius;
      return j;
    }
    const bottom=put(0,windbreak?-.87:-.711,0,0,0,.67),top=put(0,.972,0,0,0,1.68);
    const rings=windbreak?[[-.283,.686],[-.004,1.03],[.68,.605]]:[[-.367,.752],[.165,1.041],[.726,.73]];
    let prev;
    for(let j=0;j<3;j++){
      const [y,wide]=rings[j],start=surface.pos.length/3;
      for(let i=0;i<sides;i++){
        const theta=phase+TAU*(i+.38*(j%2)+r.range(-.073,.073))/sides;
        const dx=cos(theta),dz=sin(theta),f=wide*r.range(.866,1.096),k=1-j*.331;
        const light=(.787+j*.459)*r.range(.878,1.163);
        put(dx*f,y+r.range(-.097,.114),dz*f,dx*k,dz*k,light);
      }
      for(let i=0;i<sides;i++){
        const next=(i+1)%sides,k=start+i,m=start+next;
        if(!j)surface.tri(bottom,m,k);
        else if(j===1)surface.quad(prev+i,prev+next,m,k);
        else{surface.quad(prev+next,m,k,prev+i);surface.tri(top,k,m)}
      }
      prev=start;
    }
    if(!detail)return;
    // Overlap broad leaves in loose spirals. Vary their roll, elevation
    // and reach, with the lowest stems anchored in the dark heartwood.
    const count=windbreak?(near?17:9):near?8:4;
    for(let i=0;i<count;i++){
      const angle=phase+2.39996*i,side=angle+r.range(-.57,.57);
      const t=(i+.5)/count,y=t-.37,span=1-.57*t*t;
      const x0=u+cos(angle)*w*.48*span,z0=v-sin(angle)*d*.48*span;
      const green=blooming?r.pick([0x90af44,0x72993d,0x5d8e36,0xb9c859]):paint;
      const l=w*span*r.range(.57,.87),lift=rise*(.34*t+r.range(-.034,.233));
      const arch=w*r.range(.12,.266),base=h+y*rise;
      const fold=blade(rows,x0,base,z0,side,l,w*r.range(.147,.263),lift,arch,green,.84+t*.58);
      if(blooming&&i%3===1){
        // Set the flower into the ridge between the fold and the tip.
        const along=l*.79-lift*fold*.404;
        bloom(rows,x0+along*cos(side),base+.79*lift+.404*l*fold,z0-along*sin(side),
          r.pick([0xffbaa8,0xffd9c4,0xfff6df,0xf99296]),r,true,false,side,w*.245);
      }
    }
  }
  // A scalloped corolla with a raised centre and a green calyx. Orchard
  // flowers look away from the branch, meadow heads turn up to the sky.
  function bloom(rows,u,h,v,paint,r,blossom=false,lavender=false,azimuth,size){
    wood();
    const [X,Z]=rows.point(u,v),near=!compact&&X*X+Z*Z<341;
    const phase=r()*TAU,n=blossom?5:lavender||!near?6:8;
    const x=lavender?944:784,y=blossom?240:80,scale=64;
    const a=azimuth??r()*TAU,ca=cos(a),sa=sin(a);
    const tilt=blossom?r.range(.55,1.38):r.range(.08,.57),ct=cos(tilt),st=sin(tilt);
    const radius=size??(blossom?.043:r.range(.068,.097));
    const rim=near?4:2;
    function put(angle,d,t,ink,gain){
      if(size)t+=.38;
      const i=cos(angle)*d,j=sin(angle)*d;
      const b=ct*i+st*t;
      const k=rows.vertex(u+radius*(ca*b-sa*j),h+radius*(ct*t-st*i),
        v-radius*(sa*b+ca*j),ink,gain);
      uv[end++]=(x+scale*i)/1024;uv[end++]=1-(y-scale*j)/1024;
      return k;
    }
    const mid=put(0,0,.369,0xfff7bf,1.24);
    const foot=put(0,0,blossom?-.73:-.982,0x598238,.85);
    const stride=rim+(near?1:0);
    for(let i=0;i<n;i++){
      const angle=phase+i*TAU/n,step=TAU/n;
      const tall=r.range(.163,.386),reach=r.range(.85,1.053);
      if(near)put(angle,.29,.215,0xffe49c,1.1);
      put(angle,r.range(.399,.537),.097,paint,.91);
      if(near)put(angle+step*.146,.811*reach,tall,paint,1.23);
      put(angle+step*.49,reach,tall+.076,paint,1.34);
      if(near)put(angle+step*.827,.838*reach,tall-.04,paint,1.19);
    }
    for(let i=0;i<n;i++){
      const a=foot+1+stride*i,b=foot+1+stride*((i+1)%n);
      if(near){surface.tri(mid,a,b);surface.tri(a,b+1,b)}
      for(let j=0;j<rim;j++){
        const k=a+(near?1:0)+j,l=j===rim-1?b+(near?1:0):k+1;
        surface.tri(near?a:mid,k,l);surface.tri(foot,l,k);
      }
    }
  }
  function fruit(rows,u,h,v,paint,r,toward){
    wood();
    const phase=TAU*r(),w=r.range(.035,.044);
    const [X,Z]=rows.point(u,v),dist=X*X+Z*Z,near=!compact&&dist<337;
    function put(a,y,d,t,gain){
      const i=cos(a),k=sin(a);
      const blush=gain>1.05&&cos(phase-a)>.65;
      const ink=blush?(paint===0xffb128?0xff7932:0xff6a21):paint;
      const idx=rows.vertex(u+w*i*d,h+w*y,v-w*k*d,ink,gain);
      uv[end++]=(676+26*t*i)/1024;uv[end++]=1-(676-26*t*k)/1024;
      return idx;
    }
    const top=put(0,.627,0,0,.64),bot=put(0,-.817,0,0,.63);
    const n=compact?6:dist<210?14:near?9:6;
    // A cupped stem socket, fuller top shoulders and five subtle lobes
    // at the bottom stop the round skin from reading as a sphere.
    const rings=near?[[-.901,.358,.74],[-.731,.655,.93],[-.355,.901,1.05],
      [.126,1,1.17],[.591,.912,1.26],[.864,.627,1.34],[.891,.342,1.18]]:
      [[-.469,.799,.87],[.544,.924,1.24]];
    let prev;
    for(const [j,[y,d,gain]] of rings.entries()){
      const at=end/2;
      for(let i=0;i<n;i++){
        const a=phase+TAU*i/n,k=cos(5*a);
        put(a,y+.037*k*y*y,d*(1+.024*k),1-j/rings.length,gain*(.96+.109*sin(a)));
      }
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        if(prev==null)surface.tri(bot,at+j,at+i);
        else surface.quad(prev+i,prev+j,at+j,at+i);
      }
      prev=at;
    }
    for(let i=0;i<n;i++)surface.tri(top,prev+i,prev+(i+1)%n);
    if(near){
      // The short stem starts inside the dimple. A broad bent leaf
      // gives each apple an orientation even viewed from underneath.
      const angle=toward??phase;
      const dx=w*.386*cos(angle),dz=-w*.386*sin(angle);
      const k=end/2;
      for(let j=0;j<2;j++)for(let i=0;i<5;i++){
        const a=phase+TAU*i/5;
        rows.vertex(u+j*dx+w*.091*cos(a),h+w*(.55+.83*j),v+j*dz-w*.091*sin(a),0x764326);
        uv[end++]=.202+.033*cos(a);uv[end++]=.72+.033*sin(a)+.06*j;
      }
      rows.join(k,5);rows.cap(k,5);
      blade(rows,u+dx,h+w*1.317,v+dz,angle+1.67+.418*sin(phase),
        w*1.56,w*.51,w*.164,w*.521,0x86ad34,1.19);
    }else blade(rows,u,h+w*.471,v,(toward??phase)+1.67,w*1.39,w*.56,w*.65,w*.501,0x8ab735,1.17,true);
  }
  function runner(rows,u,depth,room){
    wood();
    // A continuous, low ridge of leaves follows the ground. Cap every
    // break at lanes and driveways so the ridge is edible from below.
    const n=Math.ceil(depth/.348);
    let last=null,connected=false;
    for(let j=0;j<=n+1;j++){
      const v=(j/n-.5)*(depth-.48),x=u+.029*sin(3*v+u),h=.043+.008*cos(3.37*v+u);
      if(j>n||!room(x,v)||!room(x-.184,v)||!room(x+.184,v)){
        if(connected)surface.tri(last+2,last+1,last);
        last=null;connected=false;continue;
      }
      const k=end/2;
      for(const side of [-1,0,1]){
        const a=x+side*(.19+.016*cos(2*j+u));
        rows.vertex(a,rows.base(a,v)+(side?-.018:h),v,side?0x647e2b:0x77ae3c,side?.83:1.286);
        uv[end++]=.331+.226*side;uv[end++]=(j%2?.486:.828)+(side?-.061:.092);
      }
      if(last!=null){
        if(!connected)surface.tri(last,last+1,last+2);
        for(let i=0;i<3;i++)surface.quad(last+i,k+i,k+(i+1)%3,last+(i+1)%3);
        connected=true;
        if(j%2){
          const a=sin(6*u+3*v)*.55+(j%4===1?Math.PI:0);
          blade(rows,x,rows.base(x,v)+h*.336,v,a,.209,.081,.028,.05,0x76a23d,1.13,true);
        }
      }
      last=k;
    }
  }
  function squash(rows,u,v,r,phase,paint,small=false){
    wood();
    const [x,z]=rows.point(u,v),near=x*x+z*z<337;
    const y=rows.base(u,v)+.51*r,n=small?10:near?16:12;
    function point(dx,h,dz,s,t,light){
      const k=rows.vertex(u+dx*r,y+h*r,v-dz*r,paint,light);
      uv[end++]=(647+56*s)/1024;uv[end++]=(9+49*t)/1024;
      return k;
    }
    const bottom=point(0,-.68,0,.5,0,.51),top=point(0,.456,0,.5,1,.65);
    const rings=small?[[-.493,.748,.16,.76],[.136,1,.48,1.12],[.63,.55,.86,1.36]]:
      [[-.493,.753,.16,.76],[-.095,.997,.41,.99],[.386,.932,.64,1.19],[.671,.543,.88,1.31]];
    let prev;
    for(const [h,scale,t,shade] of rings){
      const k=end/2;
      for(let i=0;i<n;i++){
        const a=phase+i*TAU/n,d=scale*(i%2?.965:1);
        point(cos(a)*d,h*(i%2?.897:1),sin(a)*d,i%2,t,shade*(i%2?.81:1.096));
      }
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        if(prev===undefined)surface.tri(bottom,k+j,k+i);
        else surface.quad(prev+i,prev+j,k+j,k+i);
      }
      prev=k;
    }
    for(let i=0;i<n;i++)surface.tri(top,prev+i,prev+(i+1)%n);
    // The stem widens where it enters the socket and bends at the tip.
    const stem=end/2;
    for(let j=0;j<3;j++){
      const dx=[0,.027,.25][j],w=[.191,.11,.093][j],h=[.398,.781,.896][j];
      for(let i=0;i<4;i++){
        const a=phase+i*TAU/4;
        rows.vertex(u+r*(dx*cos(phase)+w*cos(a)),y+r*h,v-r*(dx*sin(phase)+w*sin(a)),0x79602b,.71+.28*j);
        uv[end++]=.983+.009*cos(i*TAU/4);uv[end++]=.069+.113*j+.027*sin(i*TAU/4);
      }
      if(j)rows.join(stem+4*(j-1),4,j===2);
      else rows.cap(stem,4);
    }
    if(small)return;
    const count=near?5:4;
    for(let i=0;i<count;i++){
      const a=phase+i*TAU/count,k=sin(8*a+phase);
      blade(rows,u+.51*r*cos(a),y-.366*r,v-.51*r*sin(a),a,
        r*(1.55+.36*k),r*(.724+.127*k),r*(.249+.233*k),r*.451,
        i%2?0x569134:0x88a833,1.07+.167*k,!near);
    }
  }
  function bale(rows,u,v,size,color){
    wood();
    const n=20,r=size*.61,d=size*.859,surfaceY=rows.base;
    const slope=(surfaceY(u,v+r)-surfaceY(u,v-r))/(r*2);
    const vtx=(x,scale,t,face=false)=>{
      const c=sin(t*TAU),s=-cos(t*TAU),dx=x*d,dz=r*scale*c;
      const y=surfaceY(u+dx,v)+slope*dz+r*(.917+scale*s);
      const belt=Math.abs(x)>.60&&Math.abs(x)<.63;
      const k=rows.vertex(u+dx,y,v+dz,color,(.99+.27*s*scale)*(belt?.781:1));
      uv[end++]=face?.802+.147*c*scale:.31+.30*x;
      uv[end++]=face?.188+.147*s*scale:.015+.332*t;
      return k;
    };
    // The rounded shoulders meet a second, planar set of UVs on each end.
    let last;
    for(const [x,k] of [[-1,.872],[-.927,.988],[-.607,.962],[0,1],[.617,.962],[.927,.988],[1,.872]]){
      let ring;
      for(let j=0;j<=n;j++){
        const p=vtx(x,k,j/n);
        if(j===0)ring=p;
        else if(last!=null)surface.quad(last+j-1,p-1,p,last+j);
      }
      last=ring;
    }
    for(const side of [-1,1]){
      const mid=vtx(side,0,0,true);
      for(let j=0;j<=n;j++){
        const p=vtx(side,.872,side*j/n,true);
        if(j)surface.tri(mid,p,p-1);
      }
    }
  }
  function finish(){
    wood();
    return {name:'Orchard colors',map:orchardPaint(),flatShading:false};
  }
  return {leaves,bale,hedge,bloom,fruit,squash,runner,finish};
}
