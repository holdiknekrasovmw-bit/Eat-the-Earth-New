module.exports=async({page,assert,load,snap,ev,log,wait,width,height})=>{
  await load(true);
  await page.keyboard.press('m');
  const click=s=>page.locator('#'+s).click({timeout:2500});
  await click('playHere');await page.keyboard.press('u');await click('tryTools');
  for(const key of ['wide','quick','switch','layers','press','stride'])await click(key+'-add');
  const found=[];
  const screens=[[320,610],[350,690],[370,810],[390,844],[460,800],[500,760],[600,350],[667,375],[700,380],[701,550],[740,620],[768,921],[820,670],[872,910],[881,755],[914,756],[960,540],[985,556],[1024,640],[1104,690],[1280,720],[width,height]];
  for(const [w,h] of screens){
    await page.setViewportSize({width:w,height:h});
    const show=[320,390,667,701,768,881,1024,1104,width].includes(w);
    for(const tab of ['upgrades','forks']){
      await click('tab-'+tab);await wait(95);
      const m=await ev(()=>{
        const paper=document.getElementById('contents');
        const errors=[],op=paper.getBoundingClientRect();
        for(const node of paper.querySelectorAll('*:not(svg *)')){
          if(!node.offsetWidth)continue;
          const r=node.getBoundingClientRect();
          if((r.left<op.left-2||r.right>op.right+2)&&node!==paper.firstElementChild)
            errors.push([node.id||node.className,Math.round(r.left),Math.round(r.right)]);
          if(node.scrollWidth>node.clientWidth+2&&node.className!=='study')errors.push([node.id||node.className,'overflow',node.scrollWidth-node.clientWidth]);
        }
        return {x:paper.scrollWidth-paper.clientWidth,y:paper.scrollHeight-paper.clientHeight,items:errors.slice(0,9)};
      });
      if(m.x>0||m.items.length||m.y>1&&(w>=1000&&h>540||tab==='upgrades'&&h<=540))found.push([w,h,tab,m]);
      log(w,h,tab,JSON.stringify(m));
      if(show)await snap(tab+w);
    }
  }
  log('ISSUES',JSON.stringify(found));assert.deepEqual(found,[]);
};
