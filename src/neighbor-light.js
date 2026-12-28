// Portrait lighting for the close street camera. Keep the neighborhood's
// sun, occlusion and moving leaf shadows. Add a low warm bounce, the
// open sky around the silhouette and a shallow focus on the characters.
import * as T from 'three/webgpu';
import {attribute,normalView,positionViewDirection,vec2,vec3,uniform,textureSize,mix,Fn,If,uv} from 'three/tsl';

export function portraitLight(){
  const surfaces=new Map();
  return function soften(character){
    character.body.traverse(o=>{
      const src=o.material;
      if(!o.isMesh||!src.isMeshStandardMaterial||src.isMeshPhysicalMaterial||!src.vertexColors)return;
      if(surfaces.has(src)){o.material=surfaces.get(src);return}
      const m=new T.MeshStandardNodeMaterial();
      m.color.copy(src.color).multiplyScalar(.89);
      m.vertexColors=true;m.map=src.map;m.roughness=src.roughness;m.metalness=src.metalness;
      m.side=src.side;m.normalMap=src.normalMap;m.roughnessMap=src.roughnessMap;
      const base=attribute('color','vec3').mul(vec3(src.color.r,src.color.g,src.color.b));
      const facing=normalView.dot(positionViewDirection).clamp(0,1);
      const fill=normalView.dot(vec3(.68,-.09,.714)).mul(.54).add(.46).clamp();
      const lift=normalView.dot(vec3(.193,.93,-.305)).mul(.7).add(.33).clamp();
      const rim=facing.oneMinus().pow(2.62).mul(lift.add(fill.mul(.14)));
      m.emissiveNode=base.mul(vec3(.188,.151,.128)).mul(fill.add(.31))
        .add(base.mul(vec3(.13,.148,.182)).mul(lift))
        .add(base.add(vec3(.12,.117,.097)).mul(rim).mul(vec3(.86,.783,.661)));
      o.material=m;surfaces.set(src,m);
    });
  };
}
export function focusStreet(lite){
  const focus=uniform(5),strength=uniform(1);
  const points=lite?9:19;
  const sample=(pass,rgb)=>{
    const view=pass.getViewZNode().negate();
    const source=pass.getTextureNode('output');
    return Fn(()=>{
      const image=rgb.toVar();
      const coc=view.sub(focus).smoothstep(.52,11).mul(strength).toVar();
      If(coc.greaterThan(.01),()=>{
        const sum=rgb.toVar(),size=vec2(textureSize(source,0)).toVar();
        const radius=vec2(size.y.mul(.0046)).mul(coc).div(size);
        for(let i=0;i<points;i++){
          const r=Math.sqrt((i+.56)/points),a=i*2.39996323;
          const tap=uv().add(vec2(Math.cos(a)*r,Math.sin(a)*r).mul(radius));
          sum.addAssign(source.sample(tap).level(0).rgb);
        }
        const background=sum.div(points+1);
        const softened=background.mul(vec3(.925,.919,.909)).add(vec3(.039,.046,.055));
        image.assign(mix(rgb,softened,coc.smoothstep(0,.53)));
      });
      return image;
    })();
  };
  return {focus,strength,sample};
}
