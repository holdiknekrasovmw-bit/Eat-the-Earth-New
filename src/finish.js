// Roll off bright paint and reflections. Increase color in the midtones while
// preserving detail in primaries and leaving the white trim neutral.
import { Fn, If, vec3, vec4, mix, uniform, max, min, renderOutput } from 'three/tsl';

// The Surface Cut graded the displayed image. Apply its two looks in the
// same colour space and fade the curve in over the climb out of town.
function landscape(display,amount){
  return Fn(()=>{
    const result=display.toVar();
    If(amount.greaterThan(.0001),()=>{
      const c=result.rgb.saturate().toVar();
      const y=c.dot(vec3(.2126,.7152,.0722)).toVar();
      const low=min(c.r,min(c.g,c.b)),high=max(c.r,max(c.g,c.b));
      const lifted=y.sub(y.mul(2*Math.PI).sin().mul(.017)).add(y.mul(Math.PI).sin().mul(.009)).toVar();
      const limit=min(lifted.div(y.sub(low).max(.00001)),
        lifted.oneMinus().div(high.sub(y).max(.00001))).toVar();
      const warm=c.r.sub(c.b).mul(4).saturate().mul(c.g.sub(c.b).mul(10).saturate())
        .mul(c.r.sub(c.g).mul(7).saturate());
      const gain=amount.mul(warm.mul(.55).oneMinus()).mul(high.sub(low).mul(.45).oneMinus());
      const room=limit.sub(1).max(0);
      const scale=limit.min(room.mul(gain.div(room.add(.0001)).tanh()).add(1));
      const graded=c.sub(y).mul(scale).add(lifted).saturate();
      result.assign(vec4(mix(c,graded,amount.mul(4).saturate()),1));
    });
    return result;
  })();
}
export function finish(source,params){
  params.sat=uniform(1.067);
  params.vibrance=uniform(.365);
  params.black=uniform(.00151);
  params.grade=uniform(0);
  // Shape the toe per channel, then compress highlights by a shared
  // ratio. Red paint and leaf greens retain hue through the shoulder.
  const positive=source.max(0);
  // A third of a stop on shaded foliage, falling away through pale
  // clouds and the shoulders of glossy reflections.
  const mid=positive.dot(vec3(.2126,.7152,.0722));
  const lift=mid.smoothstep(.036,.87).oneMinus().mul(.132).add(1.024);
  const exposed=positive.mul(positive.add(.042)).div(positive.add(.065)).mul(lift);
  const peak=max(exposed.r,max(exposed.g,exposed.b)).max(.0001);
  const high=peak.sub(.618).max(0);
  const k=peak.sub(high).add(high.div(high.mul(1/.382).add(1))).div(peak);
  const cool=mix(vec3(.886,.963,1.117),vec3(1.021,1.006,.975),peak.smoothstep(.043,.653));
  const glow=peak.smoothstep(1.51,5.02).mul(.212);
  const rgb=mix(exposed.mul(k).mul(cool),vec3(1),glow).add(vec3(.78,.98,1.47).mul(params.black));
  const brightness=rgb.dot(vec3(.246,.647,.107));
  const low=min(rgb.r,min(rgb.g,rgb.b));
  const top=max(rgb.r,max(rgb.g,rgb.b));
  const chroma=top.sub(low).div(top.max(.0001));
  const reserve=chroma.smoothstep(.48,.965).oneMinus().mul(.963).add(.037);
  const sat=params.sat.add(reserve.mul(params.vibrance));
  return landscape(renderOutput(vec4(mix(vec3(brightness),rgb,sat).max(0),1)),params.grade);
}
