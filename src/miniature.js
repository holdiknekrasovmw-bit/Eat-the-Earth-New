// Surveying the real street keeps damaged roofs, excavations and missing
// objects in the same place when the player looks down from the valley.
import * as T from 'three/webgpu';
import streetColor from './postcards/town-color.webp';
import streetHeights from './postcards/town-heights.png';
import {clamp,fade,mix,mat,mesh,rng,Surface,TAU} from './lib.js';
import {parcels} from './plan.js';

const level=1.08,scale=15;
const cols=184,rows=276,stride=cols+1,step=120/cols;
const towerX=1.4,towerZ=-77.2;
const roof=1,tree=2,tank=3;
const siding=['#89bfe4','#ffd884','#a9cca5','#ffbd8a','#e6b0ac','#81c8c1','#eab28e','#b1b5d8'];
const panel=96,walls=panel*siding.length*2,towerBand=208,leafBand=368;

async function read(url){
  if(url instanceof ImageData)return url;
  const img=new Image();
  img.src=url;
  await img.decode();
  if(img.width<3||img.height<3)throw new Error('Incomplete street survey');
  const sheet=document.createElement('canvas');
  sheet.width=img.width;sheet.height=img.height;
  const g=sheet.getContext('2d',{willReadFrequently:true});
  g.drawImage(img,0,0);
  return g.getImageData(0,0,img.width,img.height);
}

// The survey contains roof paint, but no view of the vertical faces.
// Store a narrow row per original siding palette below the aerial photo.
// Steep edges can then use the side view instead of stretching the lawn.
function finishAtlas(photo){
  const {width:w,height:h}=photo;
  const page=document.createElement('canvas');
  page.width=w;page.height=h+walls+towerBand+leafBand;
  const g=page.getContext('2d');
  g.putImageData(photo,0,0);
  g.translate(0,h);
  for(const front of [false,true])for(const paint of siding){
    g.fillStyle=paint;g.fillRect(0,0,w,panel);
    g.fillStyle='#442f3b22';
    for(let i=3;i<panel;i+=4)g.fillRect(0,i,w,1);
    g.fillStyle='#837568';g.fillRect(0,85,w,11);
    g.fillStyle='#fff6df';g.fillRect(0,80,w,5);g.fillRect(0,6,w,5);
    const axis=x=>Math.round(w*(.5+x/27));
    const windows=front?[-5.77,-4.24,.186,1.797]:[-9,-6,-3,0,3,6,9];
    for(const offset of windows){
      const x=axis(offset);
      for(const y of [26,56]){
        g.fillStyle='#53383266';g.fillRect(x-22,y-1,46,22);
        g.fillStyle='#fff7dc';g.fillRect(x-23,y-2,45,22);
        g.fillStyle='#2d4960';g.fillRect(x-19,y,37,17);
        g.fillStyle='#568098';g.fillRect(x-19,y,37,7);
        g.fillStyle='#fff3dd';g.fillRect(x-2,y,3,17);
      }
    }
    if(front){
      const door=axis(-2.2),garage=axis(5.6);
      g.fillStyle='#fff6dc';
      g.fillRect(door-27,49,54,33);g.fillRect(garage-84,53,168,31);
      g.fillStyle='#24535a';
      g.fillRect(door-21,51,42,30);
      g.fillStyle='#6b929c';
      g.fillRect(door-14,54,28,9);
      g.fillStyle='#69544866';
      for(let i=59;i<84;i+=6)g.fillRect(garage-83,i,166,1);
      g.fillStyle='#39516a';
      for(let i=-3;i<=3;i++)g.fillRect(garage+i*23-9,56,18,4);
    }
    g.translate(0,panel);
  }
  g.fillStyle='#728270';g.fillRect(0,0,w,towerBand);
  for(let x=0;x<w;x+=w/8){
    g.strokeStyle='#bcbfaf';g.lineWidth=4;
    g.beginPath();g.moveTo(x,74);g.lineTo(x+w/8,203);
    g.moveTo(x+w/8,74);g.lineTo(x,203);g.stroke();
    g.fillStyle='#efe9d5';g.fillRect(x-5,76,10,132);
  }
  g.fillStyle='#fffce9';g.fillRect(0,0,w,81);
  g.fillStyle='#157e80';
  for(const y of [9,16,61,66])g.fillRect(0,y,w,y===66?8:3);
  g.fillStyle='#154e5d';g.font='bold 33px Arial';g.textAlign='center';
  for(const x of [w*.25,w*.75])g.fillText('SYCAMORE',x,51);
  g.translate(0,towerBand);
  const wash=g.createLinearGradient(0,0,0,leafBand);
  wash.addColorStop(0,'#89ac52');wash.addColorStop(.5,'#588a3b');wash.addColorStop(1,'#335b3b');
  g.fillStyle=wash;g.fillRect(0,0,w,leafBand);
  const random=rng(9488);
  for(let i=0;i<5700;i++){
    const x=w*random(),y=leafBand*random(),r=random.range(2,14);
    g.fillStyle=random.pick(['#86b85642','#669d4e59','#1a422942','#93ad4444','#324a1c44']);
    g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
  }
  const map=new T.CanvasTexture(page);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}

function fringe(x,z){
  // The cross streets continue outside the survey. Feather only the
  // exposed grass between the fields and the neighborhood.
  const margin=Math.min(60-Math.abs(x),90-Math.abs(z));
  const road=fade(5.89,6.73,Math.abs(Math.abs(z)-46.5));
  return fade(4.12,0,margin)*road;
}
function hillside(x,z,r,g,b){
  // Roof shingles are blue. The distant hills are distinctly blue-green.
  return Math.abs(z)>59&&(Math.abs(x)>10||Math.abs(z)>84)&&
    b>102&&b>g*.76&&g>b-4&&r<b+7&&g>r+9;
}
function cleanPhoto(photo){
  const {width,height,data}=photo;
  for(let j=0;j<height;j++){
    const z=(j+.5)*180/height-90;
    const d=Math.abs(Math.abs(z)-46.5);
    for(let i=0;i<width;i++){
      const x=(i+.5)*120/width-60,k=(j*width+i)*4;
      if(Math.abs(x)<54&&Math.abs(z)<59)continue;
      // The crossing continues onto a broader, lower-resolution road map.
      // Match the tint and widths at all four exits without erasing a cut.
      if(d<5.94&&Math.abs(x)>54&&data[k+2]>data[k]*.89){
        const f=fade(54.5,60,Math.abs(x))*.864;
        const edge=fade(3.42,4.81,d);
        const stripe=fade(.62,.03,d)*fade(56,60,Math.abs(x));
        data[k]=mix(data[k],102+92*edge+61*stripe,f);
        data[k+1]=mix(data[k+1],101+82*edge+57*stripe,f);
        data[k+2]=mix(data[k+2],117+34*edge+24*stripe,f);
      }
      // At the corners the overhead camera can see the distant blue
      // hillside through the last few trees. Continue the valley grass.
      const b=data[k+2],t=hillside(x,z,data[k],data[k+1],b)?1:fringe(x,z);
      if(!t)continue;
      data[k]=mix(data[k],130,t);data[k+1]=mix(data[k+1],169,t);
      data[k+2]=mix(b,77,t);data[k+3]=255;
    }
  }
}

function lot(x,z){
  const a=Math.abs(x),b=Math.abs(z);
  if(b>57&&b<74)return true;
  if(a>12.8&&a<27.52&&b<39)return true;
  if(x*z<-.01)return false;
  return a>33.65&&a<47.87&&b<10.63||a>48.14&&b>23.39&&b<37.11;
}

// A vertical extrusion makes tree crowns look like buildings. Measure
// distance to each crown's outside edge and round that skirt into the
// underlying terrain. No extra meshes or overlapping faces are needed.
function crowns(y,kind){
  const dist=new Float32Array(y.length),smooth=y.slice();
  for(let i=0;i<y.length;i++)if(kind[i]===tree)dist[i]=100;
  for(const dir of [1,-1]){
    const z=stride*dir;
    for(let i=dir>0?stride+1:y.length-stride-2;i>=stride+1&&i<y.length-stride-1;i+=dir){
      if(kind[i]!==tree)continue;
      dist[i]=Math.min(dist[i],dist[i-dir]+1,dist[i-z]+1,
        dist[i-z-dir]+1.414,dist[i-z+dir]+1.414);
    }
  }
  for(let j=1;j<rows;j++)for(let i=1;i<cols;i++){
    const k=i+j*stride;
    if(kind[k]!==tree)continue;
    let total=0,n=0,peak=y[k];
    for(let a=k-stride;a<=k+stride;a+=stride)for(let f=a-1;f<=a+1;f++){
      if(kind[f]!==tree)continue;
      n++;total+=y[f];peak=Math.max(peak,y[f]);
    }
    const h=mix(y[k],total/n,.58);
    const u=clamp((dist[k]-.38)*step/Math.max(1.05,peak*.255),0,1);
    smooth[k]=h*Math.pow(u*(2-u),.568);
  }
  return smooth;
}

// Coordinates below are metres in the street. Only the final positions
// are scaled. A nine-sample median rejects power lines and isolated tips,
// leaving steps down into the user's real bite marks intact.
function samples(photo,depth){
  const {width:w,height:h,data}=depth;
  const y=new Float32Array(stride*(rows+1)),kind=new Uint8Array(y.length);
  const heights=new Float32Array(9);
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const id=i+j*stride,x=i*step-60,z=j*step-90;
    const u=clamp(Math.floor(i*w/cols),1,w-2),v=clamp(Math.floor(j*h/rows),1,h-2);
    let k=0;
    for(let a=v-1;a<=v+1;a++)for(let b=u-1;b<=u+1;b++)
      heights[k++]=data[(a*w+b)*4]*.125-6;
    const raw=heights[4];
    heights.sort();
    const med=heights[4];
    let top=Math.abs(med-raw)<.97?mix(raw,med,.26):med;
    const px=Math.floor((u+.5)*photo.width/w),pz=Math.floor((v+.5)*photo.height/h);
    const q=(pz*photo.width+px)*4,c=photo.data;
    const onTower=(x-towerX)**2+(z-towerZ)**2<6.25**2&&top>13;
    if(!onTower&&(hillside(x,z,c[q],c[q+1],c[q+2])||top>16.2))top=.14;
    // Crop distant treetops that overhang the four road exits in
    // the aerial survey. Preserve the depth of real cuts in the road.
    if(Math.abs(x)>55.7&&Math.abs(Math.abs(z)-46.5)<4.96)top=Math.min(.12,top);
    const green=c[q+1]>c[q+2]*1.07&&c[q+1]>c[q]*1.047;
    if(onTower)kind[id]=tank;
    else if(top>1.16&&(green||top>9.85||top>2.15&&!lot(x,z)))kind[id]=tree;
    else if(top>2.13)kind[id]=roof;
    const margin=Math.min(60-Math.abs(x),90-Math.abs(z));
    y[id]=top*fade(0,2.77,margin);
  }
  return {y:crowns(y,kind),kind};
}

function facade(x,z){
  const a=Math.abs(x);
  if(Math.abs(z)>53){
    const north=z<0,start=north?-40:-30;
    const i=clamp(Math.round((x-start)/20),0,3);
    return {color:(north?[6,3,2,5]:[1,4,6,0])[i],center:start+i*20,
      normal:north?1:-1,at:62.4-Math.abs(z),axis:'x',units:1};
  }
  if(a>31){
    const normal=x>0?1:-1;
    if(Math.abs(z)<17)return {center:41*normal,normal,at:Math.abs(z)-7.39,
      axis:'x',units:.74,color:x>0?1:0};
    return {center:30.27*normal,normal:-normal,at:51.17-a,axis:'z',units:.74,color:x>0?5:3};
  }
  const lot=parcels[(x>0?0:4)+clamp(Math.floor((40-z)/20),0,3)];
  return {center:lot.center,normal:-lot.side,axis:'z',at:16.2-a,units:1,color:lot.style};
}

const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
async function relief(photo,depth,background){
  // The player can still be walking across the street as its miniature
  // is made. Leave frames for the live view between the heavier steps.
  const {y,kind}=samples(photo,depth);
  if(background)await nextFrame();
  cleanPhoto(photo);
  if(background)await nextFrame();
  const map=finishAtlas(photo),height=map.image.height,top=photo.height;
  if(background)await nextFrame();
  const s=new Surface(),count=y.length,x=new Float32Array(count),z=new Float32Array(count);
  // Move opposite sides of a discontinuity closer together. Roof ridges
  // keep their measured slopes and the entire boundary stays at grade.
  function shift(k,a,b){
    if(kind[k]===tree||kind[a]===tree||kind[b]===tree)return 0;
    const f=Math.abs(y[k]-y[a])>1.84,g=Math.abs(y[k]-y[b])>1.84;
    return (g-f)*.232*step;
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const k=j*stride+i,inside=i&&i<cols&&j&&j<rows;
    x[k]=i*step-60+(inside?shift(k,k-1,k+1):0);
    z[k]=j*step-90+(inside?shift(k,k-stride,k+stride):0);
    if(kind[k]===tank){
      const dx=i*step-60-towerX,dz=j*step-90-towerZ,r=Math.hypot(dx,dz);
      if(r>4.61){
        x[k]=towerX+dx+clamp(dx*(5.17/r-1),-.233*step,.233*step);
        z[k]=towerZ+dz+clamp(dz*(5.17/r-1),-.233*step,.233*step);
      }
    }
    const tone=kind[k]===roof?1.02:kind[k]===tree?.945:.881;
    s.vert(x[k]/scale,level+y[k]/scale,z[k]/scale,
      .5+x[k]/120,1-clamp(.5+z[k]/180,.004,.996)*top/height,tone);
  }
  if(background)await nextFrame();
  const sides=new Map();
  function face(a,b,c){
    let hi=y[a]>y[b]?a:b;
    if(y[c]>y[hi])hi=c;
    const lo=Math.min(y[a],y[b],y[c]),type=kind[hi];
    if(!type||y[hi]-lo<1.54||lo>2.41&&type===roof){s.tri(a,b,c);return}
    const dx=(y[b]-y[a])*(z[c]-z[a])-(z[b]-z[a])*(y[c]-y[a]);
    const dz=(x[b]-x[a])*(y[c]-y[a])-(y[b]-y[a])*(x[c]-x[a]);
    const along=Math.abs(dx)>Math.abs(dz)?z:x;
    const section=Math.floor((along[hi]+12)/24);
    const house=type===roof?facade(x[hi],z[hi]):null;
    const entry=house&&house.at>-.82&&house.at<3.3&&(along===z)===(house.axis==='z');
    const panelID=house?house.color+(entry?8:0):type+15;
    const front=z[hi]>=towerZ?1:-1;
    // Only an atlas seam needs its own normal and UV. Coordinates on
    // either side come from the same grid point, including at the eaves.
    const sheet=type===tank?930+front:panelID*48+(along===z?20:0)+section+9;
    function edge(k){
      const id=k+sheet*count;
      if(sides.has(id))return sides.get(id);
      let u=.5+(along[k]-section*24)/27,v,tone;
      if(type===tank){
        u=clamp(.5-.25*front+Math.atan2(front*(x[k]-towerX),front*(z[k]-towerZ))/TAU,.001,.999);
        v=top+walls+6+clamp(1-y[k]/22.7,0,1)*(towerBand-12);
        tone=.982;
      }else if(type===tree){
        v=top+walls+towerBand+6+clamp(1-y[k]/13,0,1)*(leafBand-12);
        tone=mix(.67,1.03,fade(.5,9,y[k]));
      }else{
        if(entry)u=.5+(along[k]-house.center)*house.normal*(along===z?-1:1)/(27*house.units);
        v=top+panel*panelID+86-clamp(y[k]/house.units,0,7)*11;
        tone=mix(.791,1.04,fade(0,1.61,y[k]));
      }
      const n=s.vert(x[k]/scale,level+y[k]/scale,z[k]/scale,u,1-v/height,tone);
      sides.set(id,n);
      return n;
    }
    s.tri(edge(a),edge(b),edge(c));
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=j*stride+i,b=a+stride,c=a+1,d=b+1;
    if(Math.abs(y[a]-y[d])<Math.abs(y[b]-y[c])){
      face(a,b,d);face(a,d,c);
    }else{
      face(a,b,c);face(c,b,d);
    }
  }
  if(background)await nextFrame();
  const geometry=s.geometry(),normal=geometry.attributes.normal;
  // Match the horizontal rim of the valley mesh. A nearby crown must
  // not tilt the lighting across the last row of lawn vertices.
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    if(i&&i<cols&&j&&j<rows)continue;
    const k=j*stride+i;
    normal.setXYZ(k,0,1,0);geometry.attributes.color.setXYZ(k,.881,.881,.881);
  }
  return {geometry,map};
}

// Query the same two triangles as the render and carving passes. The
// shifted vertices never leave the ring of cells next to this point.
function sampler(geometry){
  const p=geometry.attributes.position.array,ix=geometry.index.array;
  function cell(i,j,x,z){
    if(i<0||i>=cols||j<0||j>=rows)return;
    const start=(i+cols*j)*6;
    for(let n=start;n<start+6;n+=3){
      const a=3*ix[n],b=3*ix[n+1],c=3*ix[n+2];
      const ax=p[a],az=p[a+2],bx=p[b]-ax,bz=p[b+2]-az,cx=p[c]-ax,cz=p[c+2]-az;
      const den=bx*cz-bz*cx;
      const u=((x-ax)*cz-(z-az)*cx)/den,v=((z-az)*bx-(x-ax)*bz)/den;
      if(u>=-.00001&&v>=-.00001&&u+v<=1.00001)return p[a+1]+(p[b+1]-p[a+1])*u+(p[c+1]-p[a+1])*v;
    }
  }
  return (x,z)=>{
    if(Math.abs(x)>=4||Math.abs(z)>=6)return level;
    const i=Math.floor((x+4)*cols/8),j=Math.floor((z+6)*rows/12);
    const value=cell(i,j,x,z);
    if(value!==undefined)return value;
    for(let y=j-1;y<=j+1;y++)for(let k=i-1;k<=i+1;k++){
      const a=cell(k,y,x,z);
      if(a!==undefined)return a;
    }
    return level;
  };
}

export async function miniature(scene,data,background=false){
  // Treat the two passes as a pair. A partially written save should load
  // a matching original survey rather than project damage on intact roofs.
  const original=()=>Promise.all([read(streetColor),read(streetHeights)]);
  const [photo,depth]=await (data?.color&&data?.heights?
    Promise.all([read(data.color),read(data.heights)]).catch(original):original());
  const {geometry,map}=await relief(photo,depth,background);
  const m=mat(0xffffff,1,0,{map,vertexColors:true,emissiveMap:map,emissive:0x4e5361});
  const town=mesh(scene,geometry,m);
  town.name='Matcha turf';
  // The untouched valley can be made ready while the street is still
  // playable. Replace just this mesh with the final survey at the seam.
  let height=sampler(geometry);
  async function survey(data,ground,valid=()=>true){
    const [a,b]=await Promise.all([read(data.color),read(data.heights)]);
    if(!valid())return;
    const fresh=await relief(a,b,true),layer=ground.layers.find(f=>f.o===town);
    if(!valid()||!layer||ground.cells.size){fresh.geometry.dispose();return}
    town.geometry.dispose();
    town.geometry=layer.original=fresh.geometry;
    town.geometry.computeBoundingBox();
    layer.box.copy(town.geometry.boundingBox);
    layer.world=layer.chunks=null;
    map.image=fresh.map.image;map.needsUpdate=true;
    height=sampler(town.geometry);
  }
  return {height:(x,z)=>height(x,z),survey,town};
}
