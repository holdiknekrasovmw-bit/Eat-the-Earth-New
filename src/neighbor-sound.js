import {biteAudio} from './bites-sound.js';
import {response} from './pressure.js';
import {motion} from './neighbor-motion.js';

// Trigger the street's real utensil, sponge and eating sounds at the
// animation events. Seeking and redrawing an unchanged frame stay quiet.
const tread={hal:[.85,.879],nia:[.63,1.21],mack:[.96,.94],dot:[.54,1.38]};
export function sounds(camera,mix){
  const audio=biteAudio(camera,mix),history=new WeakMap();
  function frame(a,chew,grouped,pickup,bit){
    const old=history.get(a)||{};
    const feet=a.limbs.map(l=>l.planted),u=pickup?.u||0;
    // Project the moving metal onto the actual tangent of the mailbox.
    // Replaying a changed arc keeps the clink on the first contact.
    let depth=-Infinity;
    if(pickup){
      const {spot:{point,n},target:p}=pickup;
      depth=(point.x-p.x)*n.x+(point.y-p.y)*n.y+(point.z-p.z)*n.z;
    }
    history.set(a,{u,depth,feet,chew,cut:!!pickup?.cut});
    if(!audio.context||audio.muted)return;
    const id=a.look.id,utensil=a.tool.fork.item.id;
    const [gain,sole]=tread[id];
    if(old.feet)for(let j=0;j<2;j++){
      if(feet[j]&&!old.feet[j])audio.step(gain*(grouped?.61:.92),sole);
    }
    const passed=(prev,p,v)=>prev<p&&v>=p&&v-prev<.164;
    if(!chew||old.chew===chew&&old.u===u)return;
    const data={bit:bit||{amount:.48,key:'velvet'},
      reaction:{...response(utensil,bit?.key||'velvet'),impact:.77,
        depth:Math.max(0,depth*.001),recoil:.12},
      radius:.036,perks:{tempo:2.52/motion[id].action},distanceGain:grouped?.57:.92};
    if(passed(old.u,.151,u))audio.reach();
    if(pickup&&u>old.u&&u-old.u<.164){
      if(old.depth<0&&depth>=0)audio.touch(utensil);
      const crust=3.8*data.reaction.resistance;
      if(old.depth<crust&&depth>=crust)audio.pierce(data);
      if(!old.cut&&pickup.cut)audio.cut(data);
      if(passed(old.u,.613,u))audio.tear(data);
    }
    if(passed(old.chew,.279,chew)&&!grouped)audio.reach();
    if(passed(old.chew,.502,chew))audio.chew(data);
    if(passed(old.chew,.568,chew))audio.withdraw(data);
    if(passed(old.chew,.782,chew))audio.swallow(data);
    if(id==='hal'&&passed(old.chew,.646,chew)||id==='dot'&&passed(old.chew,.674,chew))audio.settle(id);
    if(id==='hal'&&passed(old.chew,.744,chew))audio.settle(id);
  }
  return {frame,audio};
}
