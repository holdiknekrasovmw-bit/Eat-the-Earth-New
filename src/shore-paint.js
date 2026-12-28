import {texture,vec2} from 'three/tsl';
import {nearShore,shoreLog,innerBlend,outerBlend} from './shore-grid.js';
import {B} from './earth-space.js';

// Sample at the original world position, including when a lifted bit
// of coastline turns toward the player on the fork.
export function shorePaint(map,q,arc){
  const d=q.x.abs().max(q.z.abs()).mul(B).div(q.y.max(1));
  const along=d.max(nearShore).div(nearShore).log().div(shoreLog).saturate();
  const paint=texture(map,vec2(arc,along.oneMinus())).rgb;
  const radial=q.xz.length().mul(B).div(q.y.max(1));
  const fade=radial.smoothstep(innerBlend,outerBlend).max(q.y.smoothstep(0,B*.74).oneMinus());
  return {paint,fade};
}
