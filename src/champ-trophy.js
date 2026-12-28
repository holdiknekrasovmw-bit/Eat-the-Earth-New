import * as T from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {PI,TAU,V,group,mesh,ball,box,tube,ring,Surface,rng,fade} from './lib.js';
import coasts from './coasts.json' with {type:'json'};

const {sin,cos,sqrt,abs,exp,max,min}=Math;

function pixels(w,h,paint){
  const rgba=new Uint8ClampedArray(w*h*4);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const [r,g,b,a=255]=paint(i,j);
    const k=4*(j*w+i);
    rgba[k]=r;rgba[k+1]=g;rgba[k+2]=b;rgba[k+3]=a;
  }
  const t=new T.DataTexture(new Uint8Array(rgba.buffer),w,h);
  t.colorSpace=T.SRGBColorSpace;
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}

// Long strip lights, a dark horizon and the warm counter reflected
// in the same piece of polished metal, from the handles to the type.
function goldStudio(){
  const soft=(x,c,w)=>exp(-(((x-c)/w)**2));
  const strip=(x,c,w)=>fade(w+.028,w-.025,abs(x-c));
  const matcap=pixels(384,384,(i,j)=>{
    const x=(i-191.5)/189,y=(j-191.5)/189,r=Math.hypot(x,y);
    const z=sqrt(max(0,1-r*r)),v=y+.047*sin(x*5)+.052*x;
    const a=Math.atan2(2*x*z,2*z*z-1);
    const panel=strip(a,-.82,.24)+.76*strip(a,1.32,.15)+.45*strip(a,1.62,.052);
    const key=soft(x,-.33,.52)*soft(y,.46,.35);
    const glint=panel*(.27+.73*fade(-.67,.23,v))+.8*strip(v,.48,.066)*soft(x,-.42,.26);
    const table=soft(v,-.53,.29),line=soft(v,-.23,.055),edge=fade(.85,.98,r);
    const fill=.46+.38*fade(-.3,.12,v)+.34*table-.19*line+.35*key
      -.22*strip(a,.49,.265)-.17*strip(a,-1.71,.33)+.25*soft(x,.71,.12);
    return [300*fill+96*glint+133*edge,219*fill+117*glint+111*edge-31*table,
      67*fill+175*glint+83*edge+57*key-32*table];
  });
  return new T.MeshMatcapMaterial({matcap});
}

// Rasterize the game's actual coastlines into a small enamel globe.
// Scanlines run south to north so the north pole is at texture v=1.
function enamelAtlas(){
  const w=1024,h=512,land=new Uint8Array(w*h);
  for(const path of coasts){
    const lines=new Map();
    for(let i=0;i<path.length;i+=2){
      const k=(i+2)%path.length;
      const x=(path[i]/36000+.5)*w,y=(path[i+1]/18000+.5)*h;
      const dx=(path[k]-path[i])*w/36000,dy=(path[k+1]-path[i+1])*h/18000;
      for(let j=Math.ceil(min(y,y+dy));j<max(y,y+dy);j++){
        if(!lines.has(j))lines.set(j,[]);
        lines.get(j).push(x+(j-y)*dx/dy);
      }
    }
    for(const [j,l] of lines){
      l.sort((a,b)=>a-b);
      for(let i=1;i<l.length;i+=2)land.fill(1,w*j+Math.round(l[i-1]),w*j+Math.round(l[i]));
    }
  }
  const random=rng(208);
  const frost=Array.from({length:h},(_,y)=>fade(.98,1.34,abs((y/h-.5)*PI)));
  const light=Array.from({length:h},(_,y)=>15*cos((y/h-.5)*PI*3));
  const parallels=Array.from({length:h},(_,y)=>abs(sin(y*PI*6/h))<.025);
  const meridians=Array.from({length:w},(_,x)=>abs(sin(x*PI*12/w))<.025);
  const atlas=pixels(w,h,(x,y)=>{
    const i=y*w+x,polar=frost[y];
    const grain=9*random()+6*sin(x*.09+y*.16);
    if(land[i]||polar>.87){
      if(!land[i+2*w]&&!polar)return [255,222,134];
      const rim=(!land[i-w]||!land[i-1]?42:0)+grain;
      const n=sin(.051*x+.017*y)*cos(.045*y)+.5*sin(.21*x+.115*y);
      return [105+rim+24*n+polar*152,206+rim+9*n+polar*39,82+rim+12*n+polar*164];
    }
    if(land[i+3*w])return [10,106,127];
    if(land[i-2*w]||land[i+2]||land[i-2])return [114,236,224];
    const sheen=light[y]+grain+(parallels[y]||meridians[x]?17:0);
    return [9+sheen*.3+polar*205,133+sheen+polar*85,202+sheen+polar*29];
  });
  atlas.wrapS=T.RepeatWrapping;
  return atlas;
}

// Cut three overlapping round tooth marks through the globe. In this
// basis v follows the bite, d is its depth and w points out of the cake.
// The cap and the skin always share the same two boundary vertices.
function cakeGlobe(parent){
  const planet=group(parent,0,.859,0,0,'The last mouthful');
  const skin=new Surface(),cake=new Surface(),random=rng(403);
  const a=.69,b=.41,R=.241;
  const D=V(cos(a)*cos(b),sin(a)*cos(b),sin(b)),A=V(-sin(a),cos(a),0);
  const B=V(-cos(a)*sin(b),-sin(a)*sin(b),cos(b));
  const point=(d,v,w)=>V().addScaledVector(D,d).addScaledVector(A,v).addScaledVector(B,w);
  const layers=[0xfff5d5,0xffb452,0xa83a16,0xfff3d3,0xcb1c42].map(c=>new T.Color(c));
  const n=164,m=128,s=60,tint=new T.Color();
  for(let j=0;j<=n;j++){
    const v=sin(PI*(j/n-.5)),rho=sqrt(max(0,1-v*v));
    let cut=rho;
    for(const q of [-.46,0,.46]){
      const h=.267**2-(v-q)**2;
      if(h>0)cut=min(cut,(q===0?.622:.664)-sqrt(h));
    }
    const limit=Math.acos(min(1,cut/(rho||1))),z=sqrt(max(0,rho*rho-cut*cut));
    for(let i=0;i<=m;i++){
      const u=limit+(TAU-2*limit)*i/m;
      const p=point(rho*cos(u),v,rho*sin(u));
      const north=.961055*p.y+.276356*p.z,forward=.961055*p.z-.276356*p.y;
      const lon=.5-70/360+Math.atan2(p.x,forward)/TAU;
      const lat=.5+Math.asin(max(-1,min(1,north)))/PI;
      const k=skin.vert(p.x*R,p.y*R,p.z*R,lon,lat,1,p.toArray());
      if(i&&j)skin.quad(k-m-2,k-1,k,k-m-1);
    }
    if(abs(v)>.75)continue;
    for(let i=0;i<=s;i++){
      const w=z*(2*i/s-1),p=point(cut,v,w),r2=p.lengthSq();
      const distance=abs(w+.035*sin(6*v)+.02*cos(19*v));
      const layer=r2>.87?0:distance<.078?4:distance<.18?3:distance<.212?2:1;
      tint.copy(layers[layer]).multiplyScalar((.79+.32*random())*(random()<.085?.54:1));
      const k=cake.vert(R*p.x,R*p.y,R*p.z,0,0,tint);
      if(i&&k>s)cake.quad(k-s-2,k-1,k,k-s-1);
    }
  }
  // Duplicate only triangles which cross the texture's wrap seam.
  for(let k=0;k<skin.idx.length;k+=3){
    const left=k=>skin.uv[2*skin.idx[k]];
    if(max(left(k),left(k+1),left(k+2))-min(left(k),left(k+1),left(k+2))<.5)continue;
    for(let i=k;i<k+3;i++)if(left(i)<.3){
      const p=skin.idx[i],j=3*p;
      skin.idx[i]=skin.vert(skin.pos[j],skin.pos[j+1],skin.pos[j+2],
        left(i)+1,skin.uv[2*p+1],1,skin.nrm.slice(j,j+3));
    }
  }
  const map=enamelAtlas();
  const icing=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,
    emissiveIntensity:.19,roughness:.34,metalness:.07});
  mesh(planet,skin.geometry(),icing).name='Blue icing and candied continents';
  cake.finish(planet,new T.MeshStandardMaterial({vertexColors:true,roughness:.65,emissive:0x351a09})).name='Sponge, vanilla cream and jam';
  return planet;
}

function casting(parent,material,points,depth,bevel,x,y,z){
  const shape=new T.Shape(points.map(p=>new T.Vector2(...p)));
  const geometry=new T.ExtrudeGeometry(shape,{depth,bevelSize:bevel,bevelThickness:bevel,
    bevelSegments:2,bevelEnabled:bevel>0});
  return mesh(parent,geometry,material,x,y,z);
}
function star(parent,material,x,y,z,r){
  const shape=[];
  for(let i=0;i<10;i++){
    const a=i*PI/5,d=i%2?.5*r:r;
    shape.push([d*sin(a),d*cos(a)]);
  }
  return casting(parent,material,shape,.16*r,.062*r,x,y,z);
}

// Narrow raised capitals cut to fit the enamel nameplate. Each path
// uses a 6 by 10 grid with chamfered corners on the round letters.
function inscription(parent,ink){
  const glyphs={
    A:'00 19 2a 4a 59 60 40 43 23 20|25 45 38',
    C:'60 10 01 09 1a 6a 68 28 22 62',E:'60 00 0a 6a 68 28 26 56 54 24 22 62',
    G:'60 10 01 09 1a 6a 68 28 22 42 44 34 36 66',
    H:'00 0a 2a 26 46 4a 6a 60 40 44 24 20',I:'00 0a 2a 20',
    M:'00 0a 2a 36 4a 6a 60 40 46 33 26 20',
    N:'00 0a 2a 44 4a 6a 60 40 26 20',O:'10 01 09 1a 5a 69 61 50|22 42 48 28',
    P:'00 0a 5a 69 65 54 24 20|26 46 48 28',
    R:'00 0a 5a 69 65 54 60 40 34 24 20|26 46 48 28',
    S:'00 02 42 44 14 05 09 1a 6a 68 28 26 56 65 61 50',
    T:'20 28 08 0a 6a 68 48 40',
    U:'10 01 0a 2a 22 42 4a 6a 61 50',V:'20 0a 2a 33 4a 6a 40'
  };
  for(const [line,y,h,width] of [['UNIVERSE EATING',.102,.026,.333],['CHAMPION',.050,.041,.304]]){
    const total=Array.from(line).reduce((a,c)=>a+(c==='I'?4:8),-2);
    let x=-width/2;
    for(const c of line){
      if(c!==' '){
        const paths=glyphs[c].split('|').map(path=>path.split(' ').map(s=>
          new T.Vector2(parseInt(s[0],16)*width/total,parseInt(s[1],16)*h/10)));
        const shape=new T.Shape(paths[0]);
        if(paths[1])shape.holes.push(new T.Path(paths[1]));
        mesh(parent,new T.ExtrudeGeometry(shape,{bevelEnabled:false,depth:.0016}),ink,x,y,.171);
      }
      x+=(c==='I'?4:8)*width/total;
    }
  }
}

function cup(body,gold,red,blue,ink){
  const turn=(mat,rows)=>mesh(body,new T.LatheGeometry(rows.map(p=>new T.Vector2(...p)),96),mat);
  const bead=(mat,y,r,t)=>{ring(body,mat,0,y,0,r,t,96,10).rotation.x=PI/2};
  // Three stepped tiers and a gold pinstripe around the plinth.
  box(body,blue,0,.022,0,.493,.044,.36,.016,3);
  box(body,gold,0,.036,0,.482,.018,.355,.007,2);
  box(body,blue,0,.087,0,.453,.111,.315,.025,3);
  box(body,gold,0,.143,0,.46,.021,.324,.009,2);
  box(body,blue,0,.156,0,.417,.025,.302,.01,2);
  box(body,gold,0,.087,.158,.425,.11,.018,.008,3);
  box(body,blue,0,.087,.166,.412,.1,.009,.004,2);
  inscription(body,ink);
  for(const s of [-1,1]){
    star(body,gold,s*.176,.071,.172,.014);
    ball(body,gold,s*.19,.115,.171,.004);
  }
  turn(gold,[[.001,.166],[.158,.166],[.159,.174],[.151,.182],[.122,.186],[.117,.196],
    [.113,.2],[.081,.207],[.064,.216],[.055,.229],[.051,.25],[.052,.278],[.067,.292],
    [.091,.302],[.105,.305],[.118,.314],[.121,.325],[.119,.332],[.14,.34],[.173,.355],
    [.206,.379],[.236,.417],[.254,.457],[.267,.515],[.275,.577],[.283,.611],
    [.298,.627],[.298,.642],[.29,.647],[.274,.636],[.26,.6],[.21,.51],[0,.452]]);
  for(const [y,r,t] of [[.181,.144,.006],[.221,.062,.009],[.282,.064,.009],[.309,.115,.009],
    [.334,.124,.006],[.577,.278,.0065],[.617,.294,.006],[.641,.293,.014]])bead(gold,y,r,t);
  turn(blue,[[.275,.576],[.281,.582],[.295,.617],[.279,.62]]);
  turn(red,[[.055,.223],[.061,.237],[.064,.25],[.062,.265],[.056,.284]]);
  for(let i=0;i<30;i++){
    const a=i*TAU/30;
    ball(body,ink,.289*sin(a),.598,.289*cos(a),.0058);
  }
  // The shield follows the outward tilt of the bowl. Its border casts
  // a shadow around a red enamel field and raised numeral.
  const badge=group(body,0,.464,.26);badge.rotation.x=.28;
  const disc=(mat,r,z,d)=>{mesh(badge,new T.CylinderGeometry(r,r,d,72),mat,0,0,z).rotation.x=PI/2};
  disc(blue,.112,-.008,.026);disc(gold,.108,.004,.016);disc(red,.097,.012,.012);
  ring(badge,gold,0,0,.013,.103,.006,72,12);
  ring(badge,gold,0,0,.018,.088,.0022,72,8);
  const one=[[-.04,-.061],[.042,-.061],[.042,-.043],[.019,-.04],[.019,.062],[-.007,.062],
    [-.042,.041],[-.032,.019],[-.013,.028],[-.013,-.04],[-.04,-.043]];
  casting(badge,gold,one,.012,.003,0,0,.019);
  casting(badge,ink,one,.001,0,0,0,.0341);
  for(const s of [-1,1]){
    star(badge,gold,.061*s,0,.019,.013);
    const sweep=points=>points.map(([x,y,z=0])=>[s*x,y,z]);
    const scroll=sweep([[.184,.38],[.314,.407],[.433,.473],[.497,.565],[.504,.642],
      [.476,.694],[.423,.71],[.356,.688],[.304,.644],[.278,.629]]);
    tube(body,gold,scroll,.024,68,14);
    tube(body,blue,scroll.map(([x,y])=>[x,y,.022]),.0053,64,8);
    tube(body,gold,sweep([[.218,.417],[.322,.444],[.398,.492],[.438,.549],[.447,.592],
      [.425,.613],[.398,.601],[.398,.582]]),.0105,40,10);
    ball(body,gold,.398*s,.581,0,.016);
    ball(body,gold,.433*s,.704,0,.041,.041,.029,24);
    ball(body,red,.433*s,.704,.017,.033,.033,.019,20);
    star(body,ink,.433*s,.704,.036,.021);
    // A little fork and spoon rise behind the globe.
    const handle=group(body,.147*s,.56,-.096);
    handle.rotation.z=-.51*s;
    tube(handle,gold,[[0,0,0],[0,.156,0],[0,.257,-.01],[0,s<0?.311:.295,0]],.011,18,10);
    ball(handle,gold,0,.262,-.01,.019,.011,.016);
    if(s<0){
      casting(handle,gold,[[-.011,.29],[-.045,.334],[-.045,.35],[.045,.35],[.045,.334],[.011,.29]],
        .018,.003,0,0,-.009);
      for(const i of [-3,-1,1,3]){
        const x=i*.013;
        tube(handle,gold,[[x,.346,0],[x,.389,.006],[x,.424,.012]],.0065,12,8);
        ball(handle,gold,x,.424,.012,.0065,.012,.0065);
      }
    }else{
      const spoon=new T.SphereGeometry(1,36,26),p=spoon.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i);
        p.setXYZ(i,x*(.051+.01*y),y*.077,.023*(x*x+y*y)+.006*p.getZ(i));
      }
      spoon.computeVertexNormals();
      mesh(handle,spoon,gold,0,.361,0);
    }
    // Interlocking laurel leaves beside the winner's medallion.
    const vine=sweep([[.067,.355,.165],[.119,.383,.184],[.153,.438,.191],
      [.167,.483,.203],[.17,.536,.213]]);
    tube(body,gold,vine,.004,24,8);
    for(let i=0;i<5;i++){
      const t=i/4;
      for(const k of [-1,1]){
        const x=.106+.067*(1-(1-t)**2)+k*.017;
        const leaf=ball(body,gold,s*x,.395+.136*t+.006*k,.196+.025*t-.015*k,.012,.032,.006,14);
        leaf.rotation.z=-s*(.35*(1-t)+k*.65);
      }
    }
  }
}

// Bake the static castings in trophy space once. All the leaves, letters,
// handles and beads with the same finish then share one draw.
function consolidate(body){
  const bins=new Map();
  body.updateWorldMatrix(true,true);
  const inverse=body.matrixWorld.clone().invert();
  body.traverse(o=>{
    if(!o.isMesh)return;
    const geo=o.geometry.clone();
    if(!geo.index){
      const index=new Uint16Array(geo.attributes.position.count);
      for(let i=0;i<index.length;i++)index[i]=i;
      geo.setIndex(new T.BufferAttribute(index,1));
    }
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
    if(!bins.has(o.material))bins.set(o.material,[]);
    bins.get(o.material).push(geo);
  });
  body.clear();
  for(const [mat,parts] of bins)mesh(body,mergeGeometries(parts),mat);
}

function glints(body){
  const map=pixels(96,96,(i,j)=>{
    const x=abs((i-47.5)/48),y=abs((j-47.5)/48),r=Math.hypot(x,y);
    const rays=fade(.07,.008,min(x,y))*(1-min(1,r))**1.25;
    const alpha=fade(1,.77,r)*(exp(-5*r)+rays+exp(-145*r*r));
    return [255,247,187,255*alpha];
  });
  return [[-.438,.725,.045,.151],[.26,.645,.16,.18],[-.078,.54,.293,.102],
    [.508,.615,.038,.129],[-.181,.147,.173,.089],[.024,.521,.31,.111],
    [-.375,.94,-.052,.129],[.184,.428,.217,.128]].map(([x,y,z,size],i)=>{
      const sprite=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,blending:T.AdditiveBlending}));
      sprite.position.set(x,y,z);sprite.scale.setScalar(0);body.add(sprite);
      return t=>{
        const phase=(t-24.62-.412*i+7.4)%3.7;
        const u=min(1,phase/.51),l=sin(u*PI)**2;
        sprite.visible=l>.002;
        sprite.scale.setScalar(size*l);
        sprite.material.rotation=u*.86-.3;
      };
    });
}

export function trophy(scene){
  const root=group(scene,0,.055,.05,0,'Universe Eating Championship');
  const body=group(root,0,0,0,0,'The golden cup');
  const gold=goldStudio();
  const red=new T.MeshStandardMaterial({color:0xc51627,emissive:0x390109,roughness:.24,metalness:.22});
  const blue=new T.MeshStandardMaterial({color:0x072738,roughness:.28,metalness:.12});
  const ink=new T.MeshBasicMaterial({color:0xffedab});
  cup(body,gold,red,blue,ink);consolidate(body);
  const planet=cakeGlobe(root),sparkle=glints(body);
  root.visible=false;
  return function animate(t){
    root.visible=t>=24.05&&t<35;
    if(!root.visible)return;
    const a=t-25.35,drop=max(0,-a),rest=max(0,a),slide=fade(33.65,34.75,t);
    // The cup falls in one piece. It rebounds twice on the counter,
    // then rocks on alternating edges of the plinth as the globe turns.
    const bounce=a<.3?a*(.3-a):(a-.3)*(.426-a);
    const rock=.132*drop+.146*sin(rest*29)*exp(-rest*5.7);
    const lift=drop?min(3.96,drop*(7.42-4.9*min(.76,drop))):4.9*max(0,bounce);
    root.position.set(.19*drop-2.3*slide,.002+lift+.245*abs(sin(rock)),.05);
    root.rotation.set(.11*drop,-.77*drop-.38*exp(-rest*6)+.075*sin(1.13*(t-26.4))-.24*slide,rock);
    planet.rotation.y=.085*sin((t-27)*1.28)-1.55*exp(-rest*2.5)+.21*sin(rest*9)*exp(-rest*2.7);
    planet.position.y=.859+.103*sin(rest*16.1)*exp(-rest*4.5);
    for(const glint of sparkle)glint(t);
  };
}
