import {coat} from './icing.js';
import {packGrain} from './crumb-volume.js';
import * as T from 'three/webgpu';
import { rng, mix, clamp, TAU } from './lib.js';
import {flavors,keys} from './flavors.js';
import {streetIds,streetRecipe,streetTier} from './filling-map.js';
export {flavors,keys};

import {Fn,If,texture3D,uniform,uv,positionGeometry,attribute,mix as blend,vec3,vec4,float,normalGeometry,transformNormalToView,negateOnBackSide,atan} from 'three/tsl';
const colors=new Map(),paints=new Map();
export function palette(key){
  if(!colors.has(key))colors.set(key,flavors[key].slice(1,4).map(v=>new T.Color(v)));
  return colors.get(key);
}

// A single volume stores grain size, clumping, pockets of air and soft
// streaks. Trilinear sampling keeps the crumb continuous on an arbitrary
// torn surface, even where the fork turns through the bottom of a scoop.
let noise;
function air(){
  if(noise)return noise;
  const n=64,area=n*n,total=area*n,raw=new Uint8Array(total*4);
  const r=rng(931803);
  const byte=v=>Math.floor(clamp(v,0,1)*255+.5);
  const layers=[4,16,32].map(m=>{
    const row=m*m,mask=m-1,vals=Float32Array.from({length:m**3},()=>r());
    return (x,y,z)=>{
      x*=m/n;y*=m/n;z*=m/n;
      const a=x|0,b=y|0,c=z|0,d=(a+1)&mask,e=(b+1)&mask,f=(c+1)&mask;
      const lx=x-a,ly=y-b,lz=z-c;
      const A=b*m+c*row,B=e*m+c*row,C=b*m+f*row,D=e*m+f*row;
      return mix(mix(mix(vals[A+a],vals[A+d],lx),mix(vals[B+a],vals[B+d],lx),ly),
                 mix(mix(vals[C+a],vals[C+d],lx),mix(vals[D+a],vals[D+d],lx),ly),lz);
    };
  });
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(x+y*n+area*z);
    raw[i]=byte(r()*.56+.44*layers[2](x,y,z));
    raw[i+1]=byte(layers[1](x,y,z));
    raw[i+2]=0;raw[i+3]=byte(layers[0](x,y,z));
  }
  for(let i=0;i<4300;i++){
    const x=r()*n,y=r()*n,z=r()*n,s=.72+Math.pow(r(),3.5)*2.16,t=s*r.range(.73,1.18),v=s*r.range(.68,1.32);
    const skew=r.range(-.32,.32);
    for(let k=Math.floor(z-v);k<z+v+1;k++)for(let j=Math.floor(y-t);j<y+t+1;j++){
      const b=(j-y)/t,c=(k-z)/v;
      for(let h=Math.floor(x-s-1);h<x+s+1;h++){
        const a=(h-x)/s+skew*b,l=a*a+b*b+c*c;
        if(l>1.36)continue;
        const index=4*((h&63)+(j&63)*n+(k&63)*area);
        raw[index+2]=Math.max(raw[index+2],byte(1.12-l*.81));
      }
    }
  }
  // A shading gradient baked in the same volume as the air pockets.
  // Sampling it in material space keeps a pore's highlight on the same
  // edge as the fork turns, even under a large change of magnification.
  const slopes=new Uint8Array(raw.length),height=new Float32Array(total);
  let holes=0;
  for(let i=0;i<total;i++){
    const k=i*4;
    height[i]=(.565*raw[k]+.193*raw[k+1]-.812*raw[k+2])/255;
    holes+=raw[k+2];
  }
  const coarse=new Uint8Array(raw.length>>3);
  const at=(x,y,z)=>(x&63)+((y&63)<<6)+((z&63)<<12);
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y,z)*4;
    slopes[i]=byte(.5+.424*(height[at(x+1,y,z)]-height[at(x-1,y,z)]));
    slopes[i+1]=byte(.5+.424*(height[at(x,y+1,z)]-height[at(x,y-1,z)]));
    slopes[i+2]=byte(.5+.424*(height[at(x,y,z+1)]-height[at(x,y,z-1)]));
    slopes[i+3]=255;
    if((x|y|z)&1)continue;
    const k=4*((x>>1)+(y>>1)*32+(z>>1)*1024);
    for(let j=0;j<4;j++){
      const p=i+j;
      coarse[k+j]=Math.round((raw[p]+raw[p+4]+raw[p+256]+raw[p+260]+
        raw[p+16384]+raw[p+16388]+raw[p+16640]+raw[p+16644])/8);
    }
  }
  const {bytes,depth,layers:[base,half,gradient]}=packGrain(n,[
    {data:raw,size:n},{data:coarse,size:n/2},{data:slopes,size:n}
  ]);
  const map=new T.Data3DTexture(bytes,n,n,depth);
  map.format=T.RGBAFormat;map.type=T.UnsignedByteType;
  map.minFilter=map.magFilter=T.LinearFilter;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.needsUpdate=true;
  return noise={map,depth,base,half,gradient,pores:holes/(total*255)};
}
// Freeze the coordinates of the fresh cut before soft-body motion. Both
// passes share this exact buffer throughout the pull. On the street the
// untouched geometry already stores the correct coordinates.
export function bindCrumb(mesh){
  const {geometry:g,material:m}=mesh;
  if(!m.filling||m.carried)return;
  if(!g.hasAttribute('cakeRest')){
    g.setAttribute('cakeRest',new T.BufferAttribute(g.attributes.position.array.slice(),3));
  }
  mesh.material=pastry(m.recipe,true,g.hasAttribute('glaze'),m.streetTier);
}
function recipe(key){
  const style=flavors[key][4];
  const [cake,cream,accent]=palette(key);
  return {cake,cream,accent,
    thickness:({cookies:.127,pistachio:.095,coconut:.11,tiramisu:.169,
      lime:.155,ube:.103,neapolitan:.173})[key]??.080,
    ribbon:['berry','ruby','blue','citrus','nut'].includes(style)?1:0,
    fruit:key==='neapolitan'?.084:key==='lime'?.072:key==='coconut'?.027:
      style==='berry'||style==='blue'?.038:style==='ruby'?.008:0,
    nib:style==='chip'||style==='nut'?1:0
  };
}
// One shared graph for all street combinations. Ordinary slices can use
// the cheaper one-recipe shaders without doing a neighborhood lookup.
const graphs=new Map();
export function groundPastry(key,tool){
  return pastry(key,false,false,streetTier(tool));
}
export function pastry(key,carried=false,glazed=false,tier=0){
  const id=(glazed?key+'-glazed':carried?key+'-carried':key)+(tier?'-street'+tier:'');
  if(paints.has(id))return paints.get(id);
  const [title,,, ,style]=flavors[key];
  const m=new T.MeshStandardNodeMaterial({side:T.DoubleSide,vertexColors:true});
  m.name=title;m.filling=true;m.carried=carried;m.streetTier=tier;
  // Three includes enumerable string properties in its program key.
  Object.defineProperty(m,'recipe',{value:key});
  m.userData=recipe(key);
  if(tier)m.userData.streetIds=streetIds(key,tier);
  const pattern=tier?'street':style==='swirl'?'roll':style==='sprinkles'?'sprinkles':'layers';
  const shape=pattern+(glazed?'-coated':carried?'-lifted':'');
  if(!graphs.has(shape))graphs.set(shape,recipeNodes(pattern,carried,glazed));
  Object.assign(m,graphs.get(shape));
  paints.set(id,m);
  return m;
}
function recipeNodes(pattern,carried,glazed){
  const origin=carried?attribute('cakeRest','vec3'):positionGeometry;
  const local=pattern==='street'?streetRecipe(origin,
    uniform(new T.Vector3()).onObjectUpdate(({material})=>material.userData.streetIds),recipe):null;
  const m={},fieldOf=(key,type='float')=>local?.[key]??uniform(type==='color'?new T.Color():0)
    .onObjectUpdate(({material})=>material.userData[key]);
  const cake=fieldOf('cake','color'),cream=fieldOf('cream','color'),accent=fieldOf('accent','color');
  const rolled=pattern==='roll';
  const p=origin.mul(rolled?float(56.2):uv().x);
  const tex=air();
  // A pixel can cover several fine grains when the fork is far away,
  // especially on an oblique cut. Fade in a prefiltered copy of the
  // same volume, with matched texel centres, as that footprint grows.
  const footprint=p.dFdx().length().max(p.dFdy().length()).mul(64).toVar();
  const mean=vec4(.5,.5,tex.pores,.5);
  function sample(layer,coord){
    const z=coord.z.fract().mul(layer.size).add(layer.start).div(tex.depth);
    return texture3D(tex.map,vec3(coord.xy.mul(layer.scale),z)).level(0);
  }
  // From a distance most of these reads carry no weight at all, and those
  // are the slowest: every pixel lands in another corner of the volume.
  // Skip exactly the ones that a blend below would multiply by zero.
  function field(rate){
    return Fn(()=>{
      const size=footprint.mul(rate).toVar(),coord=p.mul(rate).toVar();
      const result=mean.toVar();
      If(size.lessThan(4.94),()=>{
        const a=vec4(0).toVar(),b=vec4(0).toVar();
        If(size.lessThan(1.84),()=>{a.assign(sample(tex.base,coord))});
        If(size.greaterThan(.59),()=>{b.assign(sample(tex.half,coord))});
        const filtered=blend(a,b,size.smoothstep(.59,1.84));
        result.assign(blend(filtered,mean,size.smoothstep(1.87,4.94)));
      });
      return result;
    })();
  }
  function slope(rate){
    return Fn(()=>{
      const size=footprint.mul(rate).toVar(),result=vec3(0).toVar();
      If(size.lessThan(2.03),()=>{
        result.assign(sample(tex.gradient,p.mul(rate)).xyz.sub(.5)
          .mul(size.smoothstep(.53,2.03).oneMinus()));
      });
      return result;
    })();
  }
  const broad=field(.403),grain=field(1.384),fine=field(3.271);
  const wav=broad.a.sub(.5).mul(.21).add(broad.g.sub(.5).mul(.069)).add(grain.g.sub(.5).mul(.049));
  const layer=rolled
    ? uv().length().sub(atan(uv().y,uv().x.add(.0001)).div(TAU)).add(.238)
    : p.y.add(uv().y);
  const level=layer.add(wav).add(grain.r.sub(.5).mul(.026)).add(.56).fract().sub(.5);
  const height=level.abs();
  // Thick mascarpone, a generous pie filling and thinner jam sandwiches.
  // The same uniform is used in the cut wall, the moving fork and the book.
  const thickness=fieldOf('thickness');
  const width=broad.a.mul(.045).add(thickness).add(broad.g.mul(.034)).add(grain.g.mul(.021));
  // A later, larger bite can reveal many existing layers at grazing
  // angles. Filter the unwrapped band so it never shimmers across a
  // pixel as the wrist turns. The rolled filling has an angular seam.
  const span=rolled?footprint.div(64):layer.dFdx().abs().max(layer.dFdy().abs());
  const resolve=span.smoothstep(.21,.74).oneMinus();
  const softness=span.mul(.48).max(.021);
  const margin=height.sub(width);
  const icing=blend(width.mul(2),margin.smoothstep(softness.negate(),softness).oneMinus(),resolve);
  const ribbon=fieldOf('ribbon'),fruit=fieldOf('fruit');
  const filling=level.add(.048).sub(broad.a.mul(.041)).abs().sub(broad.g.mul(.102).sub(.052)).sub(fruit)
    .smoothstep(-.012,.009).oneMinus().mul(ribbon).mul(resolve);
  const pores=grain.b.mul(.91).add(fine.b.mul(.49)).add(broad.b.mul(.57)).clamp(0,.95);
  const tint=broad.a.mul(.55).add(broad.g.mul(.38)).add(grain.r.mul(.78)).add(fine.r.mul(.95)).sub(.276).clamp(.19,1.92);
  const contact=blend(float(.97),margin.abs().smoothstep(0,.062).mul(.24).add(.76),resolve);
  const sponge=tint.mul(pores.mul(-.91).add(1)).mul(contact);
  const warm=vec3(1.02,.94,.83);
  let color=cake.mul(warm).mul(sponge).add(vec3(.08,.044,.021).mul(tint.sub(1).max(0)));
  const nib=fieldOf('nib');
  color=blend(color,accent.mul(.52),broad.b.smoothstep(.53,.75).mul(nib));
  if(pattern==='sprinkles'||local){
    // Small flecks of dyed sugar in the sponge, leaving the buttercream clear.
    const dots=grain.b.smoothstep(.544,.833).mul(grain.g.smoothstep(.324,.55));
    const blue=vec3(.035,.427,.53),red=vec3(.81,.065,.102),honey=vec3(1,.44,.072);
    const sugar=blend(blue,blend(red,honey,broad.g.smoothstep(.588,.659)),broad.g.smoothstep(.381,.449));
    color=blend(color,sugar.mul(grain.r.mul(.58).add(.66)),local?dots.mul(local.sprinkles):dots);
  }
  // A thin, pressed edge of cream catches crumbs and reflects a much
  // softer highlight than the wet layer running through its centre.
  // Keep this bevel in the same fixed coordinates as the grain.
  const shoulder=margin.smoothstep(-.083,-.011).mul(margin.smoothstep(.002,.056).oneMinus()).mul(resolve);
  const picked=grain.b.smoothstep(.44,.79).mul(grain.g.smoothstep(.33,.67)).mul(shoulder);
  const frosting=blend(cream.mul(broad.a.mul(.139).add(.853)).mul(grain.g.mul(.161).add(.908)),
    color,picked.mul(.84));
  color=blend(color,blend(frosting,accent.mul(grain.r.mul(.5).add(.71)),filling),icing);
  if(glazed){
    const paint=attribute('glaze','vec4');
    const shell=coat(origin,paint.rgb).mul(broad.a.mul(.275).add(.895)).mul(grain.g.mul(.17).add(.912));
    color=blend(color,shell,paint.a.add(grain.g.sub(.5).mul(.19)).smoothstep(.18,.704));
  }
  m.colorNode=color;
  m.roughnessNode=blend(float(.901),blend(grain.g.mul(.124).add(.431),float(.246),filling),icing);
  const relief=slope(.403).mul(1.14).add(slope(1.384).mul(1.72)).add(slope(3.271).mul(.79));
  const normal=normalGeometry.normalize();
  const tangent=relief.sub(normal.mul(normal.dot(relief)));
  const shoulderSlope=shoulder.mul(level.sign()).mul(.324);
  const bevel=rolled?vec3(0):vec3(0,1,0).sub(normal.mul(normal.y)).mul(shoulderSlope);
  const shape=normal.sub(tangent.mul(icing.mul(-.803).add(1))).add(bevel).normalize();
  m.normalNode=negateOnBackSide(transformNormalToView(shape).normalize());
  m.emissiveNode=color.mul(.049);
  return m;
}
export function preparePastry(){for(const k of keys){pastry(k);pastry(k,true)}}
