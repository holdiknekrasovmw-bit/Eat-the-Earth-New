import {glow,aboard,back} from './film-timing.js';
import {Fn,If,vec2,vec3,vec4,uv,textureSize} from 'three/tsl';

export function focusTable(over,viewZ,lens,lite){
  return Fn(()=>{
    const sample=over.toVar();
    // The depth of field follows the actors and objects, never a
    // screen-space mask. Empty pixels belong to the street pass.
    If(lens.z.greaterThan(.006).and(over.a.greaterThan(.999)),()=>{
      const delta=lens.z.div(viewZ.abs().max(.001)).sub(1).abs();
      const blur=delta.smoothstep(.123,.89);
      If(blur.greaterThan(.018),()=>{
        const dimensions=vec2(textureSize(over,0));
        const step=vec2(dimensions.y.div(dimensions.x),1).mul(blur.mul(lite?.007:.0121));
        const sum=over.toVar();
        const n=lite?11:21;
        for(let i=0;i<n;i++){
          const a=2.399963*i,r=Math.sqrt((i+.5)/n);
          const tc=uv().add(step.mul(vec2(Math.cos(a)*r,Math.sin(a)*r)));
          sum.addAssign(over.sample(tc).level(0));
        }
        sample.assign(vec4(sum.rgb.div(sum.a.max(1)),1));
      });
    });
    return sample;
  })();
}

// A shaft of light crosses the table from above, spilling onto the
// near edge last. No light travels out of the cake itself.
export function projectFilm(display,params){
  const lens=params.filmLens;
  if(!lens)return display;
  return Fn(()=>{
    const result=display.toVar();
    If(lens.y.greaterThan(glow-.053).and(lens.y.lessThan(glow+1.35)),()=>{
      const down=uv().y.oneMinus();
      const sweep=down.mul(.272).add(uv().x.mul(.064));
      const pulse=lens.y.sub(glow).sub(sweep);
      const f=pulse.smoothstep(-.048,.114).mul(pulse.smoothstep(.147,.633).oneMinus());
      const color=result.rgb;
      const light=vec3(.97,.38,.32).mul(f).mul(.38);
      result.assign(vec4(color.add(light.mul(color.mul(.821).oneMinus())).saturate(),1));
    });
    // Both transitions follow the beam, inside the matte. The still
    // camera uses a constant lens clock and skips the light change.
    If(lens.y.greaterThan(glow+.36).and(lens.y.lessThan(back+.51)),()=>{
      const cone=lens.y.smoothstep(glow+.36,glow+1.38).mul(lens.y.smoothstep(aboard-.04,aboard+.18).oneMinus());
      const beam=lens.y.sub(aboard).abs().smoothstep(.033,.42).oneMinus()
        .add(lens.y.sub(back).abs().smoothstep(.033,.41).oneMinus());
      const rim=uv().sub(.5).length().smoothstep(.12,.68);
      // Eclipse the distant street while keeping the warm running lights
      // and the front row of faces legible in the beam.
      const eclipse=vec3(.64,.63,.84).sub(rim.mul(.438));
      const red=result.r.sub(result.b).smoothstep(.11,.72);
      const lit=result.rgb.mul(eclipse.add(red.mul(.398)).sub(1).mul(cone).add(1))
        .add(vec3(.075,.007,.025).mul(cone).mul(rim.oneMinus()));
      result.assign(vec4(lit.add(vec3(1,.857,.79).sub(lit).mul(beam)),1));
    });
    // Composite last so the beam and the highlights never bleed into
    // the black bars. A short fade opens on the party itself.
    If(lens.x.greaterThan(0),()=>{
      const matte=uv().y.sub(.5).abs().add(lens.x).lessThan(.5);
      const light=lens.y.smoothstep(.028,.643);
      result.assign(vec4(result.rgb.mul(matte.select(light,0)),1));
    });
    return result;
  })();
}
