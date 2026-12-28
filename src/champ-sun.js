// Dessert service. Everything, including the solar eruptions, can be
// scrubbed from the film clock without simulating any previous frames.
import * as T from 'three/webgpu';
import {clamp,fade,mix,rng} from './scalar.js';

const {sin,cos,exp,sqrt,abs,PI}=Math, tau=2*PI;
function paint(w,h,pixel,repeat=false){
  const data=new Uint8ClampedArray(4*w*h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    pixel((i+.5)/w,(j+.5)/h,data,4*(j*w+i));
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),w,h);
  map.colorSpace=T.SRGBColorSpace;
  if(repeat)map.wrapS=T.RepeatWrapping;
  map.generateMipmaps=true;map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;map.needsUpdate=true;
  return map;
}

// A chrome test sphere facing the dining room. Reflect the booths, blue
// glass, overhead light boxes and brass trim into each turned profile.
export function polish(gilt){
  const stops=[
    [-1,250,250,233],[-.8,137,178,186],[-.58,219,237,230],[-.39,126,158,161],
    [-.26,55,73,84],[-.21,111,76,75],[-.17,35,48,60],[-.115,46,88,99],
    [-.095,190,239,237],[-.075,253,248,232],[.005,190,217,224],[.23,92,128,149],
    [.37,152,190,207],[.51,231,243,247],[.69,191,220,232],[.79,65,99,118],
    [.83,131,176,193],[.87,251,249,233],[.915,149,199,205],[.99,253,252,240],[1.1,255,255,252]
  ];
  const matcap=paint(256,256,(u,v,d,k)=>{
    const x=(u-.5)/.495,y=(v-.5)/.495,r=x*x+y*y;
    const h=y+.097*x*x-.039*x;
    let i=1;
    while(i<stops.length-1&&stops[i][0]<h)i++;
    const a=stops[i-1],b=stops[i],t=clamp((h-a[0])/(b[0]-a[0]),0,1);
    const z=sqrt(Math.max(0,1-r)),p=(x+.16*y)/(.34+z);
    const band=(at,width,soft)=>fade(width+soft,width-soft,abs(p-at));
    const window=fade(-.4,.05,h)*fade(.84,.48,h);
    const streak=window*(.65*band(-.41,.089,.04)+.48*band(-.234,.022,.016)+
      .72*band(.598,.047,.023)+.32*band(.41,.09,.099));
    const bevel=.95*fade(.91,.975,r)*fade(1,.988,r);
    const light=streak+bevel+.49*band(-.875,.15,.11)+.13*band(.013,.133,.092)
      +.8*exp(-130*(x+.31)**2-235*(y-.515)**2);
    const shade=.924-.36*band(.74,.06,.048)-.3*band(-.605,.081,.03);
    const red=mix(a[1],b[1],t)*shade+light*206;
    const green=mix(a[2],b[2],t)*shade+light*193;
    const blue=mix(a[3],b[3],t)*shade+light*182;
    if(gilt){
      const l=(red+green+blue)/3;
      d[k]=l*1.28+16;d[k+1]=l*.96-22;d[k+2]=.45*l-19+Math.max(0,l-237)*.66;
    }else{d[k]=red;d[k+1]=green;d[k+2]=blue}
    d[k+3]=255;
  });
  return new T.MeshMatcapMaterial({matcap});
}

function object(parent,geo,mat,y=0){
  const o=new T.Mesh(geo,mat);
  o.position.y=y;parent.add(o);return o;
}
function turned(parent,mat,profile,n=88){
  return object(parent,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),n),mat);
}
function bead(parent,mat,r,y,thickness){
  const o=object(parent,new T.TorusGeometry(r,thickness,8,r<.13?48:88),mat,y);
  o.rotation.x=PI/2;
  return o;
}
function glow(map,opacity=1,color=0xffffff){
  return {map,color,opacity,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false};
}
function disc(parent,mat,w,y){
  const o=object(parent,new T.PlaneGeometry(w,w),mat,y);
  o.rotation.x=-PI/2;
  return o;
}
function glint(parent,map,x,y,z){
  const o=new T.Sprite(new T.SpriteMaterial(glow(map)));
  o.position.set(x,y,z);parent.add(o);
  return o;
}
function service(root,lid){
  const chrome=polish(false),gold=polish(true);
  const teal=new T.MeshMatcapMaterial({matcap:chrome.matcap,color:0x239497});
  const red=new T.MeshMatcapMaterial({matcap:chrome.matcap,color:0xff4152});
  const jet=new T.MeshBasicMaterial({color:0x71fff6});
  turned(root,teal,[[0,0],[.322,0],[.342,.003],[.347,.009],[.364,.022],[.399,.031]]);
  bead(root,jet,.35,.014,.004);
  turned(root,chrome,[[0,.019],[.353,.019],[.438,.025],[.572,.044],[.626,.051],
    [.657,.057],[.665,.065],[.664,.074],[.653,.079],[.626,.08],[.568,.072],
    [.51,.068],[.448,.062],[.391,.057],[.341,.055],[0,.055]]);
  bead(root,gold,.661,.072,.007);
  bead(root,gold,.633,.08,.003);
  bead(root,gold,.594,.077,.0032);
  bead(root,gold,.47,.066,.003);
  // Repeating diamond cuts and incised scallops on the upper shoulder.
  const engraving=paint(128,48,(u,v,d,k)=>{
    const x=abs(u-.5),y=abs(v-.5);
    const cut=y*1.15+x*3.6<.45||abs(y-.21-.092*cos(tau*u))<.039;
    d[k]=cut?255:95;d[k+1]=cut?224:151;d[k+2]=cut?159:157;d[k+3]=255;
  },true);
  engraving.repeat.x=56;
  turned(root,new T.MeshMatcapMaterial({matcap:chrome.matcap,map:engraving}),
    [[.632,.0818],[.594,.078]],112);

  // A hollow bell with a rolled lip. The concave side heats up when the
  // star breaks free, while the exterior stays cool and reflective.
  const bell=[];
  for(let j=0;j<=28;j++){
    const a=PI*j/56;
    bell.push([.558*cos(a),.117+.388*sin(a)]);
  }
  const inside=new T.MeshMatcapMaterial({matcap:gold.matcap,side:T.BackSide});
  const shell=turned(lid,chrome,[[.573,.08],[.577,.089],[.575,.1],[.565,.107],...bell],192);
  // Flute the shoulder. The vertical ribs roll the softbox reflections
  // as the lid tilts, then taper out underneath the handle.
  const {position,uv}=shell.geometry.attributes;
  for(let i=0;i<position.count;i++){
    const a=uv.getX(i)*tau,y=position.getY(i);
    const stripe=(1-cos(24*a))**2*.25;
    const flute=.0036*fade(.22,.307,y)*fade(.5,.411,y)*stripe;
    position.setXYZ(i,position.getX(i)-flute*sin(a),y,position.getZ(i)-flute*cos(a));
  }
  shell.geometry.computeVertexNormals();
  const {normal}=shell.geometry.attributes,row=bell.length+4,n=new T.Vector3();
  for(let i=0;i<row;i++){
    const j=position.count-row+i;
    n.fromBufferAttribute(normal,i).add(new T.Vector3().fromBufferAttribute(normal,j)).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);normal.setXYZ(j,n.x,n.y,n.z);
  }
  shell.castShadow=true;
  object(lid,shell.geometry,inside);
  bead(lid,gold,.575,.085,.0075);
  bead(lid,gold,.558,.121,.0045);
  bead(lid,gold,.555,.156,.0022);
  // Match the star border on the winner's place setting.
  const enamel=paint(160,64,(u,v,d,k)=>{
    const x=abs(u-.5),y=abs(v-.5);
    const star=sqrt(x*2.55)+sqrt(y)<.65||((x-.32)*2.55)**2+y*y<.005;
    const trim=star||abs(y-.434)<.018;
    d[k]=trim?255:33;d[k+1]=trim?218:101;d[k+2]=trim?132:111;d[k+3]=255;
  },true);
  enamel.repeat.x=32;
  const trim=Array.from({length:6},(_,i)=>{
    const y=.165+.009*i;
    return [.558*sqrt(1-((y-.117)/.388)**2)+.0014,y];
  });
  turned(lid,new T.MeshMatcapMaterial({matcap:chrome.matcap,map:enamel}),trim,192);
  for(const [r,y] of [trim[0],trim[5]])bead(lid,gold,r,y,.0026);
  turned(lid,gold,[[.094,.497],[.096,.506],[.084,.514],[.059,.518],[.036,.529],
    [.026,.549],[.032,.566],[.046,.575]],56);
  bead(lid,teal,.089,.511,.004);
  const cherry=object(lid,new T.SphereGeometry(.053,36,24),red,.58);
  cherry.scale.set(1.12,.932,1.12);
  const orbit=bead(lid,gold,.079,.58,.0065);
  orbit.rotation.z=.25;orbit.rotation.order='ZXY';
  orbit.rotation.x=1.24;

  const flash=paint(128,128,(u,v,d,k)=>{
    const x=abs(2*u-1),y=abs(2*v-1),r=sqrt(x*x+y*y);
    d[k]=255;d[k+1]=250;d[k+2]=215;
    d[k+3]=255*(exp(-5*r)+exp(-70*x*y)*fade(.98,0,r)**2);
  });
  const wink=glint(lid,flash,-.072,.569,.035);
  const second=glint(lid,flash,-.328,.325,.393);
  const seam=bead(root,new T.MeshBasicMaterial(glow(null,0,0xffcf57)),.57,.078,.011);
  const hover=bead(root,jet,.614,.052,.004);
  const jets=Array.from({length:2},()=>bead(root,new T.MeshBasicMaterial(glow(null,1,0x59fff4)),.4,0,.005));
  return t=>{
    hover.visible=t<37.18;
    for(let i=0;i<jets.length;i++){
      const f=((t-35)*2.28+i*.5)%1,o=jets[i];
      o.visible=t<37.18;
      o.position.y=.025-f*root.position.y;
      o.scale.setScalar(.96+.39*f);o.material.opacity=.67*sin(f*PI)*fade(.02,.13,root.position.y);
    }
    wink.scale.setScalar(.31*fade(.43,0,abs(t-37.56)));
    second.scale.setScalar(.38*fade(.41,0,abs(t-37.87)));
    seam.material.opacity=fade(39.74,40.7,t)*fade(41.14,40.79,t)*(.82+.18*sin(33*t));
    seam.visible=seam.material.opacity>0;
    inside.color.setRGB(1,.56+.3*fade(40.67,40.99,t),.53);
  };
}

// Tileable value noise. Domain warping gives adjacent hot cells rolling
// filament edges and lets the two shells drift without crossing a seam.
function turbulence(){
  const random=rng(474),grid=Float32Array.from({length:65536},random);
  return (x,y,n)=>{
    x*=n;y*=n;
    const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j;
    const mask=n-1,a=i&mask,b=(i+1)&mask,c=(j&mask)<<8,e=((j+1)&mask)<<8;
    const t=fx*fx*(3-2*fx);
    return mix(mix(grid[c+a],grid[c+b],t),mix(grid[e+a],grid[e+b],t),fy*fy*(3-2*fy));
  };
}
function photosphere(noise){
  return paint(640,320,(u,v,d,k)=>{
    const x=u+.047*noise(u,v*.5,8)+.013*noise(u,v*.5,32);
    const y=v*.5+.05*noise(u+.38,v*.5,8)+.01*noise(u,v*.5+.33,32);
    const cells=noise(x,y,32)*.26+noise(x,y,64)*.23+noise(x,y,128)*.19+noise(x,y,256)*.14;
    const field=cells+noise(x,y,8)*.18;
    const f=fade(.31,.674,field);
    const loops=fade(.027,0,abs(field-.466));
    const spots=fade(.39,.24,field)*fade(.41,.17,noise(x,y,16));
    d[k]=249+22*f-103*spots;d[k+1]=79+164*f+loops*25-48*spots;
    d[k+2]=5+105*f*f+loops*15;d[k+3]=255;
  },true);
}
function atmosphere(noise){
  return paint(384,384,(u,v,d,k)=>{
    const x=2*u-1,y=2*v-1,r=sqrt(x*x+y*y),a=Math.atan2(y,x)/tau;
    const bend=a+.026*noise(a,r,16);
    const rays=noise(bend,r*.1,32)*.55+noise(bend,r*.05,128)*.45;
    const fuzz=noise(a,r,64);
    const edge=Math.max(0,r-.39-.018*fuzz);
    const fire=exp(-edge*(19+35*(1-rays)));
    d[k]=255;d[k+1]=92+88*fire;d[k+2]=17+28*fire;
    d[k+3]=255*fade(1,.8,r)*fade(-.39,-.26,y)*(.98*fire+(.26+.68*rays*rays)*exp(-6*edge));
  });
}

// Narrow magnetic arches with luminous cores and diffuse outer strands.
// They grow out of the surface in three dimensions. Near-side filaments
// cross the visible disc and the sphere occludes the far-side ones.
function prominences(parent){
  const random=rng(412),arcs=[],indices=[],count=32,steps=36;
  const geo=new T.BufferGeometry(),n=count*(steps+1)*2;
  const pos=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
  const uv=new T.BufferAttribute(new Float32Array(n*2),2);
  const profile=paint(128,16,(u,v,d,k)=>{
    const q=abs(2*u-1),core=exp(-80*q*q);
    d[k]=255;d[k+1]=65+166*core;d[k+2]=12+113*core;
    d[k+3]=255*(.74*core+.52*exp(-5*q*q)+.26*exp(-440*(q-.44)**2));
  });
  for(let i=0;i<count;i++){
    const a=i===0?.59:i===1?2.78:i===2?1.96:random()*tau;
    const size=i<3?1.2:random.range(.19,.82);
    arcs.push({a,size,depth:i<3?-.12:random.range(-.35,.69),speed:random.range(1.6,4.1),
      phase:random()*tau,span:random.range(.115,.27),lean:random.range(-.21,.21)});
    for(let j=0;j<=steps;j++){
      const k=2*(i*(steps+1)+j);
      uv.setXY(k,0,j/steps);uv.setXY(k+1,1,j/steps);
      if(j)indices.push(k-2,k-1,k,k,k-1,k+1);
    }
  }
  geo.setAttribute('position',pos);geo.setAttribute('uv',uv);geo.setIndex(indices);
  const mat=new T.MeshBasicMaterial({...glow(profile),side:T.DoubleSide});
  mat.forceSinglePass=true;
  const mesh=object(parent,geo,mat);mesh.frustumCulled=false;
  const xs=new Float32Array(steps+1),ys=new Float32Array(steps+1),zs=new Float32Array(steps+1);
  return time=>{
    let k=0;
    for(const {a,size,depth,speed,phase,span,lean} of arcs){
      const t=time*speed+phase,w=size*(.36+.13*sin(t));
      const angle=a+time*.047+.058*sin(t*.5);
      const c=cos(angle),s=sin(angle),z=depth+.095*cos(t),b=sqrt(1-z*z);
      for(let j=0;j<=steps;j++){
        const f=PI*j/steps,up=sin(f);
        const r=.939+w*up+.009*up*sin(f*8-t*3);
        const dx=size*span*cos(f)+up*(lean+.04*sin(t*2+f*3));
        xs[j]=r*b*c-dx*s;ys[j]=r*b*s+dx*c;zs[j]=z*r+up*.085*cos(t+f*3);
      }
      // Use the tangent across the sample, limiting the width of the
      // ribbon where the plasma turns back over a very tight radius.
      for(let j=0;j<=steps;j++){
        const before=Math.max(0,j-1),after=Math.min(steps,j+1);
        const dx=xs[after]-xs[before],dy=ys[after]-ys[before];
        const width=(.028+.034*size)*(.79+.21*sin(5*PI*j/steps-t));
        const sc=Math.min(1.16,width/sqrt(dx*dx+dy*dy+1e-7));
        const ex=dy*sc,ey=-dx*sc;
        pos.setXYZ(k++,xs[j]-ex,ys[j]-ey,zs[j]);pos.setXYZ(k++,xs[j]+ex,ys[j]+ey,zs[j]);
      }
    }
    pos.needsUpdate=true;
  };
}

function stellar(root){
  const sun=new T.Group();sun.name='The Sun';root.add(sun);
  const noise=turbulence(),map=photosphere(noise);
  const limb=paint(128,128,(u,v,d,k)=>{
    const r=((u-.5)**2+(v-.5)**2)*4;
    d[k]=255;d[k+1]=255-127*r*r;d[k+2]=255-185*r;d[k+3]=255;
  });
  const geo=new T.SphereGeometry(1,72,48);
  const star=object(sun,geo,new T.MeshMatcapMaterial({map,matcap:limb,fog:false}));
  // Hot granules drift across the broader convective plumes. Use a wrapped
  // slice of the noise grid so even at close range there is no UV seam.
  const grains=paint(256,256,(u,v,d,k)=>{
    const bend=noise(u,v,256);
    const f=noise(u+.004*bend,v-.004*bend,256)*.62+noise(u,v,64)*.38;
    d[k]=255;d[k+1]=84+158*f;d[k+2]=112*f;d[k+3]=130+125*fade(.12,.62,f);
  },true);
  grains.wrapT=T.RepeatWrapping;grains.repeat.set(4,2);
  const gas=object(sun,geo,new T.MeshBasicMaterial(glow(grains,.32)));
  gas.scale.setScalar(1.004);
  const corona=glint(sun,atmosphere(noise),0,0,0);
  const flare=prominences(sun);
  const bloom=paint(128,128,(u,v,d,k)=>{
    const r=sqrt((u-.5)**2+(v-.5)**2)*2;
    d[k]=255;d[k+1]=171+74*exp(-3*r);d[k+2]=45+157*exp(-6*r);
    d[k+3]=255*fade(1,0,r)**2;
  });
  // Lens effects stay on the projected centre, including on the reverse
  // angle. Keep the depth test for the corona and the plasma themselves.
  const flash=glint(sun,bloom,0,0,0);
  const streak=glint(sun,bloom,0,0,0);
  flash.material.depthTest=streak.material.depthTest=false;
  const reflection=disc(root,new T.MeshBasicMaterial(glow(bloom)),1.44,.078);
  return t=>{
    sun.visible=t>=40.65;
    reflection.material.opacity=fade(40.41,40.88,t);
    reflection.visible=reflection.material.opacity>0;
    if(!sun.visible)return;
    const grow=fade(40.92,42.49,t),burst=fade(40.69,41.03,t);
    const after=fade(41.75,42.6,t);
    const r=.157+.046*burst+.263*grow+.004*after*sin(4.2*t);
    sun.position.y=r+.108+.009*after*sin(3.3*t);
    sun.scale.setScalar(r);
    star.rotation.set(-.125+.092*sin(t*2),.33*t,-.23);
    gas.rotation.set(-.38,-.14*t,.12*sin(t*2.13));
    const pulse=fade(40.78,41.02,t)*fade(41.59,41.02,t);
    corona.scale.setScalar(5.15+.18*grow+.09*sin(t*8));
    corona.material.opacity=fade(40.73,40.98,t);
    corona.material.rotation=.078*sin(t*2.4);
    flash.visible=streak.visible=pulse>0;
    flash.scale.setScalar(4.8);streak.scale.set(14,.46,1);
    flash.material.opacity=pulse*.81;streak.material.opacity=pulse;
    flare(t-41);
  };
}

export function dessert(scene){
  const root=new T.Group(),lid=new T.Group();
  root.name='Dessert service';lid.name='Silver cloche';
  root.add(lid);scene.add(root);
  const plate=service(root,lid),light=stellar(root);
  const shadowMap=paint(96,96,(u,v,d,k)=>{
    const r=2*sqrt((u-.5)**2+(v-.5)**2);
    d[k]=d[k+1]=d[k+2]=255;d[k+3]=255*fade(1,.41,r);
  });
  const shadow=disc(root,new T.MeshBasicMaterial({map:shadowMap,color:0x141223,
    transparent:true,depthWrite:false}),1.54,.001);
  const cushion=disc(root,new T.MeshBasicMaterial(glow(shadowMap,.55,0x2effec)),1.5,.002);
  function animate(t){
    root.visible=t>=35;
    if(!root.visible)return;
    const glide=fade(35,36.79,t),brake=fade(36.48,37.2,t);
    const y=(1-brake)*(.197+.022*sin((t-35)*7.8));
    root.position.set(3*(1-glide)-.075*fade(36.25,36.8,t)*(1-brake),y,.15);
    shadow.position.y=.001-y;cushion.position.y=.002-y;
    shadow.material.opacity=(.37+.37*brake)*mix(1,.55,fade(40.6,41.3,t));
    cushion.material.opacity=.57*(1-brake);cushion.visible=t<37.2;
    const open=fade(40.65,41.26,t),exit=fade(41,42.1,t);
    lid.visible=t<42.1;
    const shake=Math.max(0,t-37.1),chatter=sin(41*shake)*exp(-9*shake);
    const flip=sin(PI*open);
    lid.position.set(-.524*open-1.6*exit,.89*open+1.72*exit+.086*flip+.026*abs(chatter),-.18*exit);
    lid.rotation.set(-.16*open-.64*exit+.021*chatter,-.37*exit-.31*flip,.19*open+.44*exit+.054*flip+.03*chatter);
    plate(t);light(t);
  }
  animate.root=root;
  animate(0);
  return animate;
}
