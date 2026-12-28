// Paintable, tileable swatches shared across the block. The facade colors live on the house,
// not in these bitmap sources. Roof and brick sizes are defined in meters in homes.js.
import * as THREE from 'three/webgpu';
import {surfaceMaps} from './surfaces.js';

const textures = new Map(), materials = new Map();
export function randFrom(s) {
  let n = s >>> 0;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

function swatch(name, w, h, draw) {
  if (textures.has(name)) return textures.get(name);
  const c = document.createElement('canvas'); c.width=w; c.height=h;
  const ctx = c.getContext('2d', {alpha:false, willReadFrequently:true});
  draw(ctx, w, h, randFrom(82619));
  const t = new THREE.CanvasTexture(c);
  t.name = 'House / '+name;
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=4;
  t.colorSpace=THREE.SRGBColorSpace;
  textures.set(name,t);
  return t;
}
function grit(g,w,h,r,amp) {
  const im=g.getImageData(0,0,w,h), d=im.data;
  for(let i=0; i<d.length; i+=4) {
    const v=(r()-.5)*amp; d[i]+=v;d[i+1]+=v;d[i+2]+=v;
  }
  g.putImageData(im,0,0);
}
function rect(g,x,y,w,h,color) {
  g.fillStyle=color;g.fillRect(x,y,w,h);
}
// Keep the stagger and course count aligned with the slate relief. Each
// shingle has a shadow under the course above it and a sunlit lower lip.
function shingles(){
  return swatch('slate',512,512,(g,w,h,r)=>{
    rect(g,0,0,w,h,'#9899ac');
    for(let j=0;j<7;j++){
      const y=j*h/7,bh=h/7,step=w/5,tones=Array.from({length:5},()=>230+Math.round(r()*23));
      for(let i=-1;i<5;i++){
        const x=(i+(j%2)*.5)*step,tone=tones[(i+5)%5];
        const f=g.createLinearGradient(0,y,0,y+bh);
        f.addColorStop(0,'#a6a9ba');
        f.addColorStop(.085,`rgb(${tone-14},${tone-13},${tone-6})`);
        f.addColorStop(.62,`rgb(${tone},${tone},${tone+2})`);
        f.addColorStop(.966,`rgb(${tone-3},${tone-4},${tone})`);
        f.addColorStop(1,'#fffffd');
        rect(g,x+1,y+1,step-1.6,bh-1,f);
      }
    }
    grit(g,w,h,r,17);
  });
}
function brick(){
  return swatch('painted brick',512,512,(g,w,h,r)=>{
    rect(g,0,0,w,h,'#decfc6');
    const bw=w/5,bh=h/12;
    for(let j=0;j<12;j++)for(let i=-1;i<5;i++){
      const t=239+Math.round(r()*13);
      const x=bw*(i+(j%2)*.5),y=bh*j;
      rect(g,x+1,y+1,bw-2,bh-2,'rgb('+t+','+(t-2)+','+(t-3)+')');
    }
  });
}
export function slab(){
  const map=swatch('workshop concrete',512,512,(g,w,h,r)=>{
    rect(g,0,0,w,h,'#e5e4df');
    for(let j=0;j<1157;j++){
      const x=r()*w,y=r()*h;
      const s=1+r()**3*69;
      const m=g.createRadialGradient(x,y,0,x,y,s);
      m.addColorStop(0,j%2?'#a293822b':'#f9f9fd59');m.addColorStop(1,'#d0cbbe00');
      rect(g,x-s,y-s,s*2,s*2,m);
    }
    for(let j=0;j<68;j++){
      const x=211+61*Math.sin(j*6.415),y=193+42*Math.cos(j*.665);
      g.beginPath();g.ellipse(x+r()*84,y+r()*79,1+r()*4,.5+r()*3,r()*4,0,2*Math.PI);
      g.fillStyle='#5745322a';g.fill();
    }
    grit(g,w,h,r,49);
  });
  return mat('garage slab',0xb9b2a2,{map,vertexColors:true});
}
function reflectedSky(){
  return swatch('two-tone window reflections',384,384,(g,w,h,r)=>{
    const s=w/3;
    for(let k=0;k<9;k++){
      const x=k%3*s,y=Math.floor(k/3)*s;
      const f=g.createLinearGradient(0,y,0,y+s);
      const tops=['#7cafd0','#8fbcd7','#85b5d4'];
      f.addColorStop(0,'#6590b1');
      f.addColorStop(.12,tops[k%3]);
      f.addColorStop(.475,'#97c7e3');
      f.addColorStop(.496,'#4c6783');
      f.addColorStop(.511,'#405e7c');
      f.addColorStop(1,k%2===0?'#304664':'#344e6f');
      rect(g,x,y,s,s,f);
      if(k===6||k===1){
        g.fillStyle='#c4dff033';g.beginPath();g.moveTo(x,y);g.lineTo(x+s*.173,y);
        g.quadraticCurveTo(x+s*.073,y+s*.54,x+s*.116,y+s);
        g.lineTo(x,y+s);g.fill();
      }
    }
  });
}
function digits() {
  return swatch('house numbers',1024,136,(g,w,h)=>{
    rect(g,0,0,w,h,'#23353b');
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffe6ac';
    g.font='bold 110px Georgia, serif';
    for(let i=0;i<10;i++)g.fillText(String(i),w*(i+.5)/10,69);
  });
}
function mat(name,c,extra) {
  const id=name+String(c);if(materials.has(id))return materials.get(id);
  const m=new THREE.MeshStandardMaterial({color:c,roughness:.85,...extra});
  m.name='House / '+name;
  materials.set(id,m);return m;
}
export function plain(c) {return typeof c==='object'?c:mat('paint',c)}
export function metal(c) {return mat('metal',c,{metalness:.42,roughness:.37})}
export function paint(c) {return mat('ceramic',c,{roughness:.43})}
// The 11 mm lower lip of each clapboard becomes narrower than a pixel
// across the street. Keep the real edge for shadows, silhouettes and cuts,
// but filter its lighting over the pixel footprint just like roof tiles.
// The two joins are on texel boundaries. V wraps once per complete board.
export const lapProfile=[0,6/128,114/128,1];
let siding;
function sidingMaps(){
  const grain=surfaceMaps('rubber'),{data:detail,width:n}=grain.normal.image;
  const paint=new Uint8ClampedArray(n*n*4),relief=new Uint8ClampedArray(paint.length);
  const tones=[[.81,.83,.92],[1.043,1.028,1.017],[.986,.98,1.015],[.81,.83,.92]];
  // -dz/dy of the lip, broad face and tapered upper edge.
  const slopes=[-.018/.011,.014/.212,.004/.027];
  for(let y=0;y<n;y++){
    const v=(y+.5)/n,i=v<lapProfile[1]?0:v<lapProfile[2]?1:2;
    const f=(v-lapProfile[i])/(lapProfile[i+1]-lapProfile[i]);
    for(let x=0;x<n;x++){
      const j=4*(y*n+x);
      for(let c=0;c<3;c++)paint[j+c]=(tones[i][c]*(1-f)+tones[i+1][c]*f)*255/1.05;
      const a=detail[j]/127.5-1,b=slopes[i]+detail[j+1]/127.5-1;
      const s=127.5/Math.sqrt(1+a*a+b*b);
      relief[j]=127.5+a*s;relief[j+1]=127.5+b*s;relief[j+2]=127.5+s;
      relief[j+3]=paint[j+3]=255;
    }
  }
  function tile(data,name){
    const t=new THREE.DataTexture(new Uint8Array(data.buffer),n,n);
    t.name='House / clapboard '+name;t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
    t.anisotropy=4;t.generateMipmaps=true;t.needsUpdate=true;
    return t;
  }
  return {map:tile(paint,'paint'),normalMap:tile(relief,'relief'),roughnessMap:grain.roughness,vertexColors:true};
}
export function wallSurface(c) {return mat('clapboard',c,siding??=sidingMaps())}
export function roofSurface(c) {return mat('roof',c,{map:shingles(),roughness:.94,vertexColors:true})}
export function brickSurface(c) {return mat('brick',c,{map:brick(),roughness:.92})}
export function glass(){
  return mat('summer sky',0xf2faff,{map:reflectedSky(),roughness:.25,metalness:.032,envMapIntensity:.735});
}
export function enamel() {return mat('number',0xffffff,{map:digits(),roughness:.5})}
