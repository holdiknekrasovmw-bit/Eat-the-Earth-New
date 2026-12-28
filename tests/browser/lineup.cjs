// Render the fifteen real utensils to a common size. Run node tools/portraits.mjs --catalog first.
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
module.exports=async({page,ev,assert,log,file,dir,width,height})=>{
  const {portraits}=await import(pathToFileURL(join(dir,'../../catalog.mjs')));
  const {tools}=await import(pathToFileURL(join(dir,'../../src/cutlery.js')));
  assert.equal(portraits.length,tools.length);
  const cards=tools.map(({length,name,slot},i)=>`<figure>
   <div class="utensil"><img alt="${name}" src="${portraits[i]}"/></div>
   <figcaption><b>${name}</b><span>${(length/10).toFixed(1)} cm</span></figcaption>
  </figure>`).join('');
  await page.setContent(`<!DOCTYPE html><style>
  *{box-sizing:border-box;margin:0}
  body{background-color:#f8f5eb;color:#1a3234;background-image:radial-gradient(ellipse at 36% 27%,#fffdf8d9 6%,#fff9ef60 48%,#ded6be60 99%);font-family:"Avenir Next","Helvetica Neue",Arial,sans-serif}
  main{height:100vh;padding:0 1.2vw 0 2.2vw;position:relative;overflow:hidden}
  main:before{position:absolute;content:'';inset:0;background:repeating-linear-gradient(9deg,#907c5905 0 .5px,transparent .5px 2px),repeating-linear-gradient(94deg,#907c5905 0 .5px,transparent .5px 2px);pointer-events:none}
  header{height:10vh;display:flex;align-items:baseline;justify-content:space-between;margin:0 2vw}
  small{color:#086575;font-weight:700;letter-spacing:.21em;font-size:1.12vw;text-transform:uppercase;line-height:1.4}
  h1{font-family:Georgia,"Times New Roman",serif;font-size:min(3.1vw,5.5vh);font-weight:500;letter-spacing:-.058em;margin:1.4vh 0;line-height:1.02}
  section{display:grid;grid-template-columns:repeat(16,1fr)}
  figure{grid-column:span 2;height:44vh;text-align:center;min-width:0}
  figure:nth-child(9){grid-column:2/span 2}
  .utensil{position:relative;height:36.3vh}
  img{height:min(35.7vh,29vw);bottom:0;position:absolute;left:50%;transform:translateX(-50%);filter:drop-shadow(0 .17vh .14vh #26201965) drop-shadow(.28vh .72vh .56vh #54402152) drop-shadow(.65vh 1.4vh 1.5vh #5743232b)}
  figcaption{padding-top:.9vh;line-height:1.25;position:relative}
  b{font-weight:640;letter-spacing:-.025em;font-size:min(1.2vw,2.26vh);white-space:nowrap}
  span{display:block;color:#4b665e;font-size:min(1.15vw,2.09vh);font-weight:500;margin-top:.47vh;letter-spacing:.01em;font-variant-numeric:tabular-nums}
  </style>
  <main><header><small>Eat the Earth</small><h1>Tools at 1×</h1></header><section>${cards}</section></main>`);
  await ev(async()=>{await Promise.all([...document.images].map(i=>i.decode()));await document.fonts.ready});
  const sizes=await ev(()=>[...document.querySelectorAll('b')].map(b=>b.getBoundingClientRect().width/b.parentElement.offsetWidth));
  assert(Math.max(...sizes)<.96);
  await page.screenshot({path:file('lineup'),quality:98});
  log('CATALOG',width,height,sizes);
};
