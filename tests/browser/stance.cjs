// A forkful over the valley can overlap a street tile without touching
// the player's soles. The town has its own paving inside the valley mesh.
module.exports=async({page,ev,wait,assert,load,snap,log,data})=>{
 await load(true);
 await ev(()=>{
   const {game:g,nav:n,world:w,lab,route:r,camera:c,cuts:k}=lane,o=w.orbit;
   n.dismiss();
   const base=o.remember();
   window.stand=(s,down)=>{
     lab.frame(0);
     o.recall(base);
     lab.frame(Math.log(s)/Math.log(lab.cap));
     if(down)o.look(0,o.pitch+Math.PI/2);
     for(let i=0;i<26;i++)lane.step(.025);
     const origin=c.footing.up.clone(),prior=o.ground;
     const point=origin.clone().multiplyScalar(prior);
     point.add(w.center);
     const hit=g.pick(.5,.5);
     window.measure=()=>{
       const t=[...k.ground.cells].at(-1)?.tool;
       return {s,down,point:point.toArray(),aim:hit?.point.toArray(),r:t?.r,
         gap:t?.distance(point.x,point.y,point.z),depth:k.ground.drop(point.x,point.z),prior,dug:g.pick.dug(origin),
         floor:o.ground,here:o.groundAt(origin),travel:c.footing.up.angleTo(origin)*w.radius,
         held:o.supported,landed:!o.falling&&!o.settling,events:r.score.bites};
     };
     return g.take(.5,.5);
   }
 });
 const failed=[];
 let shots=0;
 for(const s of (data?data.split(',').map(Number):[375.108400187453,375,393,245,135,70,45,24,14,600,1200,1700,3000,5900])){
   for(const down of [false,true]){
     const took=await ev(x=>stand(...x),[s,down]);
     if(!took){log('Refused',s,down);continue}
     await page.waitForFunction('!lane.game.active?.pending');
     const result=await ev(()=>{
       for(let i=0;i<140;i++)lane.step(.025);
       return measure();
     });
     log('STAND',JSON.stringify(result));
     shots++;
     if(!result.events||result.travel>1||!result.held||!result.landed||!result.here||result.gap>0&&result.depth===0&&Math.abs(result.prior-result.floor)>.5)failed.push([s,down]);
     if(s===375.108400187453)await snap(down?'dig':'rim');
     await ev('lane.game.undo();for(let i=0;i<8;i++)lane.step(.025)');
   }
 }
 log('DISPLACED',failed);
 if(!data)assert.equal(shots,28);
 assert.deepEqual(failed,[]);
};
