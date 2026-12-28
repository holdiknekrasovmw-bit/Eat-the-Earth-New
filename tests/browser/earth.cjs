module.exports=async({page,load,ev,assert,log,snap})=>{
 await load(true);await page.locator('#walkEarth').click();await page.keyboard.press('m');
 await ev(()=>{
 const {camera:c,game:g,world:w,nav:n,route:r}=lane,o=w.orbit;
 const start=c.footing.up.clone();
 window.advance=t=>{
   while(t>.00001){let dt=Math.min(1/45,t);lane.step(dt);t-=dt}
   const hit=g.pick(.5,.5),h=o.height;
   const land=[];
   for(const x of [.08,.18,.5,.82,.92])land.push(!!g.pick(x,.905,2*w.radius));
   return {pos:w.coordinates(c.position),h,ground:o.ground,surface:o.groundAt(c.footing.up),gaze:o.pitch,bites:r.score.bites,ratio:r.here.ratio,s:c.bodySize,
     walked:start.angleTo(c.footing.up),allowed:g.allowed(hit),target:hit?.cell?.key,feet:w.shoes.feet.map(f=>w.shoes.body.visible&&f.leg.visible&&f.node.visible),air:o.falling,
     visibility:land,eat:g.active?.age,paid:g.active?.paid,supported:o.supported,settle:o.settling};
 };
});
 assert(await ev("lane.camera.bodySize>3300000&&document.getElementById('sizeLab').hidden&&!lane.route.canSave"));
 const go=t=>ev(t=>advance(t),t);
 async function frame(label,t){
   const d=await go(t);log(label,JSON.stringify(d));await snap(label);return d;
 }
 async function hold(code,dt){
   await page.keyboard.down(code);const d=await go(dt);await page.keyboard.up(code);return d;
 }
 async function eat(){
   await page.keyboard.press('e');await go(.09);await page.waitForFunction('!lane.game.active?.pending');
 }
 const a=await frame('ridge',.24);
 assert((await hold('ArrowDown',.68)).feet.every(Boolean));await snap('town');
 await hold('ArrowUp',.526);
 await page.keyboard.down('w');
 for(const [i,t] of [.46,.28,.53,.51,.57,.58,.56,1.29,1.34].entries()){
   const q=await frame('walk'+i,t);assert(Math.abs(q.gaze+.6696)<.08&&q.supported&&q.visibility.every(Boolean));
 }
 await page.keyboard.up('w');
 // Finish the last step off the hills before comparing the rim through
 // the bite. The camera settles for a fraction of a second after release.
 let d=await frame('coast',1.16);
 if(!d.allowed)await hold('ArrowDown',.21);
 assert(await ev('lane.game.allowed(lane.game.pick(.5,.5))'));
 const rim=d.surface;
 assert(Math.abs(d.ground-rim)<.01);
 await eat();
 for(const [i,t] of [.20,.16,.085,.066,.14,.22,.58,.63,.31,.312,.51,.67].entries()){
   d=await frame('scoop'+i,t);assert(Math.abs(d.ground-rim)<1&&Math.abs(d.surface-rim)<1);
 }
 assert(d.bites===1&&d.ratio>0&&d.s>a.s&&d.supported);
 await hold('ArrowDown',.69);await snap('cut');await page.keyboard.press('z');
 d=await frame('undo',.76);assert(Math.abs(a.s-d.s)<.0001&&d.bites===0);
 await eat();
 let fell=false;
 for(const [i,t] of [.33,.09,.20,.19,.212,.2,.28,1.28].entries()){
   d=await frame('drop'+i,t);assert(d.feet.every(Boolean));fell||=d.air;
 }
 assert(fell&&d.bites===1&&d.ground<rim-100&&d.supported&&Math.abs(d.gaze+Math.PI/2)<.001);
 await hold('ArrowUp',.526);await frame('inside',.43);
 await page.keyboard.down('w');for(let i=0;i<8;i++)await frame('climb'+i,.48);await page.keyboard.up('w');
 d=await frame('outside',.37);assert(d.ground>=rim-100&&d.supported);
 await page.keyboard.press('z');d=await frame('home',.57);
 assert(Math.abs(a.s-d.s)<.0001&&d.bites===0);
 assert(await ev('!localStorage.length'));
};
