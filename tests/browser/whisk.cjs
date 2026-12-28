// The 350x unupgraded cut hits a small treetop above a much larger
// portion of town. A successful grip alone used to pass with one fleck.
// Render twice at the same instant and check how much cake can actually
// be seen between the wires, even if all the lift flags are true.
module.exports=async({load,page,ev,log,assert,width,height,snap})=>{
  await load(true,false,'&preview');
  await page.keyboard.press('m');
  await ev(()=>{
    const {route:r,nav:n,game:g,world:w,lab:l,renderer}=lane,o=w.orbit;
    n.dismiss();l.stop();
    const start=o.remember();
    window.whiskSteps=async count=>{
      for(let i=0;i<count;i++){
        lane.step(1/60);
        while(g.active?.pending)await new Promise(f=>setTimeout(f,3));
      }
    };
    window.whiskTake=async({size,boost,hold})=>{
      while(r.score.bites)g.undo();
      await g.reset();n.dismiss();o.recall(start);
      l.frame(Math.log(size)/Math.log(l.cap));l.stop();
      if(size>1){
        if(!n.kneeling)n.crouch();
        o.look(0,o.pitch+1.14);
      }
      if(!r.extras.testGear()||!r.extras.equip('whisk'))throw Error('Missing whisk');
      if(boost)for(const id of ['wide','press','quick','layers','switch','stride']){
        for(let i=0;i<8;i++)r.extras.take(id);
      }
      g.ui.stats();await whiskSteps(76);
      if(!g.take(.5,.5,hold))throw Error('Missed whisk target');
      await whiskSteps(boost?48:hold?62:49);
      return [g.hand.hasFood,g.active?.bit?.volume,g.active?.chew];
    };
    window.whiskDraw=async show=>{
      const h=g.hand,f=h.fork,c=h.camera;
      g.active.bit.root.visible=show;
      lane.draw();await renderer.backend.device?.queue?.onSubmittedWorkDone();
      c.updateMatrixWorld(true);h.handle.updateWorldMatrix(true,true);
      const center=f.position.clone();
      center.y+=f.extension-.052;
      center.applyMatrix4(h.handle.matrixWorld).applyMatrix4(c.matrixWorldInverse);
      const radius=.046*c.projectionMatrix.elements[5]/(-2*center.z);
      center.applyMatrix4(c.projectionMatrix);
      return [(1+center.x)/2,(1-center.y)/2,radius];
    };
  });
  for(const [size,boost,hold] of [[350,false,true],[350,true,true],[61,false,false],[90,false,true],[204,false,true],[450,true,true],[1,false,true],[1020000,false,true]]){
    const [loaded,volume,chew]=await ev(o=>whiskTake(o),{size,boost,hold});
    assert(loaded&&volume>0&&chew===0,'expected a substantial cut before delivery at '+size+' '+JSON.stringify([loaded,volume,chew]));
    assert(await ev(()=>{
      const g=lane.game,c=g.hand.fork.getObjectByName('Frosting on the Whisk');
      return c?.visible&&c.material.recipe===g.active.bit.key&&c.geometry.hasAttribute('cakeRest');
    }),'Whisk must carry sponge and matching frosting at '+size);
    const [x,y,r]=await ev(()=>whiskDraw(true));
    const radius=Math.round(height*r);
    const clip={x:Math.round(width*x)-radius,y:Math.round(height*y)-radius,width:2*radius,height:2*radius};
    const capture=async()=>(await page.screenshot({type:'png',clip})).toString('base64');
    const shown=await capture();
    await snap('whisk-'+size+(boost?'-max':''),false);
    await ev(()=>whiskDraw(false));
    const hidden=await capture();
    const visible=await ev(async([a,b])=>{
      async function pixels(encoded){
        const raw=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
        const image=await createImageBitmap(new Blob([raw],{type:'image/png'}));
        const ctx=new OffscreenCanvas(image.width,image.height).getContext('2d');
        ctx.drawImage(image,0,0);
        const data=ctx.getImageData(0,0,image.width,image.height).data;
        image.close();
        return data;
      }
      const p=await pixels(a),q=await pixels(b);
      let changed=0;
      for(let i=0;i<p.length;i+=4)if(Math.abs(p[i]-q[i])+Math.abs(p[i+1]-q[i+1])+Math.abs(p[i+2]-q[i+2])>60)changed++;
      return changed/(p.length/4);
    },[shown,hidden]);
    log('Whisk',size,{boost,hold,clip,visible,volume});
    assert(visible>.1,'whisk looks empty at '+size+'x, visible fraction '+visible);
    assert.equal(await ev(async()=>{
      lane.game.active.bit.root.visible=true;
      await whiskSteps(158);
      if(lane.game.hand.fork.getObjectByName('Frosting on the Whisk').visible)throw Error('Whisk still coated');
      return lane.route.score.bites;
    }),1);
  }
};
