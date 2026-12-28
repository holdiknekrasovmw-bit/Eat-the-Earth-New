// Exercise live HUD edges at their widest, including phone landscape.
// Labels and classes are deliberately forced for this disposable test only.
const {shortcuts}=require('./tool-slots.cjs');
module.exports=async({page,ev,load,flags,snap,log,assert})=>{
  const touch=flags.includes('touch');
  if(touch)await (await page.context().newCDPSession(page)).send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const boot=load(false);
  await page.waitForFunction('document.querySelector("#opening img")?.naturalWidth>0');
  await snap('boot',false);
  await boot;
  const sizes=[[320,610],[350,710],[360,720],[390,844],[411,810],[480,685],[521,680],[545,710],[550,320],[568,320],[600,366],[665,375],[690,450],[691,600],[736,391],[768,820],[785,820],[820,960],[844,390],[930,690],[955,735],[962,620],[990,557],[1024,685],[1280,800],[1440,900],[1880,680],[2560,1440]];
  const issues=[];
  await page.keyboard.press(shortcuts.tide);
  await ev(()=>{
    lane.nav.dismiss();
    const q=id=>document.querySelector('#'+id);
    const labels={cal:'99.9Qa',scale:'3,251,084×',progress:'3,375,000×',district:'Next upgrade',count:'20/20',
      treat:'Strawberry shortcake',total:'+99.9Qa calories',action:'Every bite makes you bigger',toolGoal:'Serving tongs',toolStatus:'Ice cream scoop · 23B calories'};
    for(const [id,t] of Object.entries(labels))q(id).textContent=t;
    const style=document.createElement('style');
    style.textContent='*{animation:none!important;transition:none!important}';
    document.body.appendChild(style);
    q('choose').querySelector('b').textContent='+48';
    q('choose').classList.add('ready');
    q('stance').setAttribute('aria-pressed','true');
    q('gift').querySelector('strong').textContent='Serving tongs unlocked · Press 6';
    q('gift').querySelector('small').textContent='Grip exposed cake 32% faster. · +1 point';
  });
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    const errors=await ev(()=>{
      const q=s=>document.querySelector(s),errors=[];
      const gift=q('#gift'),shout=q('#shout');
      shout.className='present eaten';gift.className='new';
      const visible=[];
      for(const label of ['#cal','.unit']){
        if(q(label).getBoundingClientRect().right>q('#height').getBoundingClientRect().left)
          errors.push([label,'overlaps size']);
      }
      for(const s of ['.instrument','.utilities','#gift','#utensils','.shortcuts','#stance','#shout','#reticle']){
        const el=q(s),a=el.getBoundingClientRect();
        if(!a.width||!a.height||getComputedStyle(el).visibility==='hidden')continue;
        // Ignore the soft shadow extending outside the caption.
        if(a.left<-.5||a.right>innerWidth+.5||a.top<0||a.bottom>innerHeight+.5||
           (s!=='#shout'&&el.scrollWidth>el.clientWidth+1))
          errors.push([s,'overflow',Math.round(a.left),Math.round(a.right),el.scrollWidth-el.clientWidth]);
        for(const [n,b] of visible){
          const x=Math.min(a.right,b.right)-Math.max(a.left,b.left),y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
          if(x>1&&y>1)errors.push([n,s,Math.round(x),Math.round(y)]);
        }
        visible.push([s,a]);
      }
      return errors;
    });
    if(errors.length)issues.push([width,height,errors]);
    if([320,568,691,962,1440].includes(width))await snap('busy'+width,true,60);
  }
  log('ISSUES',JSON.stringify(issues));
  assert.deepEqual(issues,[]);
};

