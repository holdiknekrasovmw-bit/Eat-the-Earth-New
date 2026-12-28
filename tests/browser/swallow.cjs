// Follow the vertices of the real bite through the fork, the rim of
// the lips and the empty return. No snapshots or substitutions of food.
module.exports=async({load,page,ev,data,flags,log,logJSON,assert})=>{
  await load(true);await page.keyboard.press('m');
  const hold=flags.includes('hold'),boost=flags.includes('boost'),check=flags.includes('validated');
  await ev(()=>{
    const {game:g,world:w,route:r,nav:n,lab:l,camera:c}=lane;
    const h=g.hand,original=w.orbit.remember();
    n.dismiss();
    window.runBite=async({size,id,hold,boost,dt})=>{
      while(r.score.bites)g.undo();
      await g.reset();n.dismiss();w.orbit.recall(original);
      l.frame(Math.log(size)/Math.log(l.cap));l.stop();
      const b=r.extras;
      if(!b.testGear()||!b.equip(id))throw Error('Gear');
      if(boost)for(const id of ['wide','press','quick','layers','switch','stride'])for(let i=0;i<8;i++)b.take(id);
      g.ui.stats();
      for(let i=0;i<44;i++)lane.step(1/60);
      const pt=c.position.clone(),min=c.position.clone(),max=c.position.clone(),rows=[];
      const aim=g.pick(.5,.5);
      if(!g.take(.5,.5,hold))throw Error('Missing target '+id+' '+size);
      const a=g.active;
      for(let f=0;g.active&&f<400;f++){
        lane.step(dt);while(g.active?.pending)await new Promise(f=>setTimeout(f,3));
        if(!h.hasFood)continue;
        h.handle.updateWorldMatrix(true,true);
        const vert=Math.tan(h.camera.fov*Math.PI/360),wide=vert*h.camera.aspect;
        min.setScalar(10);max.setScalar(-10);
        let count=0,shown=0,nearest=-100,height=-9,lower=9,left=9,right=-9;
        for(const m of a.bit.root.children){
          const p=m.geometry.attributes.position;
          for(let i=0;i<p.count;i++){
            pt.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
            count++;
            if(!Number.isFinite(pt.x+pt.y+pt.z))throw Error('Non-finite vertex');
            min.min(pt);max.max(pt);
            if(pt.z>=-h.camera.near)continue;
            const u=pt.x/(-pt.z*wide),v=pt.y/(-pt.z*vert);
            if(v>=-1&&v<=1&&u>=-1&&u<=1){
              shown++;nearest=Math.max(nearest,pt.z);
              height=Math.max(height,v);lower=Math.min(lower,v);left=Math.min(left,u);right=Math.max(right,u);
            }
          }
        }
        const mm=v=>v.toArray().map(a=>Math.round(a*1000));
        const r=a.reaction;
        rows.push({f,t:+a.age.toFixed(4),s:+a.chew.toFixed(4),count,shown,h:+height.toFixed(2),near:Math.round(nearest*1000),area:shown?+((height-lower)*(right-left)*.25).toFixed(3):0,lock:a.aim.locked.filter(Boolean).length,min:mm(min),max:mm(max),p:mm(h.handle.position),first:a.firstContact,at:!!a.atMouth,slip:a.slip||0,dent:r?.dent,give:r?.offset,tear:r?.torn,strain:a.strain,grip:a.prefit,swallowed:a.taken,gate:a.mouthPressure});
      }
      return {rows,kind:a.sourceTag?.kind,key:a.bit.key,paid:a.paid,vol:a.event?.vol,frames:rows.length,active:!!g.active,n:r.score.bites,close:a.firstContact,broken:a.reaction?.tearAge,slip:a.slip};
    };
  });
  const {ids}=require('./tool-slots.cjs');
  const all=[],failures=[];
  for(const size of data?data.split(',').map(Number):[1,61,1300,1020000])for(const id of ids){
    const dt=flags.includes('slowFrames')?.05:1/60;
    const result=await ev(o=>runBite(o),{size,id,hold,boost,dt});
    const {rows,vol,close,frames,n,active,paid,broken,slip}=result;
    all.push({id,size,hold,boost,...result});
    const below=rows.findLast(r=>r.shown),end=rows.at(-1),lift=rows.filter(r=>r.s===0&&r.t>=.8);
    const max=(key,from=rows)=>Math.max(...from.map(r=>r[key]||0));
    const area=max('area'),nearest=max('near');
    log('BITE',id,size,n,frames,Math.round(vol||0),+(broken||0).toFixed(3),+(close||0).toFixed(3),below?.s,area,nearest,end?.shown,end?.swallowed);
    if(!paid||n!==1||active||!close||!rows.length||!rows.every(r=>r.lock>0)||!lift.length)failures.push([id,size,'missing']);
    if(check){
      if(end?.shown||!end?.at||!slip||!end?.swallowed)failures.push([id,size,'mouth']);
      if(!below||below.s>=.491||nearest> -25||area>.81)failures.push([id,size,'bounds',below?.s,nearest,area]);
      if(!broken||!rows.every((r,i)=>!i||r.tear>=rows[i-1].tear-1e-5))failures.push([id,size,'separation']);
    }
  }
  logJSON('swallow',all);
  assert.deepEqual(failures,[]);
}
