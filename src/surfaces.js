// Shared surface library. The street batches, cut-out shell and the
// saved rest pose on the fork all keep the same original UVs. Build a
// small set of seamless linear maps once, then let hardware mip filtering
// carry the grain down to subpixel size as the player grows.
import * as T from 'three/webgpu';

const tiles=new Map(),treated=new WeakSet();
const twoPi=Math.PI*2;
// Tile width, spatial frequencies (x,y,amplitude), relief and amount
// of variation in the microfacet roughness.
const profiles={
  aggregate:[512,[[13,15,.43],[91,82,.21],[227,239,.48]],.35,.32],
  stone:[256,[[7,5,.36],[54,43,.17],[122,114,.28]],.245,.31],
  soil:[256,[[11,19,.59],[39,37,.36],[83,98,.29]],.48,.25],
  timber:[512,[[13,3,.51],[54,7,.43],[163,24,.23]],.93,.38],
  projector:[128,[[8,10,.041]],.048,.13],
  signal:[128,[[9,9,.065]],.58,.29],
  leaf:[128,[[7,13,.35],[28,22,.29],[36,54,.16]],.52,.27],
  slate:[256,[[5,7,.33],[47,58,.23],[99,119,.29]],.5,.36],
  brick:[256,[[9,12,.29],[31,45,.28],[81,95,.32]],.58,.39],
  enamel:[128,[[5,4,.41],[40,33,.31],[54,59,.19]],.054,.24],
  glass:[128,[[5,6,.68],[10,17,.21]],.019,.13],
  brushed:[128,[[4,6,.39],[8,27,.33],[18,53,.4]],.079,.28],
  glaze:[128,[[8,10,.19],[24,22,.27],[53,57,.3]],.022,.31],
  rubber:[128,[[8,8,.37],[29,30,.32],[56,55,.37]],.19,.25],
  cotton:[128,[[4,8,.28],[28,34,.26],[48,51,.33]],.23,.29],
  skin:[128,[[5,6,.42],[34,32,.22],[49,58,.37]],.072,.17]
};

function layer(field,w,n,m,gain,rng){
  const grid=Float32Array.from({length:n*m},()=>rng()-.5);
  for(let j=0;j<w;j++){
    const y=j*m/w,v=y|0,t=y-v,sy=t*t*(3-2*t);
    const a=v*n,b=(v+1)%m*n;
    for(let i=0;i<w;i++){
      const x=i*n/w,u=x|0,s=x-u,sx=s*s*(3-2*s),q=(u+1)%n;
      const p0=grid[a+u]+sx*(grid[a+q]-grid[a+u]);
      const p1=grid[b+u]+sx*(grid[b+q]-grid[b+u]);
      field[j*w+i]+=(p0+sy*(p1-p0))*gain;
    }
  }
}
function course(x,y,brick){
  const row=y*(brick?12:7);
  const edge=Math.abs(row-Math.round(row));
  const col=x*5+Math.floor(row)*.5;
  const joint=Math.abs(col-Math.round(col));
  // Match the transitions already painted into the tile.
  const groove=Math.min(1,edge/(brick?.126:.069),joint/.037);
  return (groove-1)*.73+(brick?0:(row%1)*.31);
}
function texture(bytes,width,name){
  const t=new T.DataTexture(bytes,width,width,T.RGBAFormat);
  t.name=name;t.wrapS=t.wrapT=T.RepeatWrapping;
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}

export function surfaceMaps(kind){
  if(tiles.has(kind))return tiles.get(kind);
  let seed=483482;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const [width,layers,relief,spread]=profiles[kind];
  const field=new Float32Array(width*width),mask=width-1;
  const normal=new Uint8ClampedArray(field.length*4),grain=new Uint8ClampedArray(field.length*4);
  const pigment=kind==='projector'||kind==='signal'?new Uint8ClampedArray(field.length*4):null;
  for(const [x,y,gain]of layers)layer(field,width,x,y,gain,rng);
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const k=x+y*width;
    if(kind==='slate'||kind==='brick')field[k]+=course(x/width,1-y/width,kind==='brick');
    if(kind==='cotton')field[k]+=.109*Math.sin(x*twoPi*34/width)*Math.sin(y*twoPi*41/width);
    if(kind==='aggregate')field[k]+=(rng()-.5)*.255;
    if(kind==='timber'){
      const phase=twoPi*x/width,along=twoPi*y/width;
      const bend=Math.sin(phase*6+along*2)+.63*Math.cos(phase*9-along);
      const ridge=.5+.5*Math.sin(phase*31+bend+field[k]*4.7);
      field[k]-=.72*ridge**7;
    }
    if(kind==='projector'){
      const r=y/width,a=x*twoPi/width;
      const ring=.311+.429*r+.23*Math.exp(-(((r-.171)*22)**2));
      const flutes=.185*Math.cos(a*28)*(1-r)**3;
      const p=4*k,s=ring+flutes;
      pigment[p]=172*s; pigment[p+1]=224*s; pigment[p+2]=255*s; pigment[p+3]=255;
      field[k]+=flutes*.48;
    }
    if(kind==='signal'){
      const u=x*twoPi/width,v=y*twoPi/width;
      const facet=Math.abs(Math.sin(3*u+.17))*Math.abs(Math.sin(7*v+.1));
      field[k]+=facet;
      pigment.fill(136+facet*119,4*k,4*k+3);pigment[4*k+3]=255;
    }
  }
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const k=x+y*width,p=k*4;
    const dx=(field[((x-1)&mask)+y*width]-field[((x+1)&mask)+y*width])*relief;
    const dy=(field[((y-1)&mask)*width+x]-field[((y+1)&mask)*width+x])*relief;
    const scale=127.5/Math.sqrt(1+dx*dx+dy*dy);
    normal[p]=127.5+dx*scale;normal[p+1]=127.5+dy*scale;
    normal[p+2]=127.5+scale;normal[p+3]=255;
    const r=Math.min(1,Math.max(0,.36+field[k]+.24*(rng()-.5)));
    grain[p]=grain[p+1]=grain[p+2]=255*(1-spread*r);grain[p+3]=255;
  }
  const maps={
    normal:texture(new Uint8Array(normal.buffer),width,kind+' / relief'),
    roughness:texture(new Uint8Array(grain.buffer),width,kind+' / roughness')
  };
  // Keep the relief of mortar and slate aligned with the painted courses
  // when a wall or roof recedes at a sharp angle to the camera.
  if(kind==='brick'||kind==='slate')maps.normal.anisotropy=maps.roughness.anisotropy=4;
  if(pigment)maps.color=texture(new Uint8Array(pigment.buffer),width,kind+' / optics');
  if(kind==='timber')maps.height=field;
  tiles.set(kind,maps);
  return maps;
}

// Modulate the original bark wash so fine vertical fissures stay
// legible in shadow too. All animated and still trunks share one canvas.
const glazedWood=new WeakSet();
function carveGrain(map,maps){
  if(!map||glazedWood.has(map))return;
  const image=map.image,g=image?.getContext?.('2d');
  if(!g?.getImageData)return;
  const {width:w,height:h}=image,pixels=g.getImageData(0,0,w,h);
  const n=maps.normal.image.width;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const row=Math.floor((map.flipY?h-j-1:j)*n/h);
    const value=maps.height[row*n+Math.floor(i*n/w)];
    const scale=1.03+Math.max(-.39,Math.min(.17,value*.413));
    const p=4*(i+j*w);
    pixels.data[p]*=scale;pixels.data[p+1]*=scale;pixels.data[p+2]*=scale;
  }
  g.putImageData(pixels,0,0);map.needsUpdate=true;glazedWood.add(map);
}

const painted={
  'Gouache · pavement':'aggregate','Gouache · sandstone':'stone',
  'Gouache · grass':'soil','Gouache · mulch':'soil',
  'House / slate':'slate','House / painted brick':'brick',
  'House / two-tone window reflections':'glass',
  'House / workshop concrete':'stone',skin:'skin',cloth:'cotton',knit:'cotton'
};
function typeOf(m,name){
  if(m.name==='Clear coat')return 'glaze';
  if(m.name==='Lamp cover')return 'glass';
  if(m.name==='Projector')return 'projector';
  if(m.name==='Signal')return 'signal';
  if(m.name==='Brushed maple bark')return 'timber';
  if(m.name==='Folded leaves'||m.name==='Painted foliage'||m.name==='Orchard colors')return 'leaf';
  if(name==='Right hand'||name==='Fingernails')return 'skin';
  if(name==='Rolled cuff')return 'cotton';
  if(painted[m.map?.name])return painted[m.map.name];
  if(m.isMeshPhysicalMaterial&&m.transparent)return 'glass';
  if(m.metalness>.34)return 'brushed';
  if(m.roughness>.77)return 'rubber';
  return 'enamel';
}

export function detailMaterial(m,kind){
  if(treated.has(m)||!m.isMeshStandardMaterial||m.isNodeMaterial||m.normalMap||m.roughnessMap)return m;
  const maps=surfaceMaps(kind);
  treated.add(m);
  m.bumpMap=null;
  m.normalMap=maps.normal;
  m.roughnessMap=maps.roughness;
  switch(kind){
    case 'projector':
      m.map=maps.color;m.roughness=.133;m.metalness=.691;break;
    case 'signal':
      m.map=maps.color;m.roughness=.267;m.metalness=.135;break;
    case 'glaze':
      m.roughness=.184;m.metalness=.34;m.clearcoat=1;m.clearcoatRoughness=.043;
      m.ior=1.51;m.specularIntensity=1;
      m.color.multiplyScalar(.777);
      break;
    case 'glass':
      if(m.name==='Lamp cover'){
        m.roughness=.072;m.metalness=.539;m.opacity=.181;
      }else if(m.transparent){
        m.roughness=.064;m.ior=1.71;m.specularIntensity=1;m.metalness=.14;
      }else{
        m.metalness=.39;m.roughness=.185;
        m.color.setRGB(.54,.67,.746);
      }
      break;
    case 'aggregate':
      m.color.multiply(new T.Color(.866,.932,.846));
      m.roughness=.894;
      break;
    case 'stone':m.roughness=.921;break;
    case 'timber':m.roughness=.98;carveGrain(m.map,maps);break;
    case 'leaf':m.roughness=.888;break;
    case 'brushed':m.roughness=Math.max(.168,m.roughness);break;
  }
  return m;
}

// Leaves and trunks had diffuse-only wind shaders. Preserve those same
// offsets and their shadow pass. The cut surface uses the stationary twin.
function plant(source,uv){
  const m=new T.MeshStandardMaterial({
    name:source.name,color:source.color,map:source.map,emissive:source.emissive,
    side:source.side,shadowSide:source.shadowSide,vertexColors:source.vertexColors,
    alphaTest:source.alphaTest,roughness:.94
  });
  m.userData={...source.userData};
  if(m.name==='Brushed maple bark')m.userData.trunk=true;
  if(uv)detailMaterial(m,typeOf(m));
  if(!source.isNodeMaterial)return m;
  const live=new T.MeshStandardNodeMaterial().copy(m);
  live.name=m.name;live.positionNode=source.positionNode;
  if(uv)live.userData.staticSkin=m;
  return live;
}
export function dressSurfaces(root){
  const plants=new WeakMap();
  root.traverse(o=>{
    const m=o.material;
    if(!o.isMesh||!m||m.filling||!m.colorWrite)return;
    const uv=!!o.geometry.attributes.uv;
    if(m.isMeshLambertMaterial){
      if(!plants.has(m))plants.set(m,plant(m,uv));
      o.material=plants.get(m);
    }else if(uv)detailMaterial(m,typeOf(m,o.name));
  });
}
