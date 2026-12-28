// Only the wind-animated instanced grass needs a shader mask. Tiles share
// a sampling grid so a cut across two lots agrees on both sides.
import * as T from 'three/webgpu';
import {attribute,cameraProjectionMatrix,instanceIndex,materialColor,mix,positionLocal,positionView,
  positionWorld,screenSize,texture,uint,uniform,vec3,vertexIndex} from 'three/tsl';
import {clamp,fade} from './lib.js';

const noop=()=>{};

// A tuft has four triangles with independent vertices. Soften the last
// four tufts over the boundary instead of switching a complete tuft in
// every instance at once. At full density all tips keep their full height.
export function lawnDetail(g,fraction){
  const n=g.index.count/12;
  const limit=n*fraction+1.5*(fade(0,.1,fraction)+fade(.9,1,fraction));
  g.userData.tuftLimit=limit;
  g.setDrawRange(0,12*Math.min(n,Math.ceil(limit)));
}

// Preserve individual highlights when a 3 cm blade is resolved. Below a
// pixel, filter the bright tips and dark roots toward the mean turf colour.
// This replaces the ordinary vertex colour varying without a texture tap.
export function grassColor(m){
  const pixels=screenSize.y.mul(cameraProjectionMatrix[1].y).mul(.015).div(positionView.z.negate().max(.001));
  const blend=pixels.smoothstep(.22,1.26).oneMinus().mul(.74);
  const color=mix(attribute('color','vec3'),vec3(.176,.337,.067),blend).toVarying();
  m.vertexColors=false;
  m.colorNode=materialColor.rgb.mul(color);
  return m;
}

function softenBlades(m){
  const limit=uniform(0).onObjectUpdate(({object})=>object.geometry.userData.tuftLimit??1e6);
  const tuft=vertexIndex.div(uint(12)).toFloat();
  // Stagger adjacent patches inside the same four-tuft transition.
  const phase=instanceIndex.toFloat().mul(.618034).fract();
  const amount=limit.sub(tuft).sub(phase).mul(1/3).saturate();
  const tip=m.positionNode||positionLocal;
  m.positionNode=vec3(tip.x,mix(-.016,tip.y,amount),tip.z);
  grassColor(m);
}

// Keep independent masks and brush history for each tile. Shader nodes
// depend only on the source material (including its wind expression) and
// whether this geometry has blade colors. Bind each tile at draw time.
const grasses=new WeakMap(),tiles=new WeakMap();
function grassMaterial(source,colored,tile){
  const dst=source.isNodeMaterial?source.clone():new T.MeshLambertNodeMaterial().copy(source);
  let types=grasses.get(source);
  if(!types)grasses.set(source,types={});
  let graph=types[colored];
  if(!graph){
    const origin=uniform(tile.origin).onObjectUpdate(({material})=>tiles.get(material).origin);
    const extent=uniform(tile.extent).onObjectUpdate(({material})=>tiles.get(material).extent);
    const uv=positionWorld.xz.sub(origin).div(extent);
    const sample=texture(tile.tex,uv).level(0).onObjectUpdate(({material})=>tiles.get(material).tex);
    sample.mergeable=false;
    graph=types[colored]={maskNode:sample.r.lessThan(.5)};
    if(colored){
      const blades={positionNode:dst.positionNode};
      softenBlades(blades);
      Object.assign(graph,blades);
    }
  }
  tiles.set(dst,tile);
  return Object.assign(dst,graph);
}

export function grassCover(objects,heightAt,grid){
  if(!objects.length)return {cut:()=>noop,reset:noop};
  const area=new T.Box3();
  for(const o of objects)area.expandByObject(o);
  const x0=Math.floor(area.min.x)-1,z0=Math.floor(area.min.z)-1;
  const dx=Math.ceil(area.max.x)+1-x0,dz=Math.ceil(area.max.z)+1-z0;
  grid??=area;
  const gx=Math.floor(grid.min.x)-1,gz=Math.floor(grid.min.z)-1;
  const gw=Math.ceil(grid.max.x)+1-gx,gh=Math.ceil(grid.max.z)+1-gz;
  const rate=Math.min(48,Math.floor(4096/Math.max(gw,gh)));
  const ox=(x0-gx)*rate,oz=(z0-gz)*rate;
  const width=rate*dx,height=rate*dz,bits=new Uint8Array(width*height);
  const tex=new T.DataTexture(bits,width,height,T.RedFormat);
  tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  const tile={tex,origin:new T.Vector2(x0,z0),extent:new T.Vector2(dx,dz)};
  const mid=grid.getCenter(new T.Vector3());
  const moving=area.clone().expandByScalar(.04);
  const plain=new Map(),blades=new Map();
  let gone=false;
  for(const o of objects){
    const m=o.material,colored=o.geometry.hasAttribute('color');
    const byMaterial=colored?blades:plain;
    if(!byMaterial.has(m))byMaterial.set(m,grassMaterial(m,colored,tile));
    o.material=byMaterial.get(m);
  }
  function cut(tool){
    if(gone||!tool.box.intersectsBox(moving))return noop;
    if(tool.r>Math.max(gw,gh)&&tool.distance(mid.x,mid.y,mid.z)<-1.06*Math.hypot(gw,gh)-tool.r*.12){
      gone=true;
      for(const o of objects)o.visible=false;
      return ()=>{gone=false;for(const o of objects)o.visible=true};
    }
    const {min,max}=tool.box;
    const x1=clamp(Math.floor((min.x-gx)*rate),0,gw*rate)-ox;
    const x2=clamp(Math.ceil((max.x-gx)*rate),0,gw*rate)-ox;
    const z1=clamp(Math.floor((min.z-gz)*rate),0,gh*rate)-oz;
    const z2=clamp(Math.ceil((max.z-gz)*rate),0,gh*rate)-oz;
    const left=Math.max(x1,0),right=Math.min(x2,width);
    const top=Math.max(z1,0),bottom=Math.min(z2,height);
    const spans=[];
    // The apron of a large cut only needs a precise test near its rim.
    // Work at a scale finer than a pixel for a giant player. The
    // previous full texture scan reevaluated the same brush up to a
    // million times when a bite crossed a line of back yards.
    const cell=Math.max(1,Math.floor(tool.r*rate/115));
    const step=Math.max(1,Math.floor(tool.r*rate/26));
    const stride=Math.ceil((right-left)/step)+2;
    const margin=2.1*step/rate+.014;
    const probe=(i,j)=>{
      const x=gx+(ox+i+.5)/rate,z=gz+(oz+j+.5)/rate;
      return tool.distance(x,heightAt(x,z),z);
    };
    let coarse;
    if(cell>1){
      // Keep the original centres even for a coarse sample spanning a
      // tile boundary. Clip only the writes to this tile's storage.
      const firstX=x1<0?x1%cell:x1,firstZ=z1<0?z1%cell:z1;
      for(let j=firstZ;j<bottom;j+=cell){
        const end=Math.min(z2,j+cell),y=(j+end-1)*.5;
        let start=-1;
        for(let i=firstX;i<=right+cell;i+=cell){
          const edge=Math.min(i+cell,x2);
          if(i<right&&probe((i+edge-1)*.5,y)<.01){
            if(start<0)start=Math.max(0,i);
          }else if(start>=0){
            for(let jj=Math.max(0,j);jj<Math.min(end,height);jj++){
              let a=jj*width+start,b=jj*width+Math.min(i,right);
              while(a<b){
                while(a<b&&bits[a])a++;
                const from=a;
                while(a<b&&!bits[a])a++;
                if(a>from)spans.push(from,a);
              }
            }
            start=-1;
          }
        }
      }
    }else if(step>1){
      coarse=new Float32Array(stride*(Math.ceil((bottom-top)/step)+2));
      for(let j=top,k=0;j<=bottom+step;j+=step,k+=stride){
        for(let i=left,t=k;i<=right+step;i+=step)coarse[t++]=probe(i,j);
      }
    }
    if(cell===1)for(let j=top;j<bottom;j++){
      const row=j*width,k=Math.round((j-top)/step)*stride;
      let start=-1;
      for(let i=left;i<right;i++){
        const t=row+i;
        const d=coarse?.[k+Math.round((i-left)/step)]||0;
        if(bits[t]===0&&(d< -margin||d<margin&&probe(i,j)<.01)){
          if(start<0)start=t;
        }else if(start>=0){spans.push(start,t);start=-1}
      }
      if(start>=0)spans.push(start,row+right);
    }
    if(!spans.length)return noop;
    const lines=Uint32Array.from(spans);
    function fill(value){
      for(let i=0;i<lines.length;i+=2)bits.fill(value,lines[i],lines[i+1]);
      tex.needsUpdate=true;
    }
    fill(255);
    return ()=>fill(0);
  }
  return {cut,reset:()=>{
    if(gone)for(const o of objects)o.visible=true;
    gone=false;bits.fill(0);tex.needsUpdate=true;
  }};
}
