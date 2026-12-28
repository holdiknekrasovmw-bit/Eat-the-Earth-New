// A slot is a physically distinct assembly, e.g. a rolling wheel. There
// are no authored bite boundaries. Flavor and bite size follow the hit.
// The fork, not the size of the object, sets the width of the cut.
export const scoopRadius=.0445;

// Bigger cuts reach regional fillings. Keep the existing sponge response
// and utensil affinity of the surface under each new recipe.
export const layers={
  cookies:   {size:3.75, clue:'Main street',    base:'cocoa'},
  pistachio: {size:6.25, clue:'Front lawn',     base:'matcha'},
  carrot:    {size:8.85, clue:'Farm fields',    base:'matcha'},
  coconut:   {size:11.45,clue:'Snowy summit',   base:'vanilla'},
  tiramisu:  {size:14.8, clue:'Mountain slope', base:'forest'},
  lime:      {size:21.5, clue:'Bay water',      base:'blueberry'},
  ube:       {size:55,   clue:'Open ocean',     base:'blueberry'},
  neapolitan:{size:2400, clue:'Continental plains',base:'matcha'}
};
export const spongeOf=key=>layers[key]?.base??key;

export function plan(tag){
  const t=tag;
  t.units=t.frame.getMaxScaleOnAxis();
  t.volumeScale=Math.abs(t.frame.determinant());
  const main={
    car:t.type==='hatch'?'velvet':t.type==='pickup'?'mint':t.color===0x15516c?'blueberry':'vanilla',
    bike:'mint',tree:t.type==='blush'||t.type==='dogwood'?'berry':'matcha',
    house:['birthday','lemon','berry','caramel','vanilla','blueberry','forest','mint'][t.style],
    mailbox:['lemon','berry','blueberry','velvet','mint','blueberry','birthday','lemon'][t.index],
    sign:'berry',hydrant:t.yellow?'lemon':'forest',pole:'caramel',tower:'mint',
    flowers:'birthday',bush:t.type==='flowering'?'berry':'matcha',fence:t.length>10?'caramel':'vanilla'
  }[t.kind]||t.flavor||'vanilla';
  const slots=t.kind==='car'?5:t.kind==='bike'?4:1;
  t.parts=Array.from({length:slots},(_,slot)=>({
    id:slot,tag,slot,wheel:!!slot&&slot!== (t.kind==='bike'?3:-1),
    key:slot?(t.kind==='bike'&&slot===3?'birthday':'roll'):main,
    fixed:!['car','bike'].includes(t.kind),cuts:[]
  }));
  return t.parts;
}
export function bin(t,p,slot=0){return t.parts[slot]}
export function flavor(p,hit,biteScale=1){
  const {tag:t}=p;
  const {x,y}=hit;
  let key=p.key;
  switch(t.kind){
    case 'house':if(x>3.01)key='vanilla';break;
    case 'sign':key=y<1.98?'caramel':y>2.94?'matcha':'berry';break;
    case 'mailbox':if(y<.849)key='caramel';break;
    case 'tree':if(y<t.h*.36)key='roll';break;
    case 'tower':if(y<=15.5)key='vanilla';break;
  }
  const firmness={roll:.95,caramel:.92,berry:1.025,velvet:1,matcha:1.015,cocoa:.94}[key]||1;
  return {r:scoopRadius*firmness*biteScale/(t.units||1),key};
}
