// Project the same NOAA and Natural Earth data as the world artwork.
// Preserve the real headlands, valley floors and coast far beyond the
// detailed scene. All calculations here take place in metres.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {Vector3,Matrix4} from 'three';
import {geographic,B} from '../src/earth-space.js';
import {fade,mix,clamp} from '../src/scalar.js';
const {PI,min,max,floor,hypot,abs,ceil}=Math;
export function regionData(dir){
  const bytes=readFileSync(resolve(dir,'ETOPO5.DAT'));
  if(bytes.length!==18662400||bytes.readInt16BE(0)!==-4290)throw Error('Expected NOAA ETOPO5 grid');
  const grid=new Int16Array(4320*2160);
  for(let k=0;k<grid.length;k++)grid[k]=bytes.readInt16BE(k*2);
  function elevation(lon,lat){
    const u=((lon+360)*12)%4320,v=clamp((90-lat)*12,0,2158.99999);
    const a=floor(u),b=floor(v),p=a+b*4320,q=((a+1)%4320)+b*4320;
    return mix(mix(grid[p],grid[q],u-a),mix(grid[p+4320],grid[q+4320],u-a),v-b);
  }
  const D=PI/180;
  const W=2816,H=2560;
  const step=1/128,west=-133,north=46;
  const x=lon=>(lon-west)/step,y=lat=>(north-lat)/step;
  const mask=new Uint8Array(W*H);
  const stream=new Float32Array(W*H);
  function features(name){
    return JSON.parse(readFileSync(resolve(dir,'ne_50m_'+name+'.geojson'),'utf8')).features;
  }
  function region(rings,kind){
    const rows=new Map();
    for(const ring of rings){
      let a=x(ring[0][0]),b=y(ring[0][1]);
      for(let k=1;k<ring.length;k++){
        const c=x(ring[k][0]),d=y(ring[k][1]);
        for(let j=max(0,ceil(min(b,d)-.5));j<min(H,ceil(max(b,d)-.5));j++){
          if(!rows.has(j))rows.set(j,[]);
          rows.get(j).push(clamp(ceil(a+(c-a)*(j+.5-b)/(d-b)-.5),0,W));
        }
        a=c;b=d;
      }
    }
    for(const [j,row] of rows){
      row.sort((a,b)=>a-b);
      for(let k=1;k<row.length;k+=2)mask.fill(kind,j*W+row[k-1],j*W+row[k]);
    }
  }
  for(const name of ['land','lakes']){
    for(const f of features(name)){
      const {type,coordinates}=f.geometry;
      for(const poly of type==='Polygon'?[coordinates]:coordinates)region(poly,+(name==='land'));
    }
  }
  for(const f of features('rivers_lake_centerlines')){
    const {type,coordinates}=f.geometry;
    for(const points of type==='LineString'?[coordinates]:coordinates){
      let a=x(points[0][0])-.5,b=y(points[0][1])-.5;
      for(let k=1;k<points.length;k++){
        const c=x(points[k][0])-.5,d=y(points[k][1])-.5;
        const n=ceil(hypot(c-a,d-b)*2);
        if(min(a,c)<W&&min(b,d)<H&&max(a,c)>=0&&max(b,d)>=0&&n<3000)for(let q=0;q<=n;q++){
          const u=mix(a,c,q/(n||1)),v=mix(b,d,q/(n||1));
          for(let j=max(0,floor(v));j<=min(H-1,ceil(v));j++)
            for(let i=max(0,floor(u));i<=min(W-1,ceil(u));i++){
              const t=j*W+i;
              stream[t]=max(stream[t],fade(1.04,.03,hypot(i-u,j-v)));
            }
        }
        a=c;b=d;
      }
    }
  }
  const dist=new Float32Array(W*H).fill(2e6);
  for(let j=0,k=0;j<H;j++)for(let i=0;i<W;i++,k++){
    if(i&&mask[k]!==mask[k-1])dist[k]=dist[k-1]=351;
    if(j&&mask[k]!==mask[k-W])dist[k]=dist[k-W]=433;
  }
  for(const sign of [1,-1]){
    for(let j=0;j<H;j++){
      const row=sign>0?j:H-1-j;
      const w=868*Math.cos((north-row*step)*D);
      const diag=hypot(w,868);
      for(let i=0;i<W;i++){
        const col=sign>0?i:W-1-i,k=row*W+col;let d=dist[k];
        if(i)d=min(d,dist[k-sign]+w);
        if(j){
          const above=k-W*sign;d=min(d,dist[above]+868);
          if(col>0)d=min(d,dist[above-1]+diag);
          if(col<W-1)d=min(d,dist[above+1]+diag);
        }
        dist[k]=d;
      }
    }
  }
  for(let k=0;k<mask.length;k++)if(!mask[k])dist[k]=-dist[k];
  const point=new Vector3(),m=new Matrix4().makeRotationFromQuaternion(geographic);
  const land={};
  function lookup(a,b){
    point.set(a,B,b).applyMatrix4(m);
    const lon=Math.atan2(-point.z,point.x)/D,lat=Math.asin(point.y/point.length())/D;
    const u=clamp(x(lon)-.5,0,W-1.0001),v=clamp(y(lat)-.5,0,H-1.0001);
    const i=u|0,j=v|0,k=j*W+i;
    const sample=g=>mix(mix(g[k],g[k+1],u-i),mix(g[k+W],g[k+W+1],u-i),v-j);
    land.m=elevation(lon,lat);land.shore=sample(dist);land.stream=sample(stream);
    return land;
  }
  return {elevation,lookup};
}
