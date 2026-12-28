import * as T from 'three/webgpu';
import {B as baseRadius,R,fieldUnit} from './earth-space.js';
import {uniform,cameraViewMatrix,positionWorld,positionView,normalWorldGeometry,texture,uv,vec2,vec3,vec4,mix} from 'three/tsl';
import currents from './terrain/currents.webp';
import disturbance from './terrain/disturbance.webp';
import {roadMask} from './meadow.js';
import {fieldGrain} from './field-grain.js';
import {detailMaterial} from './surfaces.js';
import {limbLight} from './horizon.js';
import {markings} from './road-markings.js';
import {decodeArt} from './bitmap.js';

async function data(src,tile=false){
  const image=await decodeArt(src);
  const map=new T.Texture(image);map.needsUpdate=true;map.anisotropy=4;
  if(tile)map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}
export function riverMaps(){
  return Promise.all([data(currents),data(disturbance,true)]);
}
// One shared surface for rock, grass and the current. Using the position
// of the cut vertices avoids leaving a film across a bite from the sea.
export async function riverMaterial(color,still,lite,streetPaint,maps=riverMaps(),detail){
  const [wet,pattern]=await maps;
  const clock=uniform(0),d=positionWorld.add(vec3(0,baseRadius,0));
  const k=d.y.max(.001).reciprocal().mul(baseRadius/fieldUnit);
  // Subtracting the planet radius in shader precision would quantize
  // the valley height to half-metres. Use the local tangent correction.
  const sag=d.xz.dot(d.xz).div(d.length().add(d.y).max(1));
  const p=vec3(d.x.mul(k),positionWorld.y.add(baseRadius-R).add(sag).div(fieldUnit),d.z.mul(k));
  const material=new T.MeshStandardNodeMaterial({map:color,vertexColors:true,metalness:0,roughness:.912});
  const base=texture(color,uv()).rgb;
  const masks=texture(wet,uv()).rgb;
  const water=masks.r,shore=masks.g,drop=masks.b;
  const sea=p.z.smoothstep(34,58);
  const rock=normalWorldGeometry.y.abs().smoothstep(.57,.938).oneMinus();
  const cold=p.y.smoothstep(9.8,18);
  const slope=rock.max(cold.mul(.68));
  const xy=vec2(p.x.mul(.81).add(p.z.mul(.61)),p.y.add(p.x.mul(.17)).sub(p.z.mul(.152)));
  const slopeNoise=texture(pattern,xy.mul(vec2(.083,.117))).rgb;
  const grain=texture(pattern,p.xz.add(p.y.mul(vec2(.13,.89))).mul(.263)).rgb;
  const fiber=texture(pattern,p.xz.add(p.y.mul(vec2(.73,.36))).mul(.793)).rgb;
  const grass=grain.r.sub(.5).mul(.233).add(fiber.b.sub(.5).mul(.43)).add(fiber.r.sub(.5).mul(.171));
  // Cut seams across the cliff, not down the stretched top-down atlas.
  // All three projections are already sampled for the riverbank. Their
  // green channels trace fissures and fade to a neutral mean in the mip tail.
  const cracks=slopeNoise.g.mul(.62).add(grain.g.mul(.38));
  const slab=slopeNoise.r.mul(.58).add(grain.r.mul(.42));
  const stone=slab.sub(.49).mul(.56).add(fiber.b.sub(.49).mul(.32)).sub(cracks.mul(.176));
  const terrain=base.mul(mix(grass,stone,slope).add(1));
  // Wind-polished blue ice in snow hollows, broken slate through the
  // steepest faces. Neither tint is applied to the exposed cake material.
  const ice=base.b.smoothstep(.32,.73).mul(cold);
  const seams=cracks.add(fiber.g.mul(.19)).smoothstep(.29,.92);
  const ledge=slab.add(grain.g.mul(.18)).smoothstep(.56,.91).mul(rock).mul(cold);
  // Let the small seams recede well before their edges become subpixel.
  const near=positionView.length().smoothstep(57,385).oneMinus();
  const clear=terrain.mul(mix(vec3(1),vec3(.44,.664,.885),ice.mul(seams).mul(mix(.18,1,near))))
    .mul(mix(vec3(1),vec3(.32,.404,.554),ledge.mul(mix(.58,1,near))));

  // Use the very same metre-scaled paint as the lawns and both cross
  // streets. Beyond the sidewalks there are tufts, fallow fields and
  // country verges. Grain follows the land even on a lifted cut edge.
  const metres=p.xz.mul(fieldUnit),ex=metres.x.abs().sub(60),ez=metres.y.abs().sub(90);
  const across=metres.y.abs().sub(46.5).abs();
  const outskirts=ex.max(ez);
  const yard=texture(streetPaint.turf,metres.mul(vec2(1,-1)).div(3.7)).rgb;
  const highway=texture(streetPaint.road,metres.mul(vec2(1,-1)).div(4.15)).rgb;
  // Tint the same aggregate as the lane under the last few paving slabs.
  // This leaves one texture slot for the packed grass and gravel detail.
  const curb=vec3(.577,.552,.527).mul(highway.g.sub(.086).mul(1.61).add(1));
  const falloff=outskirts.mul(grain.g.mul(.68).add(.64))
    .add(fiber.r.sub(.5).mul(2)).add(slopeNoise.r.sub(.5).mul(5)).smoothstep(1.3,24);
  const lawn=yard.mul(mix(.736,.836,ez.smoothstep(-5,0))).mul(grass.mul(.43).add(1));
  const grassOnly=across.smoothstep(6.35,7.7).max(ex.smoothstep(6,14).mul(across.smoothstep(7,12)));
  // Camera distance changes the texture footprint, never the size of
  // the grass. Preserve the painted crop rows, gravel, stone and water.
  const meadow=base.g.sub(base.r.mul(.93).max(base.b.mul(1.09))).smoothstep(.018,.106)
    .mul(slope.oneMinus()).mul(water.oneMinus());
  const fine=texture(fieldGrain(detail?.grain),p.xz.mul(1.91).add(slopeNoise.rg.mul(.085))).rgb;
  // Bend the turf with the broad hill pattern. Using the finest fibres to
  // bend UVs made adjacent pixels jump between unrelated mip levels.
  // Keep those same fibres in the paint and the field tint below.
  const growth=vec2(p.x.mul(.58).add(p.z.mul(.81)),p.z.mul(.58).sub(p.x.mul(.81)))
    .add(slopeNoise.rg.sub(.5).mul(.15)).add(grain.rg.sub(.5).mul(.018));
  const tufts=texture(streetPaint.turf,growth.mul(vec2(2.83,4.37))).rgb;
  const sheen=tufts.g.sub(tufts.r.mul(.22)).mul(1.98).sub(.55).clamp(-.42,.45);
  const patch=grain.b.mul(.42).add(grain.r.mul(.23)).add(fiber.g.mul(.35));
  const fieldMix=patch.add(sheen.mul(.24)).smoothstep(.29,.69);
  const fieldTint=mix(vec3(.683,.856,1.076),vec3(1.083,1.058,.907),fieldMix);
  const blades=yard.g.sub(.339).mul(.76).add(sheen.mul(.64)).add(1.024);
  const hillside=clear.mul(mix(vec3(1),fieldTint.mul(blades),meadow));
  const verge=mix(hillside,lawn,falloff.oneMinus().mul(grassOnly));
  const roots=fine.r.sub(.49).mul(meadow).mul(.986)
    .add(fine.g.sub(.49).mul(ice).mul(near).mul(.58));
  const clover=fine.b.mul(meadow).mul(patch.smoothstep(.364,.619));
  const countryside=mix(verge.mul(roots.add(1)),vec3(.978,.863,.546),clover);
  // The last concrete slab gives way to a worn path that curves onto
  // the gravel shoulder. Keep both ends joined to their actual widths.
  const gravel=fine.g.add(tufts.g.sub(.349).mul(1.51)).add(highway.g.sub(.087).mul(3.34)).clamp();
  const apron=ex.smoothstep(.16,7.65),scuff=gravel.sub(.5).mul(apron);
  const footpath=across.sub(7.09).add(apron.mul(1.95)).abs().add(apron.mul(.298)).add(scuff.mul(.518))
    .smoothstep(.77,apron.mul(.451).add(.815)).oneMinus().mul(ex.smoothstep(4.1,8.4).oneMinus());
  const track=mix(curb.mul(.93),vec3(.483,.394,.216).mul(scuff.mul(.81).add(.922)),apron);
  const side=mix(countryside,track,footpath);
  const route=markings(side,p,roadMask(lite,detail?.road),highway,curb,fiber.r,gravel);
  const roadway=mix(route,side,positionView.length().smoothstep(132,343));

  // Long broken highlights downstream, then curved wave crests on the sea.
  const along=p.z.sub(p.y.mul(.679));
  const stream=vec2(p.x.mul(.266).add(along.mul(.044)),along.mul(.138));
  const ocean=vec2(p.z.add(p.x.mul(.193)).mul(.257),p.x.mul(.071));
  const current=mix(stream,ocean,sea).add(vec2(
    clock.mul(mix(-.0068,.084,sea)),clock.mul(mix(-.079,.014,sea))));
  const ripple=texture(pattern,current.add(grain.r.mul(.036))).rgb;
  const swell=texture(pattern,vec2(p.z.sub(p.x.mul(.177)).mul(.323).add(clock.mul(.112)),
    p.x.mul(.147).sub(clock.mul(.018)))).rgb;
  const spec=ripple.r.mul(.53).add(swell.r.mul(.33)).add(swell.g.mul(.32)).add(ripple.b.mul(.18));
  const tips=spec.smoothstep(.848,1.112);
  const lace=swell.g.mul(.63).add(ripple.g.mul(.67)).add(swell.r.mul(.53)).smoothstep(.637,1.163);
  const foam=shore.mul(lace).mul(.792).max(tips.mul(.366));
  const sparkle=ripple.r.add(swell.r).sub(1).mul(.262);
  const blue=mix(base.mul(sparkle.add(.953)),vec3(.916,1,.996),foam);
  // The fall accelerates through the chute, splitting into white streaks.
  const v=p.y.mul(.068).sub(p.z.mul(.029));
  const A=texture(pattern,vec2(p.x.mul(.628).add(grain.r.mul(.045)),v.add(clock.mul(.278)))).rgb;
  const B=texture(pattern,vec2(p.x.mul(.254).sub(grain.r.mul(.043)),v.mul(.436).add(clock.mul(.194)))).rgb;
  const light=A.r.mul(.4).add(B.r.mul(.47)).add(A.g.mul(.32)).add(B.g.mul(.216))
    .add(shore.mul(.329).mul(p.y.smoothstep(2.04,3.14).oneMinus()));
  const rush=mix(vec3(.004,.287,.358),vec3(.69,.879,.936),light.smoothstep(.489,.923));
  const fall=mix(blue,rush,drop.mul(.978));
  const extent=p.x.abs().max(p.z.abs());
  const join=extent.smoothstep(94,108);
  const glow=extent.smoothstep(56,108).max(positionView.length().smoothstep(780,2350));
  const local=fall.mul(vec3(.073,.108,.147)).mul(water).add(rush.mul(drop.mul(.142)));
  material.colorNode=mix(mix(roadway,fall,water),base,join);
  material.emissiveNode=mix(local,base.mul(vec3(.024,.042,.083)),join).add(limbLight().mul(glow));
  const inner=extent.smoothstep(69,107).oneMinus();
  const wetSurface=water.mul(inner);
  material.roughnessNode=mix(.919,ripple.r.mul(.157).add(.205).add(foam.mul(.215)),wetSurface);
  // Use the same travelling ripples as the current. Break up the
  // directional glint with crossed waves and flatten it under foam.
  const wave=vec2(ripple.r.sub(swell.g),swell.r.sub(ripple.b))
    .mul(foam.mul(.63).oneMinus()).mul(.332);
  const rough=vec2(grain.r.sub(fiber.r),fiber.g.sub(grain.b)).mul(slope.mul(near).mul(.137).add(.137));
  const ground=rough.add(vec2(tufts.g.sub(.29),yard.g.sub(.29)).mul(meadow.mul(.25)))
    .add(vec2(roots,gravel.sub(.5)).mul(.19));
  const tangent=mix(ground,wave,wetSurface).mul(join.oneMinus());
  const baseNormal=normalWorldGeometry.normalize();
  const bump=vec3(tangent.x,0,tangent.y);
  const folded=baseNormal.add(bump.sub(baseNormal.mul(baseNormal.dot(bump))));
  material.normalNode=cameraViewMatrix.mul(vec4(folded,0)).xyz.normalize();
  // A lifted piece keeps its own painted coordinates as the hand rotates.
  material.userData.staticSkin=detailMaterial(new T.MeshStandardMaterial({
    map:color,vertexColors:true,roughness:.86,side:T.DoubleSide
  }),'soil');
  return {material,weather:t=>{if(!still)clock.value=t}};
}
