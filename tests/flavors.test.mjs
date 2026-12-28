import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Object3D,Vector3} from 'three/webgpu';
import {edibleGround} from '../src/ground.js';
import {layers,spongeOf} from '../src/portions.js';
import {keys,flavors,pastry} from '../src/recipes.js';
import {locations} from '../src/locations.js';
import {samples} from '../src/samples.js';
import {journey,validEvent,packWorld,unpackWorld} from '../src/journey.js';
import {encodePage,decodePage} from '../src/bite-log.js';
import {records} from '../src/cutlery.js';
import {response} from '../src/pressure.js';

// Fresh contacts measured under the crosshair in the playable world.
const spots={
  cookies:[0,0,9],pistachio:[9.351,.137,25.809],carrot:[561.299,31.042,265.252],
  coconut:[-18.125,301.945,-1239.137],tiramisu:[532.838,158.788,-677.547],
  lime:[126.153,-15.418,730.864],ube:[5872.539,-19.36,2402.233],
  neapolitan:[49410.504,-151.38,-34915.588]
};
const getRoute=()=>journey(new URLSearchParams('frames'));
const ground=edibleGround({scene:new Scene(),map:{halfX:60,halfZ:90,base:()=>0},world:{},tags:[]});
function hit(groundKey,xyz,size,extra={}){
  const object=Object.assign(new Object3D(),{groundKey},extra);
  return ground.hit({point:new Vector3(...xyz),faceIndex:0,face:{normal:new Vector3(0,1,0)},object},size).key;
}

test('the first twelve flavors stay available and eight new fillings appear at the advertised sizes',()=>{
  assert.deepEqual(keys.slice(0,12),['velvet','cocoa','matcha','birthday','lemon','berry',
    'blueberry','forest','mint','caramel','roll','vanilla']);
  assert.deepEqual(keys.slice(12),Object.keys(spots));
  assert.deepEqual(Object.keys(layers),Object.keys(spots));
  for(const [key,xyz] of Object.entries(spots)){
    const {base,size,clue}=layers[key];
    assert(clue&&clue.length<=22);
    assert.equal(hit(base,xyz,1),base);
    assert.notEqual(hit(base,xyz,size-.001),key);
    assert.equal(hit(base,xyz,size),key);
    assert.equal(hit(base,xyz,2e6),key);
    assert.equal(hit(key,xyz,size),key);
  }
  assert.equal(hit('cocoa',[1,0,46],8),'cocoa');
  assert.equal(hit('matcha',[5.217,.134,-62.511],8),'matcha');
  assert.equal(hit('vanilla',[5,0,22],100),'vanilla');
  assert.equal(hit('lemon',spots.carrot,9),'carrot');
  assert.equal(hit('matcha',[0,0,5000],22),'matcha');
  assert.equal(hit('blueberry',spots.ube,50),'lime');
});

test('old cuts and authored landmarks keep their filling as the eater grows',()=>{
  for(const [k,xyz] of Object.entries(spots)){
    const {base,size}=layers[k];
    assert.equal(hit('auto',xyz,3e6,{tile:{key:base}}),base);
    assert.equal(hit('auto',xyz,size,{tile:{key:k}}),k);
    assert.equal(hit('auto',xyz,3e6,{landmarks:[{start:0,end:3,tag:{flavor:base}}]}),base);
  }
  assert.equal(hit('auto',spots.ube,90,{tile:{key:'lime'}}),'lime');
  assert.equal(hit('auto',[0,-1e6,0],1e6,{tile:{key:'ube'}}),'birthday');
  assert.equal(hit('auto',[0,-4e6,0],2e6,{tile:{key:'ube'}}),'velvet');
});

test('the book, held servings and cut walls cover the same twenty recipes',()=>{
  for(const table of [samples,locations]){
    assert.deepEqual(Object.keys(table),keys);
    assert.equal(new Set(Object.values(table)).size,keys.length);
  }
  for(const k of keys){
    assert.match(samples[k],/^data:image\/webp;base64,UklGR/);
    assert.match(locations[k],/^data:image\/jpeg;base64,\/9j/);
    const wall=pastry(k),held=pastry(k,true);
    assert.equal(wall.name,flavors[k][0]);
    assert.equal(wall.recipe,k);assert.equal(held.recipe,k);
    assert.equal(held,pastry(k,true));
    assert.equal(wall.carried,false);assert.equal(held.carried,true);
    assert.deepEqual(response('dessert',k),response('dessert',spongeOf(k)));
  }
});

test('water retains its ladle bonus and the snow split works with both versions of the summit',()=>{
  for(const key of ['blueberry','lime','ube']){
    const {extras,here}=getRoute();
    here.size=9.6;here.fork='tide';here.cal=140e6;
    here.events.push({n:1,vol:3*here.cal,cal:here.cal,cell:{x:0,y:0,z:1200,key},stroke:{biteScale:350},key});
    extras.recalc();
    const cut=extras.stroke({cell:{key}});
    assert.equal(cut.effect,'Ladle · +27% width');assert.equal(cut.width,1.32*1.27);
  }
  for(const key of ['vanilla','coconut']){
    const {extras,here}=getRoute();
    here.seconds=621;
    const event={key,vol:100},point=new Vector3(...spots.coconut);
    extras.award({point},event);
    assert.equal(records([event]).get('snow'),621);
    const repeat={key,vol:100};
    extras.award({point},repeat);assert.equal(repeat.snow,undefined);
  }
});

test('solo save pages, shared snapshots and undo preserve old and new discoveries',()=>{
  const guest=getRoute(),host=getRoute();
  const events=keys.map((key,i)=>{
    const [x,y,z]=spots[key]||[0,0,9];
    return {key,n:i+1,vol:300,cal:100,players:i%4+1,seed:i,
      cell:{x,y,z,key},up:[0,1,0],stroke:{body:layers[key]?.size??1,biteScale:1,flavor:key}};
  });
  for(const event of events)assert(validEvent(event));
  assert(!validEvent({...events.at(-1),key:'no-recipe'}));
  for(const mode of ['legacy','storage','wire'])assert.deepEqual(decodePage(encodePage(events,mode)),events);
  guest.here.events.push(events[0]);guest.book.set(events[0].key,1);
  guest.setGuest();
  for(const length of [12,20,19,12]){
    host.here.events=events.slice(0,length);
    host.here.size=2400;
    guest.adopt(unpackWorld(packWorld(host.here)));
    assert.equal(guest.book.size,length);
    assert.deepEqual([...guest.book.keys()],keys.slice(0,length));
    assert.deepEqual(guest.here.events,host.here.events);
  }
  guest.setGuest(false);
  assert.deepEqual([...guest.book.keys()],['velvet']);
});
