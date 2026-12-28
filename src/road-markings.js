import {mix,positionView,texture,vec3} from 'three/tsl';
import {fieldUnit} from './earth-space.js';

// Filter both boundaries of a line, so a subpixel stripe contributes
// its coverage instead of blinking in and out or becoming wider.
function band(distance,halfWidth,radius){
  const left=radius.negate();
  return distance.add(halfWidth).smoothstep(left,radius)
    .sub(distance.sub(halfWidth).smoothstep(left,radius));
}

export function markings(base,p,roads,asphalt,verge,noise,gravel){
  // R+G encodes a signed distance and B a triangular dash phase. Ordinary
  // mipmaps of those channels would move curves and shrink the gaps.
  const mask=texture(roads,p.xz.div(108).add(.5)).level(0);
  const offset=mask.r.mul(256).add(mask.g).div(257).sub(.5).mul(16.8);
  const dist=offset.abs();
  const metres=positionView.length();
  const near=metres.smoothstep(11,86).oneMinus();
  const width=mix(.186,.063,near);
  const softness=mix(.089,.012,near);
  const dirt=mask.a.mul(2);
  const lane=mix(vec3(.297,.193,.079),vec3(.762,.534,.246),dirt.sub(.44).abs().smoothstep(.158,.298).oneMinus());
  const earth=mix(base,lane,dirt.smoothstep(.096,.24).mul(.76).mul(dirt.smoothstep(1,1.26).oneMinus()));
  // The dash spacing, surface grain and lane width match the town roads.
  const wheel=dist.sub(1.15).abs().min(dist.sub(2.72).abs()).smoothstep(.016,.528);
  const wear=mix(.836,1.027,wheel).add(noise.sub(.5).mul(.102));
  // Carry fine chips from the road aggregate into both painted lines.
  const chip=gravel.sub(.5);
  const line=dist.add(chip.mul(.039));
  const dx=offset.dFdx(),dy=offset.dFdy();
  const radius=dx.abs().add(dy.abs()).mul(.68).min(1.8);
  const vergeLine=band(line.sub(3.676),.072,radius.max(.026));
  // Project one screen pixel along the road by removing its lateral
  // component. Once a full repeat fits, use the painted fraction of it.
  const x=p.xz.dFdx().mul(fieldUnit),y=p.xz.dFdy().mul(fieldUnit);
  const span=x.dot(x).sub(dx.mul(dx)).max(y.dot(y).sub(dy.mul(dy))).max(0).sqrt().div(7.9);
  const tip=span.mul(.68).clamp(.0105,.22);
  const dash=mask.b.add(chip.mul(.017)).sub(.7225).smoothstep(tip.negate(),tip).oneMinus();
  const stripe=band(line,width,radius.max(softness)).mul(mix(dash,.443,span.smoothstep(.39,1)));
  const paint=mix(vec3(.963,.793,.326),vec3(.846,.775,.634),near);
  const outer=p.x.abs().smoothstep(4.25,5.49).max(p.z.abs().smoothstep(3.56,5.21));
  const coverage=chip.mul(.38).add(.811);
  const pavement=mix(asphalt.mul(wear),vec3(.807,.768,.682),vergeLine.mul(coverage).mul(outer));
  const tar=mix(pavement,paint,stripe.mul(coverage));
  const grit=noise.mul(.66).add(chip.mul(1.27)).add(.643);
  const edge=dist.add(noise.sub(.5).mul(.128)).add(chip.mul(.174));
  const shoulder=mix(vec3(.295,.214,.127),vec3(.527,.41,.247),edge.smoothstep(4.08,4.42));
  const earthEdge=mix(verge.mul(.888),shoulder.mul(grit),outer);
  const margin=mix(earthEdge,earth,edge.add(noise.sub(.5).mul(.603)).smoothstep(4.43,5.84));
  const country=mix(tar,margin,edge.smoothstep(4.059,4.162));
  return mix(earth,country,mask.b.smoothstep(.463,.496));
}
