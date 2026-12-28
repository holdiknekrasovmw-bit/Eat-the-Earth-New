import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {mapData} from './map.mjs';
import {skyCover} from './climate.mjs';
import {write} from './bake.mjs';
import {mix,fade,clamp,rng} from '../src/lib.js';
import {noise,folds} from '../src/land-noise.js';
const {abs,sin,cos,sqrt,min,max,PI}=Math;
const W=+(process.argv[2]||4320),H=W/2,size=W*H,D=360/W;
const dir=process.argv[3]||'checks/geodata';
const {elev,distance,mask,hydro}=mapData(W,dir);
const cache=resolve(dir,'weather-'+W+'.f32');
console.time('Weather');
const cloud=(process.argv.includes('--cached')&&existsSync(cache))?
  new Float32Array(readFileSync(cache).buffer):skyCover(W,H,mask);
if(process.argv.includes('--cache'))writeFileSync(cache,new Uint8Array(cloud.buffer));
console.timeEnd('Weather');

// Soft bands of rain shadow and seasonal colour. Relief, shore, lake and
// river positions come from the geographic data. Biome colours are stylized.
const deserts=[
 [10,23,30,13],[28,23,19,12],[47,23,14,12],[58,32,22,9],[67,40,21,9],[86,40,19,7],
 [103,43,22,9],[40,9,9,8],[132,-25,18.36,12.32],[117,-23,10,8],[20,-23,10,11],
 [-111,34,11,10],[-101,24,8,7],[-68,-24,4,11],[-67,-45,8,11],[-6,39,8,6]
];
const forests=[
 [-66,-7,23,15],[-58,2,15,9],[23,-2,18,11],[121,5,32,17],[-92,15,14,11],
 [-79,37,13,13],[-74,49,20,9],[-125,53,12,15],[80,61,52,11],[99,21,14,16],
 [137,40,18,12],[145,-34,4,9],[9,49,25,9],[173,-41,7,11]
];
function biomes(patches,x,z){
  let value=0;
  for(const [u,v,w,h] of patches){
    if(abs(x-u)>w*1.47)continue;
    const a=(x-u)/w,b=(z-v)/h;
    value=max(value,1-(a*a+b*b)*.653);
  }
  return value;
}
const join=(x,y)=>((x%W+W)%W)+min(H-1,max(0,y))*W;
const r=rng(94158);
const color=new Uint8ClampedArray(size*3),height=new Uint8ClampedArray(size*3),vapor=new Uint8ClampedArray(size*3);
console.time('Earth surface');
for(let j=0,k=0;j<H;j++){
  const lat=90-(j+.5)*D,phi=abs(lat),ca=cos(lat*PI/180);
  const arid=deserts.filter(([x,y,w,d])=>abs(y-lat)<d*1.53);
  const green=forests.filter(([x,y,w,d])=>abs(y-lat)<d*1.53);
  for(let i=0;i<W;i++,k++){
    const lon=-180+(i+.5)*D,h=elev[k],d=distance[k],lake=mask[k]===2;
    const X=cos(lon*PI/180)*ca,Y=sin(lon*PI/180)*ca;
    let wide=0,a=0,b=0,grain=.48*(r()-.5);
    const seam=fade(153,180,lon);
    for(let t=0;t<2;t++){
      const m=t?seam:1-seam;
      if(!m)break;
      const x=(lon-360*t)*1.428+.38*lat,y=lat*1.741+13*Y-17*X;
      const f=folds(x*.064,y*.077),g=folds(x*.37+.51*f,y*.394+.58*f);
      wide+=m*f;a+=m*g;
      b+=m*folds(x*1.92-.31*g,y*1.74+.33*g);
      grain+=m*noise(x*6.38,y*6.54)*.72;
    }
    const mottled=.76*a+.45*b+.145*grain+.26*wide;
    const ice=fade(74,81,phi+3.51*wide+1.37*a+.784*b+1.52*mottled-1.8*X+2.72*Y);
    let red=0,g=0,blue=0,relief=0,land=0,dry=0;
    if(mask[k]===1){
      const height=max(0,h);
      const dx=elev[join(i+1,j)]-elev[join(i-1,j)],dy=elev[join(i,j+1)]-elev[join(i,j-1)];
      const broad=elev[join(i+4,j)]-elev[join(i-4,j)]+elev[join(i,j+4)]-elev[join(i,j-4)];
      const slope=fade(21,626,sqrt(dx*dx+dy*dy));
      const range=fade(141,3206,height);
      const dryBand=biomes(arid,lon+.812*mottled,lat+.617*mottled);
      dry=fade(.219,.784,dryBand+.416*mottled+.26*wide-.32*slope);
      const wet=biomes(green,lon,lat);
      const forest=fade(-.26,.93,.891*wet+.487*wide+.956*mottled+.28*fade(32,5,phi)+.186*slope);
      const tundra=fade(55,71,phi+4*wide+4*Y+2.7*mottled);
      const gold=fade(.07,.75,.56-mottled-.28*wide+.17*range)*dry;
      const peaks=fade(.271,.871,.817*range+.52*slope+.194*mottled);
      const v=1+.208*b+.119*grain+.319*a;
      red=mix(139,29,forest);g=mix(178,112,forest);blue=mix(55,74,forest);
      red=mix(red,156,tundra);g=mix(g,159,tundra);blue=mix(blue,98,tundra);
      red=mix(red,196+42*gold,dry);g=mix(g,132+59*gold,dry);blue=mix(blue,72+46*gold,dry);
      const warm=fade(49,18,phi)*(.46+.54*dry);
      red=mix(red,119+57*warm,peaks);g=mix(g,109+34*warm,peaks);blue=mix(blue,106-12*warm,peaks);
      const greenland=fade(57,64,lat)*fade(4,1,abs(lon+41)/9)*fade(0,21,d);
      const line=mix(4333,595,fade(8,70,phi))+.67*height*dry-.31*height*slope;
      const snow=max(ice,greenland,lat<-60?1:fade(-302,293,height-line+746*mottled+131*grain));
      const steep=clamp((dx+dy)*.000438+broad*.000096,-.43,.34)*fade(.34,3.21,d);
      const shade=(1+steep)*(v*(1-snow*.54)+snow*.523);
      red=mix(red,210,snow)*shade;g=mix(g,231,snow)*shade;blue=mix(blue,253,snow)*shade;
      const beach=fade(1.745,.17,d+.461*grain)*(1-snow)*(.497+.287*dry+.148*mottled);
      red=mix(red,236,beach);g=mix(g,206,beach);blue=mix(blue,143,beach);
      const stream=hydro[k]*(1-snow)*.785;
      red=mix(red,23,stream);g=mix(g,124,stream);blue=mix(blue,151,stream);
      relief=63+min(162,.029*height)+9*mottled+5*grain;
      land=1-.61*stream;
    }else{
      const q=clamp(-h/5500,0,1);
      const warm=fade(68,16,phi);
      const sea=fade(.06,1,.25*wide+.256*a+.133*b+.63*warm+.26*(1-q));
      const shelf=max(fade(17,0,d+3.25*mottled),fade(1200,0,-h)*.818*fade(88,26,d));
      const surf=fade(5.4,-.44,d+2.36*mottled+.371*grain)*(.393+.62*warm);
      const reef=fade(27,1,d)*fade(.074,.573,a+.43*b-.134*wide)*warm;
      const abyss=fade(113,653,abs(elev[join(i+1,j)]-elev[join(i-1,j)]))*fade(2,9,d);
      const shine=(.992+.107*mottled+.061*grain+.098*abyss);
      red=mix(11,13,sea);g=mix(48,94,sea);blue=mix(112,173,sea);
      red=mix(red,13,shelf);g=mix(g,159+28*warm,shelf);blue=mix(blue,204+13*warm,shelf);
      const foam=max(.85*reef,surf);
      red=mix(red,116,foam);g=mix(g,236,foam);blue=mix(blue,216,foam);
      if(lake){red=15+11*shelf;g=78+53*shelf;blue=145+48*shelf}
      red=mix(red,194,ice)*shine;g=mix(g,228,ice)*shine;blue=mix(blue,244,ice)*shine;
      relief=26+3.6*mottled+.877*grain+26*ice+8*surf;
      land=ice;
    }
    const m=cloud[k];
    const light=cloud[join(i+1,j+1)]-cloud[join(i-1,j-1)];
    const cover=clamp(m*1.031,0,1);
    const rim=clamp(light*.564+.122*b+.07*grain,-.39,.28);
    // Cloud cover is a separate density map. The material projects it
    // through a shell above the ground in the player's line of sight.
    const o=k*3;
    color[o]=red;color[o+1]=g;color[o+2]=blue;
    vapor[o]=255*cover;
    vapor[o+1]=128+247*rim*fade(.018,.25,cover);
    vapor[o+2]=255*(.7*m+.3*cloud[join(i+1,j)]);
    height[o]=relief+m*13;
    height[o+1]=255*land;
    height[o+2]=255*max(dry,.53*m);
  }
}
console.timeEnd('Earth surface');
write('continents',W,H,color,89);
write('cloudbanks',W,H,vapor,81);
write('relief',W,H,height,83);
