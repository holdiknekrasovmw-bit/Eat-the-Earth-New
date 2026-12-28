// Check the gap under the projecting porch roof next to the planters.
module.exports=async({load,ev,assert,snap,log,page})=>{
 await load(true);
 await page.keyboard.press('m');
 await ev(()=>{
   const {nav:n,lab:l,camera:c,map,world:w,game:g}=lane;
   l.frame(Math.log(4.920909781840887)/Math.log(l.cap));l.stop();n.dismiss();
   const o=w.orbit;
   window.startFromPorch=()=>{n.setPose([15.129488804124986,2.9009761480447196,-7.170777101857086,15.15,0,-7.186,65]);o.look(0,Math.PI);}
   window.turns=()=>{
     let steps=[];
     for(let i=0;i<12;i++){
       const p=c.position.clone(),h=i*Math.PI/6;
       map.move(p,Math.cos(h)*1.5,Math.sin(h)*1.5);
       steps.push([+(p.x-c.position.x).toFixed(2),+(p.z-c.position.z).toFixed(2)]);
     }
     const a=g.pick(.5,.5);
     return {steps,pos:c.position.toArray(),pitch:o.pitch,allowed:g.allowed(a),kind:a?.bit?.tag?.kind,key:a?.cell?.key,crouched:n.kneeling,dist:a?.point.distanceTo(c.position)/c.bodySize};
   };
   window.tock=sec=>{for(let i=0;i<sec*60;i++)lane.step(1/60)};
   startFromPorch();tock(.4);
 });
 log('STAND',JSON.stringify(await ev('turns()')));
 await snap('stand');
 await page.keyboard.press('c');await ev('tock(.75)');
 log('CROUCH',JSON.stringify(await ev('turns()')));
 await snap('crouch');
 await page.keyboard.down('s');await page.keyboard.down('a');
 await ev('tock(1.35)');
 await page.keyboard.up('s');await page.keyboard.up('a');await ev('tock(.5)');
 const yard=await ev('turns()');
 log('YARD',JSON.stringify(yard));
 assert(yard.pos[0]<11.5&&yard.crouched&&yard.allowed&&yard.key);
 await snap('out');
};
