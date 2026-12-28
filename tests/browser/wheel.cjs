// Probe real pointer targets, locked items and the screen edges between
// the phone, portrait, desktop and short-landscape layout breakpoints.
module.exports=async({page,load,ev,snap,wait,log,assert})=>{
  await load(false);
  const key=v=>page.keyboard.press(v);
  const click=id=>page.locator('#'+id).click({timeout:4000});
  const active=()=>ev(()=>lane.route.extras.gear.current.id);
  await key('f');
  const box=s=>page.locator(s).boundingBox();
  const centre=async s=>{const b=await box(s);return [b.x+b.width/2,b.y+b.height/2]};
  async function drag(from,to){
    await page.mouse.move(...await centre(from));
    await page.mouse.down();
    await page.mouse.move(...await centre(to),{steps:12});
    await page.mouse.up();
    await wait(150);
  }
  await drag('.forkGrid','#use-mint');assert.equal(await active(),'mint');
  await drag('#use-dessert','.forkGrid');assert.equal(await active(),'mint');
  await drag('.forkGrid','[data-tool="tide"]');assert.equal(await active(),'mint');
  assert.equal(await page.locator('#inspection h3').innerText(),'Ladle');
  await key('1');assert.equal(await active(),'dessert');
  await key('ArrowRight');await key('Enter');assert.equal(await active(),'mint');
  await key('q');assert.equal(await active(),'dessert');
  await page.mouse.move(0,0);
  await page.emulateMedia({reducedMotion:'reduce'});
  const screens=[[320,568],[320,610],[350,650],[375,810],[390,844],[460,690],[540,760],[560,841],
    [568,320],[600,340],[667,375],[680,460],[700,600],[701,550],[736,414],[768,1024],[820,600],
    [844,390],[912,580],[950,765],[1024,640],[1030,790],[1104,688],[1280,720],[1366,768],
    [1440,900],[1636,745],[1860,1120],[2560,1080]];
  const problems=[];
  for(const [width,height] of screens){
    await page.setViewportSize({width,height});
    for(const name of ['forks','upgrades','book','places','preferences']){
      const issues=await ev(async name=>{
        const $=selector=>document.querySelector(selector);
        $('#tab-'+name).click();
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const rect=node=>node.getBoundingClientRect(),missing=[];
        function check(node){
          if(!node)return;
          const b=rect(node),x=b.left+b.width/2,y=b.top+b.height/2,
            id=node.id||node.className;
          if(b.left<-.51||b.right>innerWidth+.51||b.bottom>innerHeight+.51||b.top<-.51||!b.width||!b.height)
            missing.push([id,'outside',Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]);
          if(!node.contains(document.elementFromPoint(x,y)))missing.push([id,'missed']);
        }
        for(const node of document.querySelectorAll('.sugarTabs button, #close,.benchFoot button,.utensil'))check(node);
        function cross(a,b,label){
          const u=rect($(a)),v=rect($(b));
          if(Math.min(u.right,v.right)-Math.max(u.left,v.left)>2&&Math.min(u.bottom,v.bottom)-Math.max(u.top,v.top)>2)
            missing.push([label,'overlap']);
        }
        cross('.benchHeader h2','.sugarTabs','menu');
        cross('.benchHeader span','.sugarTabs','subtitle');
        if(name==='preferences'){
          cross('.pauseOptions','.sugarTabs','settings');
          cross('.pauseOptions','.benchHeader h2','title');
          check($('#graphics'));check($('#pauseLanguage'));check($('#controls'));check($('#toggleSound'));
        }
        if(name==='forks'){
          const slots=[...document.querySelectorAll('.utensil')];
          for(const e of slots){
            const r=rect(e.querySelector('.enamel')),p=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
            if(!e.contains(p))missing.push([e.dataset.tool,'missed model']);
          }
          const plate=$('.forkGrid'),r=rect(plate);
          const edge=.68*Math.PI/slots.length;
          for(let i=0;i<slots.length;i++)for(const angle of [-edge,0,edge]){
            const a=i*Math.PI*2/slots.length+angle;
            for(const rho of [.282,.35,.46]){
              const item=document.elementFromPoint(r.left+(.5+Math.sin(a)*rho)*r.width,r.top+(.5-Math.cos(a)*rho)*r.height);
              if(!slots[i].contains(item))missing.push([i,'wedge',rho,angle]);
            }
          }
          for(const e of slots.filter(r=>r.classList.contains('pending'))){
            e.focus({preventScroll:true});
            cross('#inspection','.benchFoot','goal');
            cross('.forkGrid','#inspection','text');
            cross('.benchHeader','.forkGrid','wheel');
          }
        }
        if(name==='book'){
          const pages=$('#pages'),entry=pages.querySelector('article');
          pages.scrollTop=pages.scrollHeight;
          if(rect(pages.lastElementChild).bottom>rect(pages).bottom+2)missing.push(['last clue','unreachable']);
          pages.scrollTop=0;
          if(rect(entry).top<rect(pages).top-2)missing.push(['first clue','unreachable']);
        }
        return missing.slice(0,8);
      },name);
      if(issues.length)problems.push([width,height,name,issues]);
      if([320,700,768,1366,1440].includes(width)&&(name==='book'||name==='forks'))await snap(name+width,false,100);
    }
  }
  log('ISSUES',JSON.stringify(problems));assert.deepEqual(problems,[]);
  log('Checked',screens.length,'viewports, five destinations and',screens.length*15*9,'sector hits.');
};
