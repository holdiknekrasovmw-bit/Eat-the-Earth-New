// Optional sound and picture from the actual preview build. Each take resets the same
// save-free street, selects gear, then uses the normal first-person controls.
module.exports=async({page,ev,wait,assert,load,log,write,file,width,height,flags,data})=>{
  const fps=30,record=flags.includes('record'),pair=flags.includes('compare'),middle=flags.includes('middle'),results=[];
  if(pair)assert(!record);
  const sound=record&&flags.includes('audio')?file('set','wav'):null;
  const mix=sound?await require('./offline.cjs')(page,middle?19:40):null;
  await load(true);
  if(sound)await ev(()=>lane.game.sound.wake());
  else await page.keyboard.press('m');
  await page.addStyleTag({content:`
    #play>*:not(#height):not(#reticle):not(#shout){display:none!important}
    #shout #action{display:none}
    #height{top:28px!important;left:auto!important;right:28px;scale:1.23;transform-origin:100% 0}
    #guide{display:none!important}*{transition:none!important;animation:none!important}
    #label{position:fixed;left:28px;top:28px;border-radius:26px;min-height:78px;padding:8px 26px 12px 7px;display:flex;align-items:center;gap:8px;font-family:var(--font);color:var(--ink);background:var(--sugar);border:3px solid var(--ink);box-shadow:inset 0 -5px #edc37f,0 5px var(--ink),0 9px 14px #271b2138}
    #label img,#label svg{height:66px;width:66px;filter:drop-shadow(0 2px 0 #46202236)}
    #label b{display:block;font-size:25px;font-weight:990;letter-spacing:-.03em;line-height:1.09}
    #label span{display:block;font-size:17px;font-weight:870;color:#974435;margin-top:3px}
  `});
  await ev(()=>{
    const {game:g,route:r,nav:n,lab:l,world:w}=lane;
    const label=document.createElement('section');label.id='label';document.body.appendChild(label);
    const get=id=>document.getElementById(id);
    n.dismiss();const original=w.orbit.remember();
    window.setupShot=async({scale,fork,skills,note,tilt,spot,begin})=>{
      window.soundTime=begin;
      while(r.score.bites)g.undo();
      await g.reset();n.dismiss();w.orbit.recall(original);
      l.frame(Math.log(scale)/Math.log(l.cap));l.stop();
      if(spot)w.orbit.locate(...spot);
      if(tilt!=null)w.orbit.look(0,w.orbit.pitch-tilt);
      const b=r.extras;
      if(!b.testGear()||!b.equip(fork))throw Error('tool unavailable');
      for(const id of skills)for(let i=0;i<8;i++)if(!b.take(id))throw Error('cannot upgrade');
      g.ui.stats();
      for(let j=0;j<44;j++)lane.step(1/60);
      const current=b.gear.current;
      label.dataset.first=scale===1?fork:'';
      label.innerHTML=get('toolPicture').innerHTML+'<div><b>'+current.name+'</b><span>'+note+'</span></div>';
      const h=g.pick(.5,.5),stat=h?b.stroke(h):null;
      return {name:g.hand.fork.name,s:r.here.size,target:h?.bit?.tag?.kind||h?.cell?.key,can:g.allowed(h),point:h?.point.toArray(),stat};
    };
    window.advance=async({take,held,render,turn,t})=>{
      window.soundTime=t;
      if(turn)w.orbit.look(0,turn);
      if(take&&!g.take(.5,.5,held))throw Error('the bite is out of reach');
      for(let i=0;i<2;i++){
        window.soundTime=t+i/60;
        lane.step(1/60);
        while(g.active?.pending)await new Promise(f=>setTimeout(f,3));
      }
      if(label.dataset.first&&r.score.bites){
        const v=r.here.events[0].vol;
        label.querySelector('span').textContent=Math.round(v).toLocaleString('en-US')+' cm³ of cake · '+Math.round(v/3)+' cal';
      }
      if(render){lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone()}
      return {n:r.score.bites,s:r.here.size,height:lane.camera?.bodySize,display:get('height').textContent,active:!!g.active,effect:g.active?.perks.effect,target:g.active?.point.toArray(),vol:r.here.events.at(-1)?.vol,cal:r.score.cal,
        engaged:g.active?.aim?.locked?.filter(Boolean).length,seed:r.here.events.at(-1)?.seed};
    };
  });
  // Six cuts in wheel order, same scale and contact point. Let the
  // live calorie and portion totals replace the hint at each swallow.
  const shots=middle?[
    ['scoop','Flick up a slab'],
    ['melon','Twist out a ball'],
    ['tide','Catch the filling'],
    ['pizza','Roll a long strip'],
    ['ember','Dig out a wedge'],
    ['icecream','Roll a giant scoop']
  ].map(([fork,note])=>({fork,note,scale:1,time:3,skills:[]})):[
    {scale:1,fork:'dessert',skills:[],note:'Pierce and pull',time:3.05},
    {scale:1,fork:'mint',skills:[],note:'Same spot · Shallow scrape',time:3.05},
    {scale:1,fork:'honey',skills:[],note:'Same spot · Wide wedge',time:3.05},
    {scale:40,fork:'cherry',skills:['quick'],note:'Fast scoops · Max wrist',time:3.6,repeat:1.84},
    {scale:61,fork:'tongs',skills:[],note:'A quicker pinch in filling',time:5.34,repeat:3.01},
    {scale:180,fork:'plum',skills:['press'],note:'Hold to pierce deeper',time:3.55,held:true},
    {scale:1050,fork:'scoop',skills:[],note:'Same flavor · Wider slab',time:5.89,repeat:3.01},
    {scale:85000,spot:[-122.96,37.1,-.71],fork:'tide',skills:['wide'],note:'A wider dip in blueberry',time:3.32},
    {scale:1020000,fork:'ember',skills:['layers'],follow:.12,note:'Dig into the exposed layers',time:5.9,repeat:3.01},
    {scale:1,fork:'ember',skills:[],note:'Back to the same headlight',time:3.16}
  ];
  if(pair)await page.addStyleTag({content:'#play,#label{display:none!important}'});
  const video=record?await require('./encoder.cjs')(page,width,height,fps):null;
  let first,cursor=0;
  const hits=[];
  for(const shot of shots){
    const {fork,time,repeat,held,follow}=shot;
    const prefix=!middle&&shot.scale===1&&fork==='ember'?'back':fork;
    if(pair&&prefix!=='dessert'&&prefix!=='back')continue;
    const pan=i=>follow?follow*(1-Math.cos(Math.PI*Math.max(0,Math.min(1,(i-64)/19))))*.5:0;
    if(data&&!data.split(',').includes(fork))continue;
    const aim=await ev(opt=>setupShot(opt),{...shot,begin:cursor/fps});log('SETUP',fork,aim);
    const start=14,second=Math.round((repeat||1000)*fps),length=Math.round(time*fps);
    let result,heldCount=0,engaged=false,carry;
    let frames=new Map([[1,'Start'],[start+21,'Lift'],[start+27,'Hold'],[length-1,'End']]);
    if(repeat)frames.set(second+24,'Second');
    for(let i=0;i<length;i++){
      const name=frames.get(i);
      result=await ev(opt=>advance(opt),{t:cursor++/fps,take:(i===start||i===second)&&aim.can,held:!!held,turn:pan(i)-pan(i-1),render:record||!!name});
      if(i===second||i===start){hits.push((cursor-1)/fps);log('CONTACT',fork,JSON.stringify(result))}
      if(i===start&&record&&!middle&&fork==='tide')assert(result.effect?.includes('Ladle'));
      if(i===second&&record&&['ember','scoop','tongs'].includes(fork)){
        assert(result.effect?.includes({ember:'Shovel',scoop:'Same flavor',tongs:'Tongs'}[fork]));
      }
      if(result.engaged&&!engaged)heldCount++;
      engaged=!!result.engaged;
      if(!record&&!name)continue;
      const frame=await page.screenshot({type:'jpeg',quality:pair?100:96,timeout:60000});
      if(pair&&name==='Hold')carry=frame;
      if(name)write(file(prefix+name),frame);
      if(record)await video.frame(frame);
    }
    log('SHOT',fork,heldCount,result);
    if(pair){
      assert.equal(result.n,1);assert(!result.active);assert.equal(heldCount,1);
      assert(aim.can&&carry&&result.seed!=null&&result.vol>0);
      const {name,length}=await ev(()=>lane.route.extras.gear.current);
      results.push({name,length,carry,aim:aim.point,...result});
    }
    if(record){
      assert.equal(result.n,repeat?2:1);assert(!result.active);assert.equal(heldCount,result.n);
      if(fork==='dessert'||middle&&!first)first=result;
      if(middle)assert.equal(result.seed,first.seed);
      if(!middle&&(fork==='honey'||prefix==='back')&&first){assert.equal(first.seed,result.seed);assert(result.vol>first.vol*(prefix==='back'?2:1))}
    }
  }
  if(mix){
    const {peak,bins}=await mix(sound);
    assert(peak<.998&&peak>.05);
    for(const t of hits){
      const i=Math.floor(t*20);
      assert(Math.max(...bins.slice(i+3,i+14))>.001);
    }
    log('MIX',hits.length,'bites',peak,'peak');
  }
  if(record)log('CLIP',await video.finish(file('tasting','mp4'),sound));
  if(pair){
    assert.equal(results.length,2);
    assert.equal(results[0].seed,results[1].seed);
    assert.deepEqual(results[0].aim,results[1].aim);
    const sheet=await page.context().browser().newPage();
    const w=Math.floor(width*.60),h=Math.round(w*height/width);
    await sheet.setViewportSize({width:2*w+10,height:h+128});
    await sheet.setContent(`<!doctype html>
      <style>
        *{box-sizing:border-box;margin:0}
        body{display:flex;gap:10px;color:#183134;background:linear-gradient(128deg,#faf6ef,#fffdf6,#f8f3e8);font-family:"Avenir Next",Arial,sans-serif}
        figure{width:${w}px} img{width:100%;height:${h}px;display:block}
        figcaption{display:flex;justify-content:space-between;align-items:center;height:128px;padding:0 34px}
        b{font:normal 46px/1 Georgia,serif;letter-spacing:-.05em}
        strong{color:#086575;font-size:36px;font-weight:630;letter-spacing:-.035em;line-height:46px}
        div+div{text-align:right;font-variant-numeric:tabular-nums}
        span{display:block;font-size:21px;margin:8px 0 0 1px;font-weight:510;line-height:1.12;color:#485f5c;letter-spacing:.012em}
      </style>${results.map(r=>`<figure><img src="data:image/jpeg;base64,${r.carry.toString('base64')}"/>
        <figcaption><div><b>${r.name}</b><span>${(r.length/10).toFixed(1)} cm</span></div>
        <div><strong>${Math.round(r.vol)} cm³</strong><span>${r.cal} cal</span></div></figcaption></figure>`).join('')}`);
    await sheet.evaluate(async()=>{
      await Promise.all([...document.images].map(i=>i.decode()));await document.fonts.ready;
    });
    assert(await sheet.evaluate(()=>document.body.scrollWidth<=innerWidth&&document.body.scrollHeight<=innerHeight));
    await sheet.screenshot({path:file('compare'),quality:98});
    await sheet.close();
    log('MATCH',results.map(q=>[q.name,q.aim,q.vol,q.cal]));
  }
};
