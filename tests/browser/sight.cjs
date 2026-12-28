// Project the resting utensil through the live hand lens. With any
// normal aspect ratio, a wide head must leave the aiming dot visible.
const {ids}=require('./tool-slots.cjs');
module.exports=async({page,ev,assert,load,snap,log,logJSON,width,height,wait,flags})=>{
  await load(true);
  await page.keyboard.press('m');
  await page.locator('#allTools').click();
  await page.locator('#resumeBites').click();
  await ev(ids=>{
    const {game:g,route:r,lab:l,nav:n}=lane;
    const h=g.hand,f=h.fork,c=h.camera,p=f.position.clone();
    n.dismiss();
    window.select=(size,slot)=>{
      if(size)l.frame(Math.log(Math.min(l.cap,size))/Math.log(l.cap));
      const id=ids[slot-1];
      if(!r.extras.equip(id))throw Error('locked tool '+slot);
      for(let j=0;j<28;j++)lane.step(.025);
      if(f.item.id!==id)throw Error('missed switch '+f.item.id+' '+id);
      const bounds={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,dot:Infinity};
      c.updateMatrixWorld(true);h.handle.updateWorldMatrix(true,true);
      for(const obj of f.children){
        if(!obj.visible)continue;
        const v=obj.geometry.attributes.position;
        for(let i=0;i<v.count;i++){
          p.fromBufferAttribute(v,i).applyMatrix4(obj.matrixWorld);
          if(p.z>=-c.near)continue;
          p.project(c);
          bounds.x0=Math.min(bounds.x0,p.x);
          bounds.x1=Math.max(bounds.x1,p.x);
          bounds.y0=Math.min(bounds.y0,p.y);
          bounds.y1=Math.max(bounds.y1,p.y);
          bounds.dot=Math.min(bounds.dot,Math.hypot(p.x*c.aspect,p.y));
        }
      }
      const {wrist:w,elbow:e,shoulder:s}=h.joints;
      return {id,slot,s:r.absolute,bounds,arm:[w.distanceTo(e),e.distanceTo(s)]};
    };
  },ids);
  const data=[],bad=[];
  for(const [w,h] of [[width,height],[1280,720],[1152,480],[850,740],[768,1024],[390,844],[320,700],[667,375]]){
    await page.setViewportSize({width:w,height:h});
    await wait(90);
    for(const size of [1,21,1000,1e7]){
      const row=[];
      for(let i=1;i<=ids.length;i++){
        const result=await ev(([s,i])=>select(s,i),[i===1?size:0,i]);
        row.push(result);
        const {x0,x1,y0,y1,dot}=result.bounds;
        if(dot<.05||x0>.91||x1<-.91||y1<-.87||y0>.87||!Number.isFinite(dot))bad.push({w,h,...result});
        if(['ember','dessert'].includes(result.id)&&[width,390,850].includes(w)&&[1,1e7].includes(size))await snap(w+'_'+size+'_'+i);
      }
      log('CLEARANCE',w,size,row.map(({bounds:{dot}})=>dot.toFixed(3)).join(' '));
      data.push({w,h,size,row});
      await page.keyboard.press('f');await wait(140);
      const lengths=await ev(()=>[...document.querySelectorAll('.utensil')].map(row=>{
        (row.querySelector('button')||row).focus({preventScroll:true});
        const n=document.querySelector('#inspection .toolLength');
        return [n.textContent,n.scrollWidth-n.clientWidth];
      }));
      const units=lengths.map(e=>e[0]);
      assert.equal(units.length,ids.length);
      // The pizza cutter matches the spatula's length, and the gold fork matches the shovel.
      assert.equal(new Set(units).size,ids.length-2);
      assert.equal(units[ids.indexOf('pizza')],units[ids.indexOf('scoop')]);
      assert.equal(units[ids.indexOf('golden')],units[ids.indexOf('ember')]);
      if(lengths.some(t=>t[1]>1))bad.push({w,h,size,lengths});
      if([width,390].includes(w)&&[1,1e7].includes(size))await snap('menu'+w+'_'+size);
      await page.keyboard.press('Escape');
    }
  }
  logJSON('sight',data);log('ISSUES',bad.length,JSON.stringify(bad.slice(0,4)));assert.deepEqual(bad,[]);
};
