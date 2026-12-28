import * as T from 'three/webgpu';
import {rng,TAU,mesh,fade,clamp,mix} from './lib.js';
import {PlantBuffer} from './plant-buffer.js';
import {noise} from './land-noise.js';
import {forestPaint} from './forest-paint.js';

const {cos,sin,abs,sqrt,min}=Math;
const turn=Math.PI*(3-sqrt(5));
// Station on a hanging spruce bough, half span and forward sweep of
// its lateral shoots. A second flush of needles curls up at the tip.
const fans=[[.197,.112,.073],[.323,.278,.169],[.536,.109,-.011],[.623,.197,.15],[.829,.061,.026]];
const spruceColors=[0x267864,0x337552,0x31765a,0x467f42,0x418459,0x267257,0x4c7d3c];
const summer=[0x65a743,0x93b839,0x63ac49,0x4fac4a,0xa9bc44,0x5fa72b,0x54a249];
const autumn=[0xd68738,0xedab42,0xb3bc3a,0x99ad36,0xe29444,0xabad43];

// The trunk has a welded seam for cutting. Walk out and back across
// the bark panel so the last facet doesn't squeeze a tree's worth of
// grain onto one side. A shallow oval gives both end caps usable UVs.
const barkRing=[];
for(const n of [3,4,5,8]){
  barkRing[n]=Array.from({length:n},(_,i)=>{
    const a=TAU*(i+.24)/n;
    return {u:.843+.122*cos(a),v:.014*sin(a)};
  });
}

// Each group is a closed solid with rounded, hand-directed normals. Stems,
// low forks and tips meet the same edible surface. No camera-facing cards.
function tree(s,cx,h,cz,rise,width,bx,bz,green,spruce,slender,quality,r){
  const near=quality===2,rich=quality>0,simple=quality<0;
  const sun=new T.Color(spruce?0x99de8b:0xc8ec6e);
  const cool=new T.Color(spruce?0x123e37:0x1a4433);
  const leaf=new T.Color(),bark=new T.Color(r.pick([0x664436,0x78523a,0x5f4935,0x72533e]));
  const dark=new T.Color();
  const phase=r()*TAU;
  const leanX=cos(phase),leanZ=-sin(phase);
  function color(t,bright=1){
    leaf.copy(green);
    if(t<.48)leaf.lerp(cool,1-t/.48);
    else leaf.lerp(sun,(t-.48)*(spruce?.64:.92));
    return leaf.multiplyScalar(bright);
  }
  function point(x,y,z,u,v,t,nx,ny,nz){
    const k=1/sqrt(nx*nx+ny*ny+nz*nz);
    return s.point(cx+x+bx*y,h+rise*y,cz+z+bz*y,nx*k,ny*k,nz*k,t,u,v);
  }
  function join(a,b,n){
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      s.tri(a+i,a+j,b+i);s.tri(a+j,b+j,b+i);
    }
  }
  function close(a,n){
    for(let j=2;j<n;j++)s.tri(a,a+j,a+j-1);
  }
  function taper(start,end){
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      s.tri(start,start+1+j,start+1+i);
      s.tri(end,end-4+i,end-4+j);
    }
  }
  // At the foot the trunk flares into a grounded, closed root collar.
  const n=near?8:rich?5:4;
  const stem=min(width*.118,rise*(spruce?.024:.03));
  let trunk;
  const profile=near?[[0,1.82],[.053,1.21],[.25,.91],[.71,.31]]:[[0,1.31],[.704,.36]];
  for(const [height,taper] of profile){
    const k=s.length;
    for(let j=0;j<n;j++){
      const a=phase+TAU*j/n,{u,v}=barkRing[n][j];
      // A shallow fluted collar catches the light on the shoulders of
      // the roots. Keep the base ring submerged in the matching soil.
      const flute=height<.06&&near?(j%2?-.12:.12):0;
      const d=taper*stem*r.range(.86,1.19)*(1+flute);
      const l=cos(a),m=-sin(a);
      const value=(height<.001?.59:height>.5?.76:1.06)*(1+flute);
      point(l*d,height,m*d,u,.414+height*.751+v,
        dark.copy(bark).multiplyScalar(value*r.range(.88,1.14)),l,.058+flute,m);
    }
    if(trunk===undefined)close(k,n);else join(trunk,k,n);
    trunk=k;
  }
  for(let j=2;j<n;j++)s.tri(trunk,trunk+j-1,trunk+j);
  function fork(x,v,z,t,angle){
    const a=s.length;
    const k=near?5:3;
    const size=stem*(.89-t*.64);
    for(let i=0;i<k;i++){
      const u=angle+i*TAU/k;
      const uv=barkRing[k][i];
      point(size*cos(u),t,-size*sin(u),uv.u,.46+uv.v,
        dark.copy(bark).multiplyScalar(.84),cos(u),.06,-sin(u));
    }
    close(a,k);
    let b=a;
    if(near){
      b=a+k;
      const elbow=.19*(leanX*sin(angle)+leanZ*cos(angle));
      for(let i=0;i<k;i++){
        const u=angle+i*TAU/k;
        const uv=barkRing[k][i];
        point(x*.56-z*elbow+.64*size*cos(u),mix(t,v,.46),z*.56+x*elbow-.64*size*sin(u),
          uv.u,.706+uv.v,bark,cos(u),.26,-sin(u));
      }
      join(a,b,k);
    }
    const p=point(x,v,z,.843,.96,dark.copy(bark).multiplyScalar(.66),cos(angle),.55,-sin(angle));
    for(let i=0;i<k;i++)s.tri(b+i,b+(i+1)%k,p);
  }

  function fan(angle,wide,bottom,tall,tint,sideShoot){
    const x=cos(angle),z=-sin(angle),roll=r.range(-.159,.159);
    const bend=r.range(.092,.168),reach=wide*r.range(.811,1.051);
    const start=bottom+tall*r.range(.094,.172);
    function sample(t,side,lift,gain,axis=0){
      const drop=bend*(1-(1-t)**2)+side*roll-.027*t**6;
      const u=x*t+z*side,v=z*t-x*side;
      // Transport the ridge normal along the curve. The inner underside
      // leans back toward the trunk while the rim turns out into the sun.
      const slope=rise*tall/reach;
      const ridge=lift===0?0:lift>0?1:-1;
      const along=ridge*slope*(2*bend*(1-t)-.162*t**5)+.31*t;
      const across=5.4*(side-axis)+ridge*roll*slope;
      return point(reach*u,start+tall*(lift-drop),reach*v,
        .5+.419*t,.182+.456*side,color(tint+gain,.91+.25*t),
        along*x+across*z,ridge||.063,along*z-across*x);
    }
    const root=sample(.049,0,0,-.138);
    let last;
    for(const [t,w,slide] of fans){
      const k=1-.74*t;
      const first=sample(t+slide,w,0,.052+t*.087);
      sample(t,0,k*.049,.139);
      sample(t+slide*.78,-w*.967,0,.066+t*.086);
      sample(t,0,-k*.032,-.117);
      if(last!=null)join(last,first,4);
      last=first;
    }
    taper(root,sample(1,0,0,.227));
    // Alternating lateral shoots turn the longer boughs into a feathered
    // outline, with a lit ridge over the cool underside of each shoot.
    if(sideShoot){
      const c=sideShoot,b=.174*c;
      const root=sample(.417,.024*c,0,-.05);
      sample(.651-.047*c,b+.084,0,.087,b);
      sample(.651,b,.029,.141,b);
      sample(.651+.047*c,b-.084,0,.032,b);
      sample(.651,b,-.019,-.113,b);
      taper(root,sample(.883,.324*c,0,.251));
    }
  }
  function needles(){
    // Stagger the lower lip, angular phase and radius of every whorl.
    // Long outer shoots alternate with the dark shoulder underneath.
    const levels=near?r.int(7,9):rich?6:simple?4:5;
    const fringe=near?16:rich?12:simple?6:8;
    const width0=min(width,rise*.292);
    for(let i=0;i<levels;i++){
      const t=i/(levels-1),a=phase+i*turn;
      const bottom=.232+.605*t+r.range(-.018,.018);
      const tall=1-.61*t;
      const height=i===levels-1?1:bottom+.371*tall;
      const wide=width0*(1-t*.754)*(i?1:.914)*r.range(.895,1.054);
      const k=s.length;
      const tint=.348+.369*t;
      for(let j=0;j<fringe;j++){
        const angle=a+TAU*(j+r.range(-.16,.16))/fringe;
        const l=cos(angle),m=-sin(angle),tip=j%2===0;
        // Exposed shoots grow in long sweeps, with a shorter, cooler
        // shoulder on the opposite side. Vary the edge even on the
        // low-count trees that line the high valley.
        const sweep=l*leanX+m*leanZ;
        const d=(tip?r.range(.801,1.02):r.range(.397,.732))*(near?.688:1)*(.98+.074*sweep);
        const rise0=(tip?r.range(near?-.058:-.10,.011):r.range(.004,.082))-.024*sweep;
        point(wide*l*d,bottom+rise0*tall,wide*m*d,.50+.437*l*d,.186+.149*m*d,
          color(tint+(tip?.132:-.095)+.048*sweep,r.range(.86,1.19)),l,tip?.57+.09*sweep:.27,m);
      }
      const drift=wide*(.106-.061*t);
      const peak=point(drift*leanX,height,drift*leanZ,.5,.186,color(tint+.28),0,1,0);
      const base=point(0,bottom-.037*tall,0,.5,.186,color(tint-.22,.78),0,-1,0);
      for(let j=0;j<fringe;j++){
        const l=k+j,m=k+(j+1)%fringe;
        s.tri(l,m,peak);s.tri(m,l,base);
      }
      if(near){
        // Each bough enters the central tier. Uneven tips lift out of
        // the whorl, with space between the lower drooping branches.
        const count=8-Math.round(3*t);
        for(let j=0;j<count;j++){
          const angle=a+(j+r.range(-.148,.148))*TAU/count;
          fan(angle,wide,bottom,tall,tint+r.range(-.065,.081),t>.69?0:(i+j)%2?1:-1);
        }
      }
    }
  }

  function crown(x,y,z,w,dy,t,count,angle){
    // A round shoulder on the largest crowns softens their silhouette.
    // Polar UVs center both caps and avoid a stretched cylindrical seam.
    const shoulder=near&&count===8;
    const u=.285+.116*r(),v=.643+.083*r();
    const bottom=near?.827:.91;
    const root=point(x,y-dy*bottom,z,u,v,color(t-.184),x,-w*2,z);
    const da=1/count,topShift=r.range(-.156,.156);
    for(let row=-1;row<=1;row+=shoulder?1:2){
      for(let j=0;j<count;j++){
        const stagger=shoulder?row===0:row>0;
        const a=angle+TAU*(j+(stagger?.493:0)+r.range(-.104,.104))*da;
        const dx=cos(a),dz=-sin(a),d=shoulder?(row?r.range(.54,.702):r.range(.824,.969)):r.range(.754,.981);
        const f=shoulder?.612*row+r.range(-.086,.084):row*r.range(.381,.582);
        // The outer shoulder has sunlit leaf tips and a scalloped rim.
        // The inner half runs into the darker fork. Share the same
        // broad colour pattern from close sprays to distant crowns.
        const outward=(dx*x+dz*z)/width;
        const gain=t+.402*f+.081+.135*outward,rad=(.151-.085*row)*r.range(.946,1.035);
        const lobe=d*(1+(stagger&&j%2?.066:-.023));
        point(x+(dx*lobe+f*topShift)*w,y+dy*(f-.087*outward),z+(dz*lobe+f*topShift*.58)*w,
          u+rad*dx,v+rad*dz,
          color(gain,r.range(.89,1.19)),dx*lobe+.47*x/width,f+.28,dz*lobe+.47*z/width);
      }
    }
    join(root+1,root+1+count,count);
    if(shoulder)join(root+1+count,root+1+count*2,count);
    const upper=shoulder?2*count:count;
    const tip=point(x+w*topShift,y+dy*(near?.867:.947),z,u,v,color(t+.397),x,w*2,z);
    for(let j=0;j<count;j++){
      const a=root+1+j,b=root+1+(j+1)%count;
      s.tri(b,a,root);s.tri(a+upper,b+upper,tip);
    }
  }
  if(spruce)needles();
  else{
    // Broad oaks spread around a central leader. The slender trees keep
    // close, upright branches and an elongated, irregular outline.
    const groups=near?9:rich?7:simple?4:5;
    const sizes=near?8:rich?6:4;
    const spread=width*(slender?.52:.62);
    for(let i=0;i<groups;i++){
      const t=i/(groups-1),tip=i===groups-1;
      const a=phase+i*turn+r.range(-.135,.135);
      const d=tip?0:spread*r.range(.79,1.04)*(1-.61*t**3);
      const y=tip?.808:.472+.331*t+r.range(-.041,.043);
      const h0=tip?.192:slender?r.range(.137,.204):r.range(.124,.161);
      const w=width*(tip?.61:r.range(.439,.571));
      const tint=r.range(.295,.493)+.35*t;
      const x=d*cos(a),z=-d*sin(a);
      if(!tip)fork(x,y,z,.202+t*.31,a);
      crown(x,y,z,w,h0,tint,sizes,a);
      if(near){
        for(let j=0;j<2;j++){
          const az=a+(j?1:-1)*r.range(.73,1.19),dy=r.range(-.539,.541);
          crown(x+w*.709*cos(az),y+h0*dy,z-w*.709*sin(az),w*.447,h0*.503,tint+.24*dy,6,az);
        }
        // Little folded sprays break the outer contour. Their bases stay
        // inside the branch so a cut always removes both surfaces together.
        // Each has two staggered shoulders and an upturned, tapered lip.
        for(let j=0;j<13;j++){
          const aim=a+(j-6)*.321+r.range(-.089,.089);
          sprig(aim,r.range(-.638,.754));
        }
        function sprig(az,f){
          const u=cos(az),v=-sin(az);
          const d=w*sqrt(1-f*f),k=w*r.range(.178,.269);
          const lift=r.range(-.216,.211);
          const light=tint+.33*f+r.range(.089,.213);
          const U=.312+.147*sin(az*5),W=.639+.141*cos(az*7);
          const slope=rise*h0*(f*.591+lift+.035)/(.657*d);
          const A=point(x+.56*d*u,y+h0*f*.56,z+.56*d*v,U-.131,W,color(light-.15),-u,-slope,-v);
          for(let i=0;i<2;i++){
            const t=i?1.072:.893,b=i?.74:1,nu=U+(i?.051:-.031);
            const X=x+t*d*u,Y=y+h0*(f*t+(.38+.41*i)*lift),Z=z+t*d*v;
            const rim=i?.42:-.06,top=rim-slope,base=rim+slope;
            point(X+k*b*v,Y+h0*.018,Z-k*b*u,nu,W+.071*b,color(light+.02),rim*u+v,.19,rim*v-u);
            point(X,Y+h0*.142*b,Z,nu,W,color(light+.16),top*u,1,top*v);
            point(X-k*b*v,Y-h0*.047,Z+k*b*u,nu,W-.071*b,color(light),rim*u-v,.024,rim*v+u);
            point(X,Y-h0*.099*b,Z,nu,W,color(light-.12),base*u,-1,base*v);
          }
          join(A+1,A+5,4);
          const B=point(x+1.217*d*u,y+h0*(f*1.151+lift+.035),z+1.217*d*v,U+.123,W,color(light+.146),u,slope+.18,v);
          taper(A,B);
        }
      }
    }
  }
}

export function woodland(s,capacity=0,compact=false){
  const canopy=new PlantBuffer(capacity),r=rng(489131);
  const trees=new Map();
  function grow(q,x,z,step,h,slope,edge=0){
    const cold=fade(4.1,14,h),species=noise(.123*x,.119*z);
    const spruce=r()<clamp(.46+.56*cold+.29*species-.27*edge,.12,.99);
    const slender=r()<.34&&!spruce;
    const rich=abs(x)<44&&abs(z)<62;
    const count=rich?8:6;
    const small=fade(10.8,18,h);
    const rise=step*(spruce?r.range(1.44,3.17):slender?r.range(1.38,2.43):r.range(.95,1.92))*(1-small*.53)+slope*.35;
    const width=step*(spruce?r.range(.39,.66):slender?r.range(.37,.515):r.range(.56,.856))*(1-small*.43);
    const warm=noise(.213*x+41,.16*z)+r()*.6;
    const green=new T.Color(r.pick(spruce?spruceColors:warm>1.07?autumn:summer));
    green.multiplyScalar(r.range(1.07,1.39)*(1-.13*cold));
    const cx=x+r.range(-.073,.073),cz=z+r.range(-.073,.073);
    const bx=r.range(-.115,.115)*rise,bz=r.range(-.11,.11)*rise;
    const seed=r()*4294967296;
    r();
    const theta=r.range(-.09,.09);
    // Preserve the previous soil ring, saved placement and per-tree random
    // sequence. Refining a branch must never move the next tree down the hill.
    const base=[];
    for(let j=0;j<count;j++){
      const angle=j*TAU/count+Math.PI*.75+theta;
      const d=step*r.range(.237,.283),u=cx+cos(angle)*d,v=cz-sin(angle)*d;
      base.push(s.vert(u,h+rise*.018,v,(u+108)/216,1-(v+108)/216,.40));
      for(let a=0;a<3+3*count;a++)r();
    }
    for(let j=1;j+1<count;j++)s.tri(base[0],base[j],base[j+1]);
    for(let j=0;j<count;j++){
      const a=base[j],b=base[(j+1)%count],k=Math.floor(4*j/count),i=Math.floor(4*(j+1)/count);
      s.tri(q[k],b,a);
      if(k!==i)s.tri(q[k],q[i%4],b);
    }
    // Limit canopy reach near buildings and the two overhead utility spans.
    // Density is fixed by location. Size, camera and frame time never swap it.
    const route=abs(x)<6.3&&abs(abs(z)-2.62)<.5;
    const clearance=route?.332:.49;
    const verge=edge>.5?(spruce?.799:.94):1;
    const scale=min(1,clearance/(width*(spruce?1.11:1.31)+.56*Math.hypot(bx,bz)))*verge;
    const near=x*x+z*z<15*15;
    const start=canopy.count;
    // Use fewer ornamental shoots on smaller devices. Only the per-tree
    // seed is consumed here, preserving every trunk and ground contact.
    const quality=(near?2:rich?1:0)-(compact?1:0);
    tree(canopy,cx,h,cz,rise,width*scale,bx*scale*.56,bz*scale*.56,green,spruce,slender,quality,rng(seed));
    const radius=min(width*scale*.118,rise*(spruce?.024:.03));
    trees.set(start,[canopy.count,cx,h,cz,rise,bx*scale*.56,bz*scale*.56,radius]);
  }
  function finish(scene,order){
    // One tile can contain many trees. Move each index range with its
    // tile so the trunk and the tips still share one owner after sorting.
    const rows=[];
    function moved(first,last,offset){
      while(first<last){
        const [end,...stem]=trees.get(first);
        rows.push(offset,offset+end-first,...stem);
        offset+=end-first;first=end;
      }
    }
    if(order)canopy.indices=order.arrange(canopy.indices.subarray(0,canopy.count),canopy.count,moved);
    else moved(0,canopy.count,0);
    const mat=new T.MeshStandardMaterial({name:'Painted foliage',vertexColors:true,map:forestPaint(),
      roughness:.888,side:T.DoubleSide});
    const forest=mesh(scene,canopy.geometry(),mat);
    forest.name='Matcha turf';
    forest.treeRows=Float64Array.from(rows);
  }
  return {grow,finish,canopy};
}
