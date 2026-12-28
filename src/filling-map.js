import * as T from 'three/webgpu';
import {float,ivec2,textureLoad,vec2} from 'three/tsl';
import {base64Bytes} from './decode-bytes.js';
import {keys} from './flavors.js';
import {layers} from './portions.js';
import {width,height,scale,colors,runs} from './street-fillings.js';

// Each column of the uncut street stores the floor, prop, overhanging
// canopy, and the height where the upper filling begins (in decimetres).
// Zero denotes no prop. A single extra row holds the recipe swatches.
const halfX=width/(2*scale),halfZ=height/(2*scale),grade=.145;
const id=key=>keys.indexOf(key)+1;
const road=id('cocoa'),lawn=id('matcha');
let pixels,atlas;
function columns(){
  if(pixels)return pixels;
  const bytes=base64Bytes(runs),words=new Uint32Array(width*(height+1));
  let pos=0;
  function number(){
    const a=bytes[pos++];
    return a<128?a:(a&127)+(bytes[pos++]<<7);
  }
  for(let i=0;i<width*height;i+=width){
    if(i)words.copyWithin(i,i-width,i);
    let x=i;
    for(let n=number();n;n=number()){
      x+=number();
      words.fill(colors[number()],x,x+n);
      x+=n;
    }
  }
  return pixels=new Uint8Array(words.buffer);
}

// Small isolated cuts and the rest of Earth still use their own recipe.
// Resolve unlocks from the recorded stroke, never the player's current size.
export function streetTier(tool){
  if(!tool?.box||tool.r<.36||tool.r>180)return 0;
  const {min,max}=tool.box;
  if(min.x>=halfX||max.x< -halfX||min.z>=halfZ||max.z< -halfZ||min.y>40||max.y< -180)return 0;
  // Legacy tools may have a default unit of 1 and no recorded size.
  // Preserve the single recipe on those saves.
  const size=tool.params?.[7]?.body;
  if(!size)return 0;
  return size>=layers.pistachio.size?3:size>=layers.cookies.size?2:1;
}
export function streetIds(key,tier){
  return new T.Vector3(id(key),tier>=2?id('cookies'):road,tier>=3?id('pistachio'):lawn);
}

// Keep the picking lookup in lockstep with streetRecipe. A later cut
// on the lawn side of a road cavity should get the lawn reward.
export function streetFlavor(key,tier,{x,y,z}){
  if(!tier||x< -halfX||x>=halfX||z< -halfZ||z>=halfZ||y< -180)return key;
  const a=columns(),i=4*(Math.floor((x+halfX)*scale)+width*Math.floor((z+halfZ)*scale));
  if(y>grade&&a[i+1])return keys[(a[i+2]&&y*10>=a[i+3]?a[i+2]:a[i+1])-1];
  const f=a[i];
  if(Math.abs(z)<40){
    if(f===road&&tier>=2)return 'cookies';
    if(f===lawn&&tier>=3)return 'pistachio';
  }
  return keys[f-1]||key;
}

function texture(recipe){
  if(atlas)return atlas;
  const bytes=columns();
  // Squared RGB preserves dark chocolate shades in an eight-bit lookup.
  function store(i,color,a){
    bytes[i]=Math.round(255*Math.sqrt(color.r));
    bytes[i+1]=Math.round(255*Math.sqrt(color.g));
    bytes[i+2]=Math.round(255*Math.sqrt(color.b));
    bytes[i+3]=Math.round(a);
  }
  for(const key of keys){
    const {cake,cream,accent,thickness,fruit,ribbon,nib}=recipe(key);
    const i=4*(width*height+3*id(key));
    store(i,cake,thickness*1000);
    store(i+4,cream,fruit*1000);
    store(i+8,accent,ribbon+2*nib);
  }
  atlas=new T.DataTexture(bytes,width,height+1);
  atlas.name='Street fillings';
  atlas.needsUpdate=true;
  return atlas;
}

// Fetch by original position, also on a deforming spoonful. Lookup texels
// never filter across recipes. The palette shares that one texture binding
// even on the fully glazed fork, with no draw calls per flavor or prop.
export function streetRecipe(origin,ids,recipe){
  const map=texture(recipe);
  const at=origin.xz.add(vec2(halfX,halfZ)).mul(scale).floor().toVar();
  const inside=at.x.greaterThanEqual(0).and(at.x.lessThan(width))
    .and(at.y.greaterThanEqual(0)).and(at.y.lessThan(height)).and(origin.y.greaterThanEqual(-180));
  const texel=ivec2(at).clamp(ivec2(0),ivec2(width-1,height-1));
  const column=textureLoad(map,texel).mul(255).round().toVar();
  const upgrade=column.r.equal(road).select(ids.y,column.r.equal(lawn).select(ids.z,column.r));
  const floor=origin.z.abs().lessThan(40).select(upgrade,column.r);
  const high=column.b.greaterThan(0).and(origin.y.mul(10).greaterThanEqual(column.a));
  const prop=high.select(column.b,column.g);
  const local=origin.y.greaterThan(grade).and(column.g.greaterThan(0)).select(prop,floor);
  const index=inside.select(local,ids.x).toVar();
  const read=n=>textureLoad(map,ivec2(index.mul(3).add(n),height)).toVar();
  const a=read(0),b=read(1),c=read(2);
  const flags=c.a.mul(255).round();
  return {cake:a.rgb.mul(a.rgb),cream:b.rgb.mul(b.rgb),accent:c.rgb.mul(c.rgb),
    thickness:a.a.mul(.255),fruit:b.a.mul(.255),
    ribbon:float(flags.equal(1)),nib:float(flags.equal(2)),sprinkles:float(index.equal(id('birthday')))};
}
