// The stands are many metres behind the lip of the counter. Defocus
// only that plane of the shot, so no skin or utensils bleed into it.
import * as T from 'three/webgpu';
import {Fn,float,screenUV,texture,uniform,vec2,vec3,vec4} from 'three/tsl';

export function stadiumLens(scene,camera,balcony,rig){
  const seats=new T.Scene(),black=scene.background;
  seats.fog=scene.fog;seats.background=black;
  const fixtures=rig.map(light=>{
    const o=light.clone();o.castShadow=false;seats.add(o);return o;
  });
  const plate=new T.RenderTarget(1,1,{depthBuffer:true,type:T.UnsignedByteType,
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  plate.texture.name='Audience through the portrait lens';
  plate.texture.colorSpace=T.SRGBColorSpace;
  const radius=uniform(new T.Vector2()),view=texture(plate.texture);
  // Integrate a circular aperture in linear light. Weight bright points
  // slightly more to preserve the practical bulbs through the lens.
  const bokeh=Fn(()=>{
    const sum=vec3(0).toVar(),weight=float(0).toVar();
    for(let i=0;i<18;i++){
      const a=2.399963*i,r=Math.sqrt((i+.5)/18);
      const at=screenUV.add(vec2(Math.cos(a)*r,Math.sin(a)*r).mul(radius));
      const light=view.sample(at).level(1).rgb.toVar();
      const k=light.dot(vec3(.22,.7,.08)).mul(1.48).add(1);
      weight.addAssign(k);sum.addAssign(light.mul(k));
    }
    return vec4(sum.div(weight).mul(vec3(.86,.86,.97)),1);
  })();
  const size=new T.Vector2();
  function draw(renderer,t){
    if(t<10.2){
      if(balcony.parent!==scene)scene.add(balcony);
      scene.backgroundNode=null;scene.background=black;
      renderer.render(scene,camera);return;
    }
    if(balcony.parent!==seats)seats.add(balcony);
    for(let i=0;i<fixtures.length;i++)fixtures[i].intensity=rig[i].intensity;
    renderer.getDrawingBufferSize(size);
    // The wide master still draws directly at full resolution. In the
    // close-ups the aperture is wider than several background texels.
    plate.setSize(Math.ceil(size.x*.5),Math.ceil(size.y*.5));
    const amount=t<18.2?.0069:t<23.7?.0092:t<28.3?.0066:t<34.55?.008:t<40.65?.0064:.0084;
    const blur=Math.min(size.x/1.51,size.y)*amount;
    radius.value.set(blur/size.x,blur/size.y);
    const target=renderer.getRenderTarget();
    renderer.setRenderTarget(plate);
    try{renderer.render(seats,camera)}finally{renderer.setRenderTarget(target)}
    scene.background=null;scene.backgroundNode=bokeh;
    renderer.render(scene,camera);
  }
  return {draw,dispose:()=>plate.dispose()};
}
