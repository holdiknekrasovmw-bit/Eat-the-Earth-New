// Record a continuous first-person take, from one headlight bite to the next.
// All actions go through the normal pointer listeners and upgrade buttons.
// Browser screenshots omit the OS cursor, so draw its position over the menu.
module.exports=async({page,ev,load,assert,write,file,width,height,flags,log})=>{
  const record=flags.includes('record'),fps=30,frames=450;
  const sound=record&&flags.includes('audio')?file('turn','wav'):null;
  const mix=sound?await require('./offline.cjs')(page,frames/fps):null;
  await load(false);
  if(!sound)await page.keyboard.press('m');
  const clip=record?await require('./encoder.cjs')(page,width,height,fps):null;
  await ev(()=>{
    const {nav:n,game:g,camera:c,world:w,route:r,renderer}=lane;
    n.dismiss();
    for(let i=0;i<36;i++)lane.step(1/60);
    const by=id=>document.getElementById(id),canvas=renderer.domElement;
    const marker=document.createElement('div');marker.setAttribute('aria-hidden','true');
    marker.style.cssText='display:none;pointer-events:none;position:fixed;z-index:500;left:0;top:0;transform-origin:0 0;filter:drop-shadow(1px 2px 1px #29191f61)';
    marker.innerHTML='<svg viewBox="0 0 30 36" width="31" height="38" fill="#fffef4" stroke="#1b4141" stroke-width="2.4" stroke-linejoin="round"><path d="M2 2L26 19L16 20L21 31L14 34L9 22L2 29Z"/></svg>';
    by('dialog').appendChild(marker);
    const fade=(a,b,i)=>{
      const x=Math.max(0,Math.min(1,(i-a)/(b-a)));return x*x*(3-2*x);
    };
    let x=innerWidth*.60,y=innerHeight*.5;
    const pointer=t=>canvas.dispatchEvent(new PointerEvent('pointer'+t,{pointerType:'mouse',pointerId:8,
      clientX:x,clientY:y,button:0,buttons:t==='down'?1:0,bubbles:true}));
    const move=(dx,dy)=>{x+=dx;y+=dy;pointer('move')};
    const tap=()=>{pointer('down');pointer('up')};
    const origin=c.quaternion.clone(),starts=new WeakMap();
    const start=[innerWidth*.47,innerHeight*.55];
    const path=[
      [125,155,'wide-pin',-25],[180,207,'tab-forks',-32],
      [235,264,'use-mint',12],[289,319,'resumeBites',-64]
    ];
    window.menuCursor=i=>{
      if(!g.ui.open)return;
      let from=start,to=start;
      for(const [a,b,id,arc] of path){
        const q=by(id);
        if(q){
          const box=q.getBoundingClientRect();to=[box.x+box.width*.5,box.y+box.height*.5];
        }
        if(i<a)break;
        if(i<=b){
          const p=fade(a,b,i);
          from=[from[0]+(to[0]-from[0])*p,from[1]+(to[1]-from[1])*p+arc*Math.sin(Math.PI*p)];
          break;
        }
        from=to;
      }
      const press=path.find(([,t])=>i>=t&&i<t+3),show=i>=121;
      marker.style.display=show?'block':'none';
      marker.style.transform='translate('+(from[0]-2)+'px,'+(from[1]-2)+'px) scale('+(press ? .9 : 1)+')';
      if(show)return [...from,!!press,path.some(([,t])=>i===t+3)];
    };
    window.lookFrame=async([i,render])=>{
      window.soundTime=i/30;
      if(i===18)pointer('down');
      if(i===59)pointer('up');
      if(i===374)tap();
      const sweep=(a,b)=>fade(a,b,i)-fade(a,b,i-1);
      // Turn toward the street during lift and return to a nearby cut.
      if(i>=33&&i<=64||i>=389&&i<=414){
        const delta=sweep(33,64)+.55*sweep(389,414);
        if(delta&&!g.active?.aim)throw Error('lift has not started');
        move(-408*delta,-166*delta);
      }
      if(i===326){x=innerWidth*.5;y=innerHeight*.5}
      if(i===327||i===369){
        canvas.dispatchEvent(new PointerEvent(i===327?'pointerdown':'pointerup',{pointerType:'mouse',pointerId:3,button:2,
          clientX:x,clientY:y,buttons:i===327?2:0,bubbles:true}));
      }
      if(i>327&&i<369)move(395*sweep(329,367),170*sweep(329,367));
      if(i===333&&g.ui.open)throw Error('failed to close menu');
      for(let j=0;j<2;j++){
        window.soundTime=i/30+j/60;
        lane.step(1/60);
        while(g.active?.pending)await new Promise(yes=>setTimeout(yes,3));
      }
      // Keep the browser's own transitions in sync with simulation time.
      for(const a of document.getAnimations()){
        if(!starts.has(a)){starts.set(a,i);a.pause()}
        const t=(i-starts.get(a))*1000/30;
        if(t<a.effect.getComputedTiming().endTime)a.currentTime=t;
        else if(a.playState!=='finished')a.finish();
      }
      if(render&&!g.ui.open){lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone()}
      return {i,sight:c.quaternion.angleTo(origin),armed:!!g.active,held:!!g.active?.aim,paid:!!g.active?.paid,
        count:r.score.bites,cal:r.score.cal,points:r.extras.available,picks:[...r.here.picks],
        menu:g.ui.open,tool:r.extras.gear.current.id,near:g.allowed(g.pick(.5,.5))};
    };
  });
  const snaps={6:'open',29:'cut',43:'release',50:'look',56:'carry',75:'score',100:'street',122:'body',
    147:'jaw',176:'spent',201:'move',225:'tools',285:'knife',326:'resume',371:'next',411:'second',447:'done'};
  let result;
  for(let i=0;i<frames;i++){
    if(i===110)await page.keyboard.press('u');
    if(i>=110&&i<=323){
      const loc=await ev(i=>menuCursor(i),i);
      if(loc){
        await page.mouse.move(loc[0],loc[1]);
        if(loc[2]&&[155,207,264,319].includes(i))await page.mouse.down();
        if(loc[3])await page.mouse.up();
      }
    }
    const name=snaps[i];
    result=await ev(opt=>lookFrame(opt),[i,!!name||record]);
    if(name){
      log('FRAME',name,JSON.stringify(result));
      if(i===56)assert(result.held&&!result.paid&&result.sight>.73);
      if(i===100)assert(result.count===1&&result.points===1);
      if(i===176)assert.deepEqual(result.picks,['wide']);
      if(i===225)assert(result.points===0&&result.tool==='dessert');
      if(i===285)assert.deepEqual(result.picks,['wide']);
      if(i>=285)assert.equal(result.tool,'mint');
    }
    if(!name&&!record)continue;
    const shot=await page.screenshot({type:'jpeg',quality:96,timeout:40000});
    if(name)write(file(name),shot);
    if(record)await clip.frame(shot);
  }
  assert.equal(result.count,2);assert(!result.armed&&!result.menu);
  if(mix){
    const {peak,bins}=await mix(sound);
    assert(peak<.998&&peak>.05);
    for(const t of [18,374]){
      const i=Math.floor(t*20/fps);
      assert(Math.max(...bins.slice(i+3,i+14))>.001);
    }
    log('MIX',peak,'peak');
  }
  if(record)log('CLIP',await clip.finish(file('look','mp4'),sound));
};
