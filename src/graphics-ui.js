import {icon,button} from './interface.js';
import {presets,graphicsPreset,saveGraphics,pixelRatio} from './graphics.js';

let wanted=false;
export function graphicsButton(id){
  const control=document.createElement('button');
  control.type='button';
  control.id=id;
  control.setAttribute('aria-label','Graphics');
  control.setAttribute('aria-haspopup','dialog');
  control.setAttribute('aria-controls','graphicsPanel');
  control.title='Graphics';
  control.innerHTML=icon('settings')+(id==='graphics'?'<span>Graphics</span>':'');
  // The panel lists what this GPU supports. If it isn't known yet, open
  // the panel as soon as it is.
  control.addEventListener('click',()=>{
    const panel=document.getElementById('graphicsPanel');
    if(panel)panel.showModal();else wanted=true;
  });
  return control;
}

// Native radio groups, checkboxes and a modal dialog handle arrow keys,
// focus containment, returning to the invoking button, and Escape.
function row(key,label,entries,detail=''){
  const radios=entries.map(value=>`<label>
    <input type="radio" name="${key}" value="${value}">
    <span>${value}${key==='scale'?'%':''}</span></label>`).join('');
  return `<div class="graphicsRow" role="group" aria-labelledby="gfx-${key}">
    <div><b id="gfx-${key}">${label}</b>${detail}</div>
    <div class="graphicsChoices">${radios}</div></div>`;
}
function toggle(key,label){
  return `<label class="graphicsRow"><b id="gfx-${key}">${label}</b>
    <input type="checkbox" name="${key}" role="switch" aria-labelledby="gfx-${key}">
    <span class="graphicsSwitch" aria-hidden="true"><span>Off</span><span>On</span><i></i></span>
  </label>`;
}

export function mountGraphics(current,features,gpu,apply){
  const panel=document.createElement('dialog');
  panel.id='graphicsPanel';
  panel.setAttribute('aria-labelledby','graphicsTitle');
  panel.innerHTML=`<header><h2 id="graphicsTitle">Graphics</h2>
      <small>${gpu?'WebGPU':'WebGL2'}</small>
      ${button('graphicsClose','Close',icon('x'))}</header>
    <div class="graphicsBody">
      ${row('preset','Preset',['Auto',...Object.keys(presets)],'<small id="graphicsCustom" hidden>Custom</small>')}
      ${row('scale','Render scale',[70,85,100],'<small id="graphicsSize"></small>')}
      ${row('shadows','Shadows',['Low','Medium','High'])}
      ${features.temporal?toggle('temporal','Temporal anti-aliasing'):''}
      ${features.ambient?toggle('ambient','Contact shadows'):''}
      ${features.glow?toggle('glow','Bloom'):''}
    </div>
    <p role="status" id="graphicsWarning" hidden>Settings will only last in this tab.</p>
    <footer>
      ${button('graphicsReset','Restore defaults',icon('again')+'<span>Restore defaults</span>')}
      <button type="button" id="graphicsCancel">Cancel</button>
      <button type="button" id="graphicsApply">${icon('tick')}<span>Apply</span></button>
    </footer>`;
  const find=id=>panel.querySelector('#graphics'+id);
  const inputs=panel.querySelectorAll('input');
  let draft,sessionOnly=false;
  function dimensions(){
    const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
    const ratio=pixelRatio(w,h,devicePixelRatio,features.maxPixels,draft.scale,draft.auto?features.leastPixels:0);
    const native=pixelRatio(w,h,devicePixelRatio,features.maxPixels,100);
    const percent=draft.auto?Math.round(100*ratio/native)+'% · ':'';
    find('Size').textContent=percent+Math.floor(w*ratio)+' × '+Math.floor(h*ratio);
  }
  function sync(){
    const preset=draft.auto?'Auto':graphicsPreset(draft,features);
    for(const input of inputs){
      const value=input.name==='preset'?preset:draft[input.name];
      input.checked=input.type==='checkbox'?value:input.value===String(value);
    }
    find('Custom').hidden=preset!=='Custom';
    dimensions();
    find('Cancel').textContent=sessionOnly?'Close':'Cancel';
    find('Warning').hidden=!sessionOnly;
    find('Apply').disabled=sessionOnly&&Object.keys({...current,...draft}).every(k=>current[k]===draft[k]);
  }
  const automatic=()=>({...features.automatic(),auto:true});
  function reset(){
    draft={...current};
    panel.querySelector('.graphicsBody').scrollTop=0;
    sync();
  }
  panel.addEventListener('change',({target})=>{
    if(target.name==='preset')draft=target.value==='Auto'?automatic():{...presets[target.value],auto:false};
    else{
      // Start from what is on screen. Automatic steps can lie between
      // the choices offered here.
      if(draft.auto)Object.assign(draft,{auto:false,scale:[70,85,100].find(n=>n>=draft.scale)});
      draft[target.name]=target.type==='checkbox'?target.checked:target.name==='scale'?Number(target.value):target.value;
    }
    sync();
  });
  // Game shortcuts listen on window and the title listens on document.
  for(const key of ['keydown','keyup'])panel.addEventListener(key,e=>e.stopPropagation());
  panel.addEventListener('close',reset);
  find('Close').addEventListener('click',()=>panel.close());
  find('Cancel').addEventListener('click',()=>panel.close());
  find('Reset').addEventListener('click',()=>{draft=automatic();sync()});
  find('Apply').addEventListener('click',()=>{
    apply(draft);
    sessionOnly=!saveGraphics(current);
    if(sessionOnly)sync();
    else panel.close();
  });
  window.addEventListener('resize',dimensions);
  reset();
  document.body.appendChild(panel);
  if(wanted){wanted=false;panel.showModal()}
  // The picture can change by itself between visits to the panel.
  return {refresh(){if(!panel.open)reset()},get open(){return panel.open}};
}
