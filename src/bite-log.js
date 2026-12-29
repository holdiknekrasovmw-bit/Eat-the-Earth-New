// The last bites remain editable for Undo. Older bites are immutable
// pages so a click at the end of a long game only rewrites the tail.
// Keep the full 64-bit stroke data. Rounding a ray or an edge on reload
// would give the fork a slightly different surface to land on.
export const pageSize=192,tail=40;
export const storageKey='earth-cake.scale.v1';
const prefix=storageKey+'.cuts.';

// Storage is charged per UTF-16 code unit. A full four-person run can
// exceed the budget with base64 (six bits per unit). Use 15 bits in the
// safe range U+0100..U+80FF. Network snapshots keep ordinary ASCII base64.
function wide(bytes){
  let buffer=0,bits=0,out='~';
  for(const byte of bytes){
    buffer|=byte<<bits;
    bits+=8;
    if(bits>=15){
      out+=String.fromCharCode(256+(buffer&32767));
      buffer>>>=15;bits-=15;
    }
  }
  if(bits)out+=String.fromCharCode(256+buffer);
  return out;
}
function narrow(text){
  const size=8*Math.floor((text.length-1)*15/64);
  if(text.length!==1+Math.ceil(size*8/15))throw Error('Incomplete page');
  const bytes=new Uint8Array(size);
  let buffer=0,bits=0,pos=0;
  for(let i=1;i<text.length;i++){
    const word=text.charCodeAt(i)-256;
    if(word<0||word>32767)throw Error('Invalid page');
    buffer|=word<<bits;bits+=15;
    while(bits>=8&&pos<size){
      bytes[pos++]=buffer;
      buffer>>>=8;bits-=8;
    }
  }
  if(buffer||pos!==size)throw Error('Incomplete page');
  return bytes;
}
export function encodePage(events,mode='legacy'){
  const shapes=[],ids=[],numbers=[],known=new Map(),literals=[],refs=[];
  // Many strokes have the same fields and flavor. Store that shape
  // once per page, followed by the numbers in property order.
  for(const event of events){
    const shape=JSON.stringify(event,(_,v)=>{
      // A mixed party can alternate tools and flavors on every bite.
      // Share the same structural template across those combinations.
      if(mode!=='legacy'&&(typeof v==='string'||typeof v==='boolean')){
        let index=literals.indexOf(v);
        if(index<0)index=literals.push(v)-1;
        refs.push(index);
        return '';
      }
      if(typeof v!=='number')return v;
      if(!Number.isFinite(v))throw Error('Invalid cut');
      numbers.push(v);
      return 0;
    });
    if(!known.has(shape))known.set(shape,shapes.push(shape)-1);
    ids.push(known.get(shape));
  }
  const bytes=new Uint8Array(8*numbers.length),view=new DataView(bytes.buffer);
  numbers.forEach((v,i)=>view.setFloat64(i*8,v,true));
  let body='';
  if(mode==='storage')body=wide(bytes);
  else{
    for(let j=0;j<bytes.length;j+=8192)body+=String.fromCharCode(...bytes.subarray(j,j+8192));
    body=btoa(body);
  }
  return JSON.stringify(mode==='legacy'?[shapes,ids,body]:[shapes,ids,body,literals,refs]);
}

export function decodePage(text){
  // Bound decoding before expanding a template into up to 192 copies.
  if(typeof text!=='string'||text.length>384*1024)throw Error('Invalid page');
  const [shapes,ids,body,literals,refs]=JSON.parse(text);
  if(!Array.isArray(ids)||ids.length>pageSize||!Array.isArray(shapes)||shapes.length>ids.length||
    !shapes.every(s=>typeof s==='string'&&s.length<=2048)||typeof body!=='string'||
    literals!==undefined&&(!Array.isArray(literals)||!Array.isArray(refs)||
      !literals.every(v=>typeof v==='boolean'||typeof v==='string'&&v.length<=128)))throw Error('Invalid page');
  let bytes;
  if(body.startsWith('~'))bytes=narrow(body);
  else{
    const raw=atob(body);
    bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  }
  const view=new DataView(bytes.buffer);
  let n=0,l=0;
  // A reviver makes the JSON parser retain source locations for every
  // value. Parse each small template directly and visit its fields in the
  // same order as encodePage. No two bites share arrays or nested objects.
  function fill(v){
    if(typeof v==='number'){
      const value=view.getFloat64(n++*8,true);
      if(!Number.isFinite(value))throw Error('Invalid cut');
      return value;
    }
    if(literals&&v===''){
      const index=refs[l++];
      if(!Number.isInteger(index)||index<0||index>=literals.length)throw Error('Invalid literal');
      return literals[index];
    }
    if(Array.isArray(v)){
      for(let i=0;i<v.length;i++)v[i]=fill(v[i]);
    }else if(v&&typeof v==='object'){
      for(const key of Object.keys(v))v[key]=fill(v[key]);
    }
    return v;
  }
  const events=ids.map(id=>{
    if(!Number.isInteger(id)||id<0||id>=shapes.length)throw Error('Invalid page');
    return fill(JSON.parse(shapes[id]));
  });
  if(n*8!==bytes.length||literals&&l!==refs.length)throw Error('Incomplete page');
  return events;
}

export function biteLog(storage){
  let saved=storage.getItem(storageKey),pages=[],ends=[];
  const session=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
  let next=0;
  function read(){
    if(!saved)return null;
    const data=JSON.parse(saved);
    if(data?.pages===undefined){
      if(data?.count!==undefined&&data.count!==data.here?.events?.length)throw Error('Incomplete bite history');
      return data;
    }
    if(!Array.isArray(data.pages)||new Set(data.pages).size!==data.pages.length)throw Error('Invalid bite history');
    const events=[];
    for(const id of data.pages){
      const chunk=decodePage(storage.getItem(prefix+id));
      if(chunk.length!==pageSize)throw Error('Missing bite history');
      events.push(...chunk);
      ends.push(chunk.at(-1));
    }
    pages=data.pages;
    events.push(...data.here.events);
    if(events.length!==data.count)throw Error('Incomplete bite history');
    data.here.events=events;
    return data;
  }
  function write(version,here,onExit=false){
    if(storage.getItem(storageKey)!==saved){
      if(onExit)return;
      throw Error('Another tab has saved this world');
    }
    const {events}=here;
    let kept=0;
    while(kept<ends.length&&ends[kept]===events[(kept+1)*pageSize-1])kept++;
    const keys=pages.slice(0,kept),last=ends.slice(0,kept);
    let at=kept*pageSize;
    try{
      while(at+pageSize+tail<=events.length){
        const id=session+'-'+next++;
        const chunk=events.slice(at,at+pageSize);
        // Preserve short, older runs in their original representation.
        // The new four-component tool edge adds 32 bytes to each stroke.
        const compact=chunk.some(e=>e.players>1||e.stroke?.edge||e.recipe?.stroke?.edge);
        storage.setItem(prefix+id,encodePage(chunk,compact?'storage':'legacy'));
        at+=pageSize;keys.push(id);last.push(events[at-1]);
      }
      const text=JSON.stringify({version,count:events.length,pages:keys,here:{...here,events:events.slice(at)}});
      storage.setItem(storageKey,text);
      saved=text;
    }catch(e){
      // A full disk must leave the previous committed save readable.
      for(const id of keys.slice(kept))storage.removeItem(prefix+id);
      throw e;
    }
    for(const id of pages.slice(kept))storage.removeItem(prefix+id);
    pages=keys;ends=last;
  }
  function clear(){
    if(storage.getItem(storageKey)!==saved)return false;
    storage.removeItem(storageKey);saved=null;
    for(const id of pages)storage.removeItem(prefix+id);
    pages=[];ends=[];return true;
  }
  return {read,write,clear,current:()=>storage.getItem(storageKey)===saved};
}
