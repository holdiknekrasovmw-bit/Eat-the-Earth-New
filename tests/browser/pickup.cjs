// Test between the sampled poses. The measured support is the actual
// upper surface of the current casting in the current hand frame.
module.exports=async({load,page,ev,data,flags,log,logJSON,assert})=>{
  await load(true);await page.keyboard.press('m');
  const hold=flags.includes('hold'),boost=flags.includes('boost'),check=flags.includes('validated');
  await ev(()=>{
    const {game:g,world:w,route:r,nav:n,lab:l,camera:c}=lane;
    const h=g.hand,original=w.orbit.remember();
    n.dismiss();
    window.runPickup=async({size,id,hold,boost,dt,wall,turn,draw})=>{
      while(r.score.bites)g.undo();
      await g.reset();n.dismiss();w.orbit.recall(original);
      l.frame(Math.log(size)/Math.log(l.cap));l.stop();
      if(size===350){if(!n.kneeling)n.crouch();w.orbit.look(0,w.orbit.pitch+1.14)}
      if(wall)n.setPose([19.41,1.42,19.60,19.37,1.31,19.93,57]);
      const b=r.extras;
      if(!b.testGear()||!b.equip(id))throw Error('gear');
      if(boost)for(const id of ['wide','press','quick','layers','switch','stride'])for(let i=0;i<8;i++)b.take(id);
      g.ui.stats();
      for(let i=0;i<44;i++)lane.step(1/60);
      const pt=c.position.clone(),rows=[];
      const aim=g.pick(.5,.5);
      if(!g.take(.5,.5,hold))throw Error('missing target '+id+' '+size);
      const a=g.active,js=h.joints,rot=h.handle.quaternion.clone(),prev=h.handle.position.clone();
      let frame=0;
      for(let f=0;g.active&&f<360;f++){
        if(turn&&a.aim&&a.age<.8)w.orbit.look(.074,.002);
        lane.step(dt);while(g.active?.pending)await new Promise(f=>setTimeout(f,3));
        if(draw&&a.age<.59){
          const p=c.position.clone(),q=c.quaternion.clone();
          lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
          if(!c.position.equals(p)||!c.quaternion.equals(q))throw Error('altered view');
        }
        h.handle.updateWorldMatrix(true,true);
        const s=js.shoulder,e=js.elbow,v=js.wrist;
        const rate=h.handle.position.distanceTo(prev)/dt,angle=rot.angleTo(h.handle.quaternion)/dt;
        prev.copy(h.handle.position);rot.copy(h.handle.quaternion);
        const t=a.age-a.sliceTime,j=a.reaction;
        const row={t:+t.toFixed(4),dt,rate,angle,upper:e.distanceTo(s),lower:e.distanceTo(v),
          wrist:s.distanceTo(v),pressure:j.force,flex:j.tipFlex,depth:a.depth,elastic:j.offset,load:j.load,tear:j.torn,
          food:h.hasFood,lock:a.aim?.locked.filter(Boolean).length||0,dent:j.dent,marks:a.pressedFaces||0};
        rows.push(row);
        if(!h.hasFood||!a.cradle?.top||a.chew>.1||t>.61)continue;
        const top=a.cradle.top;
        const m=h.handle.matrixWorld.clone().invert(),p=c.position.clone(),trans=m.clone();
        let gap=1e3,highest=-1e3,close=1e3,touch=0,n=0,below=0;
        for(const mesh of a.bit.root.children){
          trans.multiplyMatrices(m,mesh.matrixWorld);
          const pos=mesh.geometry.attributes.position;
          for(let i=0;i<pos.count;i++){
            p.fromBufferAttribute(pos,i).applyMatrix4(trans);
            const surface=top(p.x,p.y,true);
            if(surface<-.35)continue;
            const g=(p.z-surface)*1000;
            n++;close=Math.min(close,Math.abs(g));gap=Math.min(gap,g);
            if(Math.abs(g)<1.8)touch++;
            if(g< -1.8)below++;
            highest=Math.max(highest,g);
          }
        }
        // A huge globe triangle can cross a narrow knife with all its
        // vertices outside the blade. In that case check points on the
        // steel against face interiors, barycentrically in tool space.
        if(gap>2||highest< -2){
          const q=p.clone(),v=p.clone();
          for(const mesh of a.bit.root.children){
            trans.multiplyMatrices(m,mesh.matrixWorld);
            const pos=mesh.geometry.attributes.position,ix=mesh.geometry.index.array;
            for(let i=0;i<ix.length;i+=3){
              p.fromBufferAttribute(pos,ix[i]).applyMatrix4(trans);
              q.fromBufferAttribute(pos,ix[i+1]).applyMatrix4(trans).sub(p);
              v.fromBufferAttribute(pos,ix[i+2]).applyMatrix4(trans).sub(p);
              const area=q.x*v.y-q.y*v.x;
              if(Math.abs(area)<1e-13)continue;
              if(Math.abs(p.x)>.118+Math.abs(q.x)+Math.abs(v.x)||Math.abs(p.y)>.204+Math.abs(q.y)+Math.abs(v.y))continue;
              for(const path of h.tracks)for(const point of path){
                const x=point.x-p.x,y=point.y-p.y,dx=(x*v.y-y*v.x)/area,dy=(q.x*y-q.y*x)/area;
                if(dx<0||dy<0||dx+dy>1)continue;
                const surface=top(point.x,point.y,true);
                if(surface<-.35)continue;
                const depth=(p.z+q.z*dx+v.z*dy-surface)*1000;
                gap=Math.min(gap,depth);highest=Math.max(highest,depth);close=Math.min(close,Math.abs(depth));n++;
                if(Math.abs(depth)<1.8)touch++;
                if(depth< -1.8)below++;
              }
            }
          }
          row.triangleCheck=true;
        }
        Object.assign(row,{gap,highest,close,touch,n,below});
      }
      return {rows,kind:a.sourceTag?.kind,key:a.bit.key,paid:a.paid,vol:a.event?.vol,frames:rows.length,active:!!g.active,n:r.score.bites,close:a.firstContact,broken:a.reaction?.tearAge,slip:a.slip};
    };
  });
  const {ids}=require('./tool-slots.cjs');
  const all=[],bad=[];
  for(const size of data?data.split(',').map(Number):[1,0,61,1300,1020000])for(const id of ids){
    const dt=flags.includes('slowFrames')?.05:1/60;
    const result=await ev(o=>runPickup(o),{size:size||1,id,hold,boost,dt,wall:!size,turn:flags.includes('turn'),draw:flags.includes('render')});
    const {rows,vol,close,frames,n,active,paid,broken,slip}=result;
    all.push({id,size,hold,boost,...result});
    const plate=rows.filter(q=>q.n!=null),settled=plate.filter(q=>q.t>.264);
    const max=(key,from=rows)=>from.length?Math.max(...from.map(r=>r[key]??0)):0;
    const min=(key,from=rows)=>from.length?Math.min(...from.map(r=>r[key]??0)):0;
    const peak=Math.max(max('gap',plate),-min('highest',plate)),last=max('gap',settled),lift=rows.filter(r=>r.food);
    const summary=[id,size,+(1000*max('flex')).toFixed(2),+(1000*max('dent')).toFixed(1),+max('angle').toFixed(2),+max('rate').toFixed(2),+max('wrist').toFixed(4),+peak.toFixed(2),+last.toFixed(2),min('lock',lift),max('marks')];
    log('PICKUP',...summary);
    if(!paid||n!==1||active||!close||!lift.length||min('lock',lift)<1)bad.push(['miss',...summary]);
    if(max('wrist')>.424001||rows.some(r=>Math.abs(r.upper-.312)>.00002||Math.abs(r.lower-.269)>.00002))bad.push(['bones',...summary]);
    if(check&&peak>2)bad.push(['seat',...summary]);
    if(check&&flags.includes('render')&&!max('marks'))bad.push(['no pressure mark',...summary]);
    if(check&&settled.some(r=>r.close>=2||r.below))bad.push(['settle',...summary]);
  }
  logJSON('pickup',all);
  assert.deepEqual(bad,[]);
}
