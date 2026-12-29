// The world, journal and network use stable identifiers. Only text on the
// player's own screen is localized. No assets or translations are fetched.
import {store as keep} from './keep.js';
import {messages} from './words.js';

export const languages={
  en:'English',es:'Español','pt-BR':'Português (Brasil)',fr:'Français',de:'Deutsch',it:'Italiano',
  pl:'Polski',ru:'Русский',ja:'日本語',ko:'한국어','zh-Hans':'简体中文'
};
const codes=Object.keys(languages),store='earth-cake.language.v1';
const text=new Map(),patterns=new Map();
for(const row of messages){
  const key=row[0];
  if(!key.includes('#')){ text.set(key,row); continue }
  // #, ^ and ~ represent the first, second and third fields. Translations
  // can reorder these freely. Index by prefix to keep HUD updates cheap.
  const prefix=key.slice(0,key.indexOf('#'));
  if(!patterns.has(prefix))patterns.set(prefix,[]);
  const source=key.replace(/[.*+?(){}|[\]\\]/g,'\\$&').replace(/[#^~]/g,'(.+?)');
  patterns.get(prefix).push({row,re:new RegExp('^'+source+'$')});
}

// Match longer phrases (e.g. “3 points available”) before short counters.
for(const rows of patterns.values())rows.sort((a,b)=>b.row[0].length-a.row[0].length);
// A specific sentence takes priority over the generic “# of ^. ~” rank
// format, which also matches phrases such as “pieces of cake. Hold …”.
const matchers=[...patterns].sort(([a],[b])=>b.length-a.length);

export function supported(code){
  const name=String(code||'').toLowerCase().split(/[-_]/)[0];
  return codes.find(id=>id.split('-')[0]===name);
}
let current='en';
export const currentLanguage=()=>current;
const attrs=['aria-label','aria-valuetext','title','placeholder','alt'];
const sources=new WeakMap();
let watching;
// English is retained on each text node. This lets a live language change
// update existing panels, without rebuilding them or touching game state.
function render(node,field,value,lang){
  if(!value)return;
  const saved=sources.get(node),entry=saved?.[field];
  const original=entry?.value===value?entry.original:value;
  const next=translate(original,lang);
  if(next===value)return;
  if(!saved)sources.set(node,{});
  sources.get(node)[field]={original,value:next};
  if(field==='text')node.data=next;
  else node.setAttribute(field,next);
}
function localizeAttribute(el,name,lang){
  render(el,name,el.getAttribute(name),lang);
}
export function translateTree(root,lang=current){
  if(root.nodeType===3){
    if(!/^[\s\d.,+\-—×%/:]+$/.test(root.data)&&root.parentElement?.translate!==false)render(root,'text',root.data,lang);
    return;
  }
  if(root.nodeType!==1||/^(SCRIPT|STYLE|OPTION|CODE|TEXTAREA)$/i.test(root.tagName))return;
  for(const field of attrs)if(root.hasAttribute(field))localizeAttribute(root,field,lang);
  if(/^svg$/i.test(root.tagName))return;
  for(let child=root.firstChild;child;child=child.nextSibling)translateTree(child,lang);
}
function localizeChanges(changes){
  for(const change of changes){
    const el=change.target;
    if(!el.isConnected)continue;
    if(change.type==='attributes')localizeAttribute(el,change.attributeName,current);
    else if(change.type==='characterData')translateTree(el);
    else for(const node of change.addedNodes)if(node.isConnected)translateTree(node);
  }
}
function selectLanguage(id){
  watching?.disconnect();
  const was=current;
  current=id;
  document.documentElement.lang=id;
  for(const select of document.querySelectorAll('.localePicker select')){
    if(select.value!==id)select.querySelector('option[value="'+id+'"]').selected=true;
  }
  if(id!=='en'||was!=='en')translateTree(document.body);
  if(id==='en'||typeof MutationObserver==='undefined')return;
  // Localize only inserted/replaced labels, ignoring frame-by-frame style,
  // transform and class changes. The default English game needs no observer.
  watching??=new MutationObserver(localizeChanges);
  watching.observe(document.body,{subtree:true,childList:true,characterData:true,attributeFilter:attrs});
}
export function installLanguage(query){
  let id=supported(query?.get('lang'));
  try{id??=supported(keep.getItem(store))}catch{}
  selectLanguage(id||'en');
}
export function languagePicker(id){
  const label=document.createElement('label');
  label.className='localePicker';
  label.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12h20"/></svg>';
  const select=document.createElement('select');
  select.id=id;
  select.setAttribute('aria-label','Language');
  for(const [code,name] of Object.entries(languages)){
    const option=document.createElement('option');
    option.value=option.lang=code;
    option.textContent=name;
    option.selected=code===current;
    select.appendChild(option);
  }
  select.addEventListener('change',()=>{
    const id=supported(select.value);
    if(!id)return;
    try{keep.setItem(store,id)}catch{}
    selectLanguage(id);
  });
  // Typing a language name shouldn't equip tools or open another panel.
  select.addEventListener('keydown',event=>{if(event.key!=='Tab')event.stopPropagation()});
  label.appendChild(select);
  return label;
}
function localized(s,index){
  const direct=text.get(s);
  if(direct)return direct[index];
  const part=x=>localized(x,index);
  if(s.includes(' · '))return s.split(/\s+·\s+/).map(part).join(' · ');
  if(s.startsWith('Flavor book (B), ')||s.includes(', Eye height '))return s.split(', ').map(part).join(', ');
  if(s.endsWith('. Open world (G)'))return s.slice(0,-16)+'. '+part('Open world (G)');
  const invitation=s.match(/^(.+ players\. Room [A-Z0-9]{6}\.) (Copy .+)$/);
  if(invitation)return part(invitation[1])+' '+part(invitation[2]);
  if(!/[a-zA-Z]/.test(s))return s;
  const shortcut=s.match(/^(.+?)( \([^()]+\))$/);
  if(shortcut&&text.has(shortcut[1]))return part(shortcut[1])+shortcut[2];
  const how=s.match(/^(.+?) ((?:Join in another|Share a code).+)$/);
  if(how)return part(how[1])+' '+part(how[2]);
  const goal=s.split(' for the ');
  if(goal.length===2&&text.has(goal[1]))return part(goal[1])+' · '+part(goal[0]);
  for(const [prefix,entries] of matchers){
    if(!s.startsWith(prefix))continue;
    for(const {row,re} of entries){
      const match=s.match(re);
      if(match)return row[index].replace(/[#^~]/g,key=>part(match[' #^~'.indexOf(key)]));
    }
  }
  return s;
}
export function translate(value,lang=current){
  const index=codes.indexOf(lang);
  if(index<1||!value)return value;
  const normalized=value.trim();
  const output=localized(normalized,index);
  return normalized===output?value:value.replace(normalized,()=>output);
}
