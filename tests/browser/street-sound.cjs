// Measure the actual game graph starting at the Play button. Keep the
// listener still, walk, turn in place, mute and finally return to title.
module.exports=async({page,ev,assert,load,log,file,logJSON})=>{
  const finish=await require('./offline.cjs')(page,12);
  await load(false,false,'&menu&still');
  await page.locator('#menuPlay').click();
  await ev(()=>{
    const {game,nav}=lane;
    nav.dismiss();
    const play=game.sound.step;
    window.tread=[];
    game.sound.step=(weight,pitch)=>{
      window.tread.push([window.soundTime,weight,pitch]);play(weight,pitch);
    };
    window.tickUntil=t=>{
      const next=Math.round(t*60);
      for(let i=Math.round(window.soundTime*60);i<next;i++){
        window.soundTime=i/60;
        lane.step(1/60);
      }
      window.soundTime=t;
    };
  });
  const seek=t=>ev(t=>tickUntil(t),t);
  const key=(action,k)=>page.keyboard[action](k);
  await seek(1.4);
  await key('down','s');await seek(3.3);await key('up','s');
  await seek(4.2);
  await key('down','ArrowRight');await seek(5.2);await key('up','ArrowRight');
  await seek(5.6);
  await key('press','m');await seek(6.1);
  assert(await ev('lane.game.sound.muted'));
  await key('down','w');await seek(7.1);await key('up','w');
  await seek(7.7);
  await key('press','m');await seek(10.1);
  assert(await ev('!lane.game.sound.muted'));
  await page.locator('#menu').click();
  await page.locator('#menuTitle').click();
  assert(await ev('lane.menu.open&&!lane.game.ui.open'));
  await seek(11.7);
  const steps=await ev('tread');
  log('Footfalls',steps);
  assert(steps.filter(([t])=>t>=1.4&&t<3.65).length>=2);
  assert(!steps.some(([t])=>t<1.4||t>=4&&t<6||t>7.65));
  assert(steps.some(([t])=>t>6&&t<7.4));
  const mix=await finish(file('street','wav'));
  const high=(a,b)=>Math.max(...mix.bins.slice(Math.round(20*a),Math.round(20*b)));
  const room=high(.71,1.38),walk=high(1.4,3.64);
  log('Ambient, walking, peak',room,walk,mix.peak);
  assert(room>.00015&&room<.005);
  assert(walk>3*room&&mix.peak<.99);
  assert(high(6.02,7.62)===0);
  assert(high(8.53,10)>.00015);
  assert(high(10.6,11.96)===0);
  logJSON('walk-mix',{steps,mix});
};
