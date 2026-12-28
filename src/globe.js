import * as T from 'three/webgpu';
import {attribute,uv,vec2,vec3,texture,mix,positionWorld,cameraPosition,uniform,atan,asin,normalWorldGeometry,cameraViewMatrix,transformNormalByViewMatrix} from 'three/tsl';
import {sunlight} from './day.js';
import {limbLight} from './horizon.js';
import {R,B,geographic} from './earth-space.js';
import {farMap} from './crossing.js';
import {hemisphere} from './atlas.js';
import {shorePaint} from './shore-paint.js';
export {continents} from './continents.js';

// A cube sphere with an opening for the watershed. Every point on its
// inner rim is the matching vertex of the river and mountain mesh. The
// field paint on that rim is from the original terrain atlas, and remains
// pinned to the same triangle when it comes away on the fork.
export async function planetSkin(geo,field,options){
  const {color,bumps,detail,clouds,shore:west,keyAt,heights,wind}=await (options.hemisphere || hemisphere(options.lite,options.upload,options.bitmap));
  geo.heights=heights;
  const hills=await (options.hills || farMap());
  const material=new T.MeshStandardNodeMaterial({map:color,
    roughness:.78,metalness:.015});
  // The atmosphere belongs to the icing. It follows the cut rim, including
  // holes in the silhouette, without leaving a second floating sphere.
  // The same UVs stay on the forkful. All texture frequencies repeat
  // across the date line and recede through mip levels with distance.
  const broad=texture(detail,uv().mul(vec2(31,16))).rgb;
  const close=texture(detail,uv().mul(vec2(79,39)).add(broad.rg.mul(.009))).rgb;
  const high=texture(detail,uv().mul(vec2(151,73))).rgb;
  const small=texture(detail,uv().mul(vec2(487,249)).add(high.gb.mul(.025))).rgb;
  const grit=texture(detail,uv().mul(vec2(1227,617)).add(close.rb.mul(.074))).rgb;
  const paintUV=uv().add(broad.rg.sub(.5).mul(vec2(.00057,.00116)));
  const base=texture(color,paintUV).rgb;
  const relief=texture(bumps,paintUV);
  const mask=relief.g.smoothstep(.18,.812);
  const snow=base.b.smoothstep(.47,.85).mul(base.r.smoothstep(.28,.73));
  const alpine=relief.r.smoothstep(.255,.565).max(snow);
  const light=broad.r.sub(.5).mul(1.28).add(close.r.sub(.5).mul(.77)).add(high.r.sub(.5).mul(.36));
  const land=broad.g.sub(.505).mul(.93).add(close.g.sub(.5).mul(.58));
  const grove=small.g.sub(.493).mul(.576).add(small.r.sub(.487).mul(.579))
    .add(grit.g.sub(.502).mul(.423)).add(grit.r.sub(.491).mul(.316));
  const ridge=land.mul(.51).add(light.mul(.52)).add(light.mul(alpine).mul(.697)).add(grove)
    .add(grit.r.sub(.49).mul(.61).mul(alpine));
  const surf=broad.b.mul(.57).add(close.b.mul(.368)).add(high.b.mul(.286));
  const foam=small.b.sub(.43).add(grit.b.sub(.43).mul(.556));
  const current=texture(detail,uv().mul(vec2(12,5)).add(broad.rg.mul(.048))).b;
  const crest=current.mul(.46).add(broad.b.mul(.35)).add(close.b.mul(.19));
  const white=crest.add(small.b.mul(.194)).add(high.b.mul(.132)).smoothstep(.819,.986)
    .mul(mask.oneMinus()).mul(snow.oneMinus());
  const wave=surf.sub(.532).mul(.85).add(foam.mul(.72)).add(crest.sub(.5).mul(.83));
  const sparkle=surf.add(foam.mul(.47)).smoothstep(.823,1.12).mul(mask.oneMinus()).mul(snow.oneMinus());
  const wood=small.g.add(land.mul(.64)).add(grit.g.sub(.5).mul(.258)).smoothstep(.564,.74)
    .mul(mask).mul(snow.oneMinus()).mul(relief.b.smoothstep(.221,.579).oneMinus());
  const paint=base.mul(mix(wave,ridge,mask).add(1).max(.26))
    .mul(mix(vec3(1),vec3(.33,.592,.431),wood)).add(vec3(.159,.413,.531).mul(sparkle))
    .add(vec3(.152,.383,.357).mul(white));

  const landing=attribute('color','vec3');
  const p=positionWorld.add(vec3(0,B,0));
  const region=shorePaint(west,p,landing.x);
  const up=p.normalize();
  const steep=normalWorldGeometry.dot(up).smoothstep(.735,.964).oneMinus();
  // Pale blue snow has as much blue excess as the surf. Keep its ridges
  // lit by the real slopes and reserve the rippling highlights for water.
  const sea=region.paint.b.sub(region.paint.r).smoothstep(.068,.153)
    .mul(region.paint.r.smoothstep(.17,.44).oneMinus());
  const groundMask=mix(sea.oneMinus(),mask,region.fade);
  // Trees, faults and whitecaps are much smaller than the global
  // atlas texels. Anchor this grain in the local tangent plane so
  // it also lines up across the four faces of the coastal strip.
  const local=p.xz.mul(B).div(p.y.max(1)).clamp(-590000,590000);
  const outcrop=texture(detail,local.mul(.00021)).rgb;
  const thicket=texture(detail,local.mul(.00113).add(outcrop.rg.mul(.033))).rgb;
  // The packed red channels are eroded ridges. Use both frequencies
  // on cliff faces where the field pattern would read as a grid.
  const crag=outcrop.r.sub(.49).mul(.837).add(thicket.r.sub(.49).mul(.719));
  const stone=steep.mul(sea.oneMinus());
  const fine=mix(thicket.g.sub(.50).mul(.33).add(grit.g.sub(.502).mul(.16)),crag,stone)
    .add(outcrop.r.sub(.50).mul(.26));
  const wavelet=outcrop.b.sub(.45).mul(.395).add(thicket.b.sub(.478).mul(.232));
  // Break up the baked sediment bands with cool, sloping granite. Keep
  // the green foothills and pale snowline in the underlying survey.
  const slate=region.paint.g.sub(region.paint.r).abs().smoothstep(.056,.16).oneMinus()
    .mul(region.paint.b.smoothstep(.31,.49).oneMinus()).mul(stone);
  const rock=mix(region.paint,vec3(.136,.145,.177),slate.mul(.98));
  const terrain=rock.mul(mix(fine,wavelet,sea).add(1).max(.39))
    .add(vec3(.077,.193,.206).mul(outcrop.b.add(thicket.b.mul(.25)).smoothstep(.888,1.045)).mul(sea));
  const landscape=mix(terrain,paint,region.fade);
  const rim=texture(hills,landing.xy).rgb;
  const water=rim.b.sub(rim.r).smoothstep(.023,.119).mul(rim.g.sub(rim.r).smoothstep(.011,.057));
  const shore=mix(.0,1,landing.z.sub(.5).mul(1.39).add(.5)
    .add(land.mul(.196)).add(light.mul(.077)).smoothstep(.025,.975));
  const coast=mix(landing.z,shore,groundMask.add(water).sub(1).abs().saturate());
  // Continue the forest grain and small whitecaps through the foothills.
  // Keep the original river colours on the shared row of shoreline vertices.
  const detailWeight=landing.y.smoothstep(.859,1).oneMinus();
  const flurry=surf.add(foam.mul(.47)).smoothstep(.857,1.16).mul(water);
  const broken=mix(grove.add(high.r.sub(.5).mul(.286)).add(light.mul(.205)),crag,steep);
  const freckles=mix(broken,wave.mul(.89),water);
  const foothills=rim.mul(freckles.mul(detailWeight).add(1).max(.43))
    .add(vec3(.124,.283,.336).mul(flurry).mul(detailWeight));
  const pigment=mix(foothills,landscape,coast);
  // Intersect the sight line with a cloud bank at a fixed altitude.
  // Each sample is composited only on surviving cake. No extra sphere
  // is left hanging over holes, and a lifted forkful keeps its clean skin.
  const ray=cameraPosition.sub(positionWorld).normalize();
  const b=p.dot(ray);
  const lift=(h)=>b.mul(b).sub(p.dot(p)).add((R+h)**2).max(0).sqrt().sub(b).max(0);
  const toMap=uniform(new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(geographic)));
  function latLon(at){
    const n=toMap.mul(at.normalize());
    return vec2(atan(n.z.negate(),n.x).div(2*Math.PI).add(.5),
      asin(n.y.clamp(-1,1)).div(Math.PI).add(.5));
  }
  function vapor(h){
    const q=latLon(p.add(ray.mul(lift(h))));
    // Shear the broad, painted fronts in geographic coordinates. Use
    // the same periodic fields on either side of the Pacific date line.
    const fronts=texture(wind,q.mul(vec2(34,15))).r;
    const puffs=texture(wind,q.mul(vec2(93,41)).add(fronts.mul(.047)));
    const curls=texture(wind,q.mul(vec2(253,89)).add(puffs.rb.mul(.068)));
    const stream=vec2(fronts.sub(.5),puffs.r.sub(.5)).mul(vec2(.0016,.0017));
    const shear=curls.rb.sub(.5).mul(vec2(.00049,.00062));
    const cell=q.add(stream).add(shear);
    const field=texture(clouds,cell);
    // Light on the upper bank drops away on the lee side of each crest.
    // Project a short step toward the sun into the tangent basis of this
    // latitude. The meridians narrow as they approach either pole.
    const litUV=vec2(east.dot(sun).div(along.length().max(.28)),north.dot(sun).mul(2));
    const nearby=texture(clouds,cell.add(litUV.mul(.00048))).r;
    const edge=puffs.r.sub(.5).mul(.51).add(curls.r.sub(.5).mul(.35)).add(curls.b.sub(.5).mul(.18));
    const light=edge.mul(.56).add(curls.g.sub(.41).mul(.055)).add(field.r.sub(nearby).mul(1.83));
    return vec3(field.r.add(edge).smoothstep(.051,.928),field.g.add(light),
      field.b.add(edge).smoothstep(.066,.964)).mul(field.r.smoothstep(0,.124));
  }
  const air=cameraPosition.add(vec3(0,B,0)).length().smoothstep(R+9400,R+28000);
  const gap=cameraPosition.sub(positionWorld).length();
  const through=gap.smoothstep(12500,163000);
  const sun=options.sunDirection||uniform(sunlight.clone());
  const sunHeight=up.dot(sun).saturate();
  const pole=vec3(new T.Vector3(0,1,0).applyQuaternion(geographic.clone().invert()));
  const along=pole.cross(up);
  const east=along.div(along.length().max(.028)),north=up.cross(east);
  const ocean=groundMask.oneMinus().mul(landscape.r.smoothstep(.123,.51).oneMinus());
  const bank=vapor(8760),veil=vapor(11100);
  const opacity=air.mul(through).mul(coast)
    .mul(bank.r.mul(.74).add(veil.b.mul(.29))).min(.957);
  // Cast the clouds back onto the curved icing along the live sun ray.
  // A cloud seen at a grazing angle thus has a displaced shadow. The
  // underside reads cooler and the upper edge catches the sun.
  const sunPath=latLon(p.add(sun.mul(sunHeight.max(.12).reciprocal().mul(9800))));
  const shade=texture(clouds,sunPath).r.mul(sunHeight.smoothstep(0,.28));
  const cloudLight=bank.g.sub(.5).mul(.98).add(veil.g.mul(.35)).add(veil.r.mul(.18)).add(.396);
  const cloudPaint=mix(vec3(.174,.294,.54),vec3(.902,.961,1),cloudLight.smoothstep(.25,1.04));
  const under=coast.mul(region.fade.max(air));
  const shadow=shade.mul(under).mul(.57);
  const clear=opacity.oneMinus().mul(under);
  // Central differences in longitude and latitude are stable as the
  // camera moves over the date line. Suppress the sea-floor step at
  // the coast so it cannot cast a bright contour around each island.
  const dx=1/bumps.image.width,dy=1/bumps.image.height;
  const height=q=>{
    const h=texture(bumps,q);
    return h.r.sub(h.g.mul(.142));
  };
  const slope=(u,v)=>height(paintUV.add(vec2(u,v))).sub(height(paintUV.sub(vec2(u,v)))).clamp(-.23,.23);
  const strength=groundMask.mul(region.fade).mul(1.62).mul(clear);
  const ripples=ocean.mul(coast).mul(opacity.oneMinus()).mul(.113);
  const x=slope(dx,0).mul(strength).add(close.b.sub(.5).mul(ripples));
  const y=slope(0,dy).mul(strength).add(high.b.sub(.5).mul(ripples));
  // The planet shader used a spherical normal even on steep land.
  // Follow the actual ridgelines in the regional belt; leave the high
  // orbit relief and the shared foothill edge in their own frames.
  const localSky=region.fade.oneMinus().mul(coast);
  const foothill=detailWeight.mul(coast.oneMinus()).mul(water.oneMinus());
  const normal=mix(up,normalWorldGeometry,localSky.mul(groundMask).mul(.84).add(foothill.mul(.73))).normalize();
  material.normalNode=transformNormalByViewMatrix(normal.sub(east.mul(x)).sub(north.mul(y)),cameraViewMatrix);
  // Deeper water absorbs more red light. The same wave field that
  // breaks up the water colour sets the roughness of the solar glint.
  const deep=landscape.g.smoothstep(.04,.45).oneMinus().mul(ocean);
  const albedo=mix(vec3(.675,.754,.818),vec3(.285,.578,.694),deep);
  const surface=pigment.mul(mix(vec3(1),albedo,under)).mul(shadow.oneMinus());
  // Cool blue aerial perspective separates receding ridges from the
  // lower coastal plain. Only horizons receive strong limb scattering.
  const depth=gap.div(44800).negate().exp().oneMinus().mul(localSky)
    .mul(air.oneMinus()).mul(.914);
  const unlit=mix(surface,vec3(.154,.291,.51),depth);
  const icing=mix(unlit,cloudPaint,opacity);
  // Scattering on the surface fades with a downward gaze. Only the
  // surviving coast carries that light. The torn layers stay distinct.
  const horizon=ray.dot(up).saturate().oneMinus().pow(2.4).mul(air).mul(through);
  material.colorNode=mix(icing,vec3(.126,.334,.79),horizon.mul(.43));
  material.roughnessNode=mix(.908,crest.mul(.133).add(.245),ocean.mul(coast).mul(opacity.oneMinus()).mul(shadow.oneMinus()));
  material.emissiveNode=icing.mul(vec3(.022,.039,.069)).add(opacity.mul(vec3(.072,.131,.192)))
    .add(limbLight().mul(.76).mul(localSky.mul(.967).oneMinus())).add(vec3(.024,.081,.179).mul(horizon));
  material.userData.staticIcing=true;
  return {material,keyAt,hills,west,clouds};
}

