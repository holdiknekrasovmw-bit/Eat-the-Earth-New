// Rasterize the Natural Earth geometry and sample NOAA's signed, big-endian
// 5-minute grid in meters. Raw input files are optional for the game build.
// See README for source links and directions to regenerate the artwork.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {clamp,mix,fade} from '../src/lib.js';
const {floor,ceil,min,max,hypot}=Math;
export function mapData(W,dir){
  const H=W>>1,size=W*H,s=W/360;
  const features=name=>JSON.parse(readFileSync(resolve(dir,'ne_50m_'+name+'.geojson'))).features;
  const mask=new Uint8Array(size),hydro=new Float32Array(size);
  const shores=features('land'),lakes=features('lakes');
  function region(poly,code){
    const cols=new Map();
    for(const ring of poly){
      let x=(180+ring[0][0])*s,y=(90-ring[0][1])*s;
      for(let i=1;i<ring.length;i++){
        const p=ring[i],u=(180+p[0])*s,v=(90-p[1])*s;
        const start=max(0,ceil(min(y,v)-.5)),end=min(H,ceil(max(y,v)-.5));
        for(let j=start;j<end;j++){
          if(!cols.has(j))cols.set(j,[]);
          cols.get(j).push(clamp(ceil(x+(u-x)*(j+.5-y)/(v-y)-.5),0,W));
        }
        x=u;y=v;
      }
    }
    for(const [j,row] of cols){
      row.sort((a,b)=>a-b);
      for(let i=1;i<row.length;i+=2)mask.fill(code,j*W+row[i-1],j*W+row[i]);
    }
  }
  function polygons(features,c){
    for(const f of features){
      const {type,coordinates}=f.geometry;
      if(type==='MultiPolygon')for(const ring of coordinates)region(ring,c);
      else region(coordinates,c);
    }
  }
  polygons(shores,1);polygons(lakes,2);
  for(const f of features('rivers_lake_centerlines')){
    const {type,coordinates}=f.geometry;
    const rank=f.properties.scalerank||1;
    const strength=fade(7.4,1,rank);
    for(const path of type==='LineString'?[coordinates]:coordinates){
      let x=(path[0][0]+180)*s-.5,y=(90-path[0][1])*s-.5;
      for(let k=1;k<path.length;k++){
        const u=(path[k][0]+180)*s-.5,v=(90-path[k][1])*s-.5;
        const n=ceil(hypot(u-x,v-y)*1.75);
        if(n>W*.5){x=u;y=v;continue}
        for(let q=0;q<=n;q++){
          const a=mix(x,u,q/(n||1)),b=mix(y,v,q/(n||1));
          for(let j=floor(b);j<=ceil(b);j++)for(let i=floor(a);i<=ceil(a);i++){
            const d=hypot(i-a,j-b),m=fade(.87+strength*.624,.025,d);
            const l=j*W+i;
            if(mask[l]===1)hydro[l]=max(hydro[l],m*(.22+strength*.656));
          }
        }
        x=u;y=v;
      }
    }
  }
  const distance=new Float32Array(size).fill(300);
  for(let j=0,k=0;j<H;j++)for(let i=0;i<W;i++,k++){
    const land=mask[k]===1;
    if(i&&land!==(mask[k-1]===1))distance[k]=distance[k-1]=.5;
    if(j&&land!==(mask[k-W]===1))distance[k]=distance[k-W]=.5;
  }
  for(let pass=0;pass<2;pass++){
    const d=pass?-1:1;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=pass?W-1-x:x,j=pass?H-1-y:y,k=j*W+i;
      let a=distance[k];
      if(y)a=min(a,distance[k-W*d]+1,distance[k-W*d+(i===0?W-1:-1)]+1.414,distance[k-W*d+(i===W-1?1-W:1)]+1.414);
      if(x)a=min(a,distance[k-d]+1);
      distance[k]=a;
    }
  }
  const h=readFileSync(resolve(dir,'ETOPO5.DAT'));
  if(h.length!==18662400||h.readInt16BE(0)!==-4290)throw Error('Expected ETOPO5.DAT, big endian');
  const grid=new Int16Array(4320*2160);
  for(let k=0;k<grid.length;k++)grid[k]=h.readInt16BE(k*2);
  const elev=new Float32Array(size);
  for(let j=0,k=0;j<H;j++)for(let i=0;i<W;i++,k++){
    const u=((i+.5)*4320/W+2160)%4320,v=(j+.5)*2160/H;
    const x=floor(u),y=floor(v),X=x===4319?0:x+1,Y=min(y+1,2159),f=u-x;
    elev[k]=mix(mix(grid[y*4320+x],grid[y*4320+X],f),mix(grid[Y*4320+x],grid[Y*4320+X],f),v-y);
  }
  return {mask,distance,elev,hydro};
}
