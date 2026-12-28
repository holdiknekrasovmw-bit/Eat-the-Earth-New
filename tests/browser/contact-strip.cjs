// Inspect the actual first-person stroke at a known simulation cadence.
module.exports=async({load,page,ev,width,height,data,log,logJSON,write,file,assert,flags})=>{
  await load(true);
  await page.keyboard.press('m');
  await page.addStyleTag({content:'#play,#guide{display:none!important}'});
  await ev(()=>{
    const {game:g,route:r,world:w,lab:l,nav:n}=lane;
    n.dismiss();
    const original=w.orbit.remember();
    window.prime=async({id,scale=1,tilt,spot,held,second,pose,boost,aim})=>{
      while(r.score.bites)g.undo();
      await g.reset();n.dismiss();w.orbit.recall(original);
      l.frame(Math.log(scale)/Math.log(l.cap));l.stop();
      if(spot)w.orbit.locate(...spot);
      if(pose)n.setPose(pose);
      if(tilt!=null)w.orbit.look(0,w.orbit.pitch-tilt);
      const b=r.extras;
      if(!b.testGear()||!b.equip(id))throw Error('tool unavailable');
      if(boost)for(const k of ['wide','press','quick','layers','switch','stride'])for(let i=0;i<8;i++)b.take(k);
      g.ui.stats();
      for(let j=0;j<44;j++)lane.step(1/60);
      if(second){
        g.take(.5,.5,false);
        while(g.active){lane.step(1/60);while(g.active?.pending)await new Promise(f=>setTimeout(f,3))}
      }
      const h=g.pick(...aim),p=h?.point.toArray();
      if(!g.take(...aim,!!held))throw Error('Out of reach '+id);
      window.testBite=g.active;
      return {name:g.hand.fork.name,s:r.here.size,target:h?.bit?.tag?.kind||h?.cell?.key,can:g.allowed(h),point:p,normal:g.active.normal.toArray(),distance:g.active.distance,pos:lane.camera.position.toArray()};
    };
    window.phase=async({draw,step})=>{
      const b=window.testBite,h=g.hand;
      if(step){
        lane.step(1/60);
        while(g.active?.pending)await new Promise(f=>setTimeout(f,3));
      }
      if(draw){lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone()}
      return {t:b.age,c:b.chew,depth:b.depth,travel:b.travel,strain:b.strain,p:h.handle.position.toArray(),q:h.handle.quaternion.toArray(),lock:b.aim?.locked,sag:b.sag,food:h.hasFood,paid:b.paid,lip:b.firstContact,slip:b.slip,feeling:b.reaction?.force,tear:b.reaction?.torn,vol:b.event?.vol,prefit:b.prefit,faces:b.pressedFaces,rimFaces:b.rimFaces,rimTravel:b.rimTravel,catch:b.caught,dent:b.reaction?.dent,load:b.reaction?.load,relief:b.reaction?.offset,peak:b.reaction?.impact,tipFlex:b.reaction?.tipFlex,lipCover:b.inside,swallowed:b.taken,face:b.aim&&b.normal.clone().applyQuaternion(b.aim.rotation.clone().invert()).applyQuaternion(h.handle.quaternion).toArray().map(x=>+x.toFixed(3)),side:b.aim&&b.up.clone().applyQuaternion(b.aim.rotation.clone().invert()).applyQuaternion(h.handle.quaternion).toArray().map(x=>+x.toFixed(3))};
    };
  });
  const held=flags.includes('hold');
  const opt=new URLSearchParams(flags);
  const pose=opt.has('pose')?opt.get('pose').split(',').map(Number):flags.includes('tight')?[2.076,1.077,11.928,2.29,.855,11.749,59]:null;
  const ray=opt.has('aim')?opt.get('aim').split(',').map(Number):[.5,.5];
  const times=flags.includes('pressOnly')?[0,11,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,36,39,43]:[0,10,16,18,22,26,28,30,32,34,37,40,43,48,53,58,63,67,70,73,77,81,92,108].map(f=>held&&f>=58?f+29:f);
  for(const id of (data||'dessert').split(',')){
    const aim=await ev(o=>prime(o),{id,held,pose,aim:ray,boost:flags.includes('boost'),second:flags.includes('second'),scale:+opt.get('scale')||(flags.includes('terrain')?40:1)});
    log('TARGET',aim);
    const rows=[],cols=4,images=[];
    for(let i=0;i<(held?165:133);i++){
      const draw=times.includes(i);
      const step=await ev(o=>phase(o),{draw,step:!!i});
      rows.push(step);
      if(draw){
        const frame=await page.screenshot({type:'jpeg',quality:96,timeout:60000});
        write(file(id+i),frame);
        images.push({i,t:step.t,c:step.c,frame});
      }
    }
    logJSON(id,rows);
    assert(rows.at(-1).paid);
    const sheet=await page.context().browser().newPage();
    const w=354,h=Math.round(w*height/width);
    await sheet.setViewportSize({width:w*cols,height:h*(images.length/cols)});
    await sheet.setContent('<style>body{display:grid;grid-template-columns:repeat('+cols+',1fr);margin:0;color:white;font:14px Arial;background:#1d1819}figure{position:relative;margin:0}img{display:block;width:'+w+'px;height:'+h+'px;object-fit:cover}span{position:absolute;left:0;top:0;background:#141110b8;padding:3px 6px}</style>'+images.map(({i,t,c,frame})=>'<figure><img src="data:image/jpeg;base64,'+frame.toString('base64')+'"/><span>'+i+'  '+t.toFixed(2)+(c?' / '+c.toFixed(2):'')+'</span></figure>').join(''));
    await sheet.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
    await sheet.screenshot({path:file(id+'Strip'),quality:96});
    await sheet.close();
    log('STROKE',id,rows.filter(r=>r.food).length,rows.at(-1).vol);
  }
}
