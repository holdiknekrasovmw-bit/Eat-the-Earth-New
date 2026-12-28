import {shadows} from './figure-shadows.js';

// Short-range occlusion, precomputed in each moving part's local frame.
// It stays attached to the eyebrows, folds and buttons on every backend.
// The directional light and the moving cast shadows are still live.
export function contactDye(actor){
  const base=shadows[actor.look.id];
  const shades=actor.birthday?{...base,...shadows[actor.look.id+'Birthday']}:base;
  for(const [name,source] of Object.entries(shades)){
    const material=actor.body.getObjectByName(name);
    const tone=material.geometry.attributes.color;
    const shade=atob(source);
    // Leave a new unfinished mesh unpainted until its next sample.
    if(shade.length!==tone.count)continue;
    const face=name==='Face',strength=face?.745:name==='Profile'?.882:.804;
    for(let i=0;i<tone.count;i++){
      const amount=shade.charCodeAt(i)/255*strength;
      const gain=Math.max(.26,1-amount);
      tone.setXYZ(i,tone.getX(i)*(gain+amount*(face?.168:.05)),
        tone.getY(i)*gain,tone.getZ(i)*(gain-.024*amount));
    }
    tone.needsUpdate=true;
  }
  return actor;
}
