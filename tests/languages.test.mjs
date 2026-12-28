import test from 'node:test';
import assert from 'node:assert/strict';
import {currentLanguage,installLanguage,languages,supported,translate,translateTree} from '../src/locale.js';
import {messages} from '../src/words.js';
import {flavors} from '../src/recipes.js';
import {layers} from '../src/portions.js';
import {lines} from '../src/party-lines.js';
import {tools} from '../src/cutlery.js';
import {upgrades} from '../src/tasting.js';

const codes=Object.keys(languages);
const fields=s=>[...s.matchAll(/[#^~]/g)].map(m=>m[0]).sort().join('');
const sample=s=>s.replace('#','12').replace('^','43').replace('~','87');

test('every locale row has all fields, no duplicates, and renders in the right order',()=>{
  const seen=new Set();
  for(const row of messages){
    const [source]=row;
    assert(!seen.has(source),source);
    seen.add(source);
    assert.equal(row.length,codes.length,source);
    for(const [i,code] of codes.entries()){
      assert(row[i].trim(),source);
      assert.equal(fields(row[i]),fields(source),source);
      assert.equal(translate(sample(source),code),sample(row[i]),source+' / '+code);
    }
  }
  for(const s of [
    ...lines.map(line=>line.at(-1)),...Object.values(flavors).flatMap(f=>[f[0],f[5]]),
    ...Object.values(layers).map(layer=>layer.clue),...tools.flatMap(t=>[t.name,t.hint]),
    ...upgrades.flatMap(u=>[u.name,u.hint,u.effect]),
    'Language','New flavor','Graphics','Choose your character','Watch','Flavor book',
    'For the first time in the history of the Universe Eating Championship…','Somebody finished the Earth!','Room for dessert?','Universe Eating Champion','Replay ending','You ate the Earth.'
  ])assert.ok(seen.has(s),s);
});

test('HUD and co-op messages keep variable names, key labels, units and room codes intact',()=>{
  assert.equal(translate('3 points available','es'),'3 puntos disponibles');
  assert.equal(translate('Lift thicker pieces of cake. Hold for +18% depth.','es'),
    'Saca trozos más gruesos. Mantén pulsado para +18% de profundidad.');
  assert.equal(translate(' 1 of 20 tasted ','ja'),' 20種類中1種類を発見 ');
  assert.equal(translate('Upgrades (U) · 2 available','pt-BR'),'Melhorias (U) · Disponíveis 2');
  assert.equal(translate('Steel shovel unlocked · Press 9','de'),'Stahlschaufel freigeschaltet · Drücke 9');
  assert.equal(translate('Next · Tablespoon','fr'),'Ensuite · Cuillère à soupe');
  assert.equal(translate('Eat 80 L in town','it'),'Mangia 80 L in città');
  assert.equal(translate('Change character, now playing as Hal','ko'),'캐릭터 변경. 현재 캐릭터는 Hal');
  assert.equal(translate('2 of 4 players. Room X45K8V. Copy room code','zh-Hans'),'2 / 4 人。房间 X45K8V。 复制房间码');
  assert.equal(translate('Eye height 1.7 m','ru'),'Уровень глаз 1.7 m');
  assert.equal(translate('1.65×','pl'),'1.65×');
  assert.equal(translate('Eat the Earth','ja'),'Eat the Earth');
  assert.equal(translate('New unknown phrase','es'),'New unknown phrase');
});

test('language changes restore source strings without rewriting the active panel',()=>{
  const child={nodeType:3,data:'Next upgrade'};
  const attrs={title:'Flavor book (B)'};
  const parent={nodeType:1,tagName:'BUTTON',firstChild:child,
    hasAttribute:key=>key in attrs,getAttribute:key=>attrs[key],
    setAttribute:(key,v)=>{attrs[key]=v}};
  translateTree(parent,'it');
  assert.equal(child.data,'Prossimo bonus');
  assert.equal(attrs.title,'Libro dei gusti (B)');
  translateTree(parent,'es');
  assert.equal(child.data,'Próxima mejora');
  child.data='Step closer';
  translateTree(parent,'es');
  assert.equal(child.data,'Acércate');
  translateTree(parent,'en');
  assert.equal(child.data,'Step closer');
  assert.equal(attrs.title,'Flavor book (B)');
  assert.equal(parent.firstChild,child);
});

test('language fallback, persisted choices and private storage do not affect any game save',()=>{
  const prior={document:globalThis.document,localStorage:globalThis.localStorage};
  try{
    const root={};
    globalThis.document={documentElement:root,querySelectorAll:()=>[],body:{nodeType:3,data:'Play'}};
    assert.equal(supported('pt_BR'),'pt-BR');
    assert.equal(supported('zh-CN'),'zh-Hans');
    assert.equal(supported('fr-CA'),'fr');
    globalThis.localStorage={getItem:k=>k==='earth-cake.language.v1'?'ja':null};
    installLanguage();
    assert.equal(root.lang,'ja');
    assert.equal(document.body.data,'プレイ');
    installLanguage(new URLSearchParams('lang=pl'));
    assert.equal(document.body.data,'Graj');
    globalThis.localStorage={getItem(){throw Error('blocked')}};
    installLanguage(new URLSearchParams('lang=invalid'));
    assert.equal(document.body.data,'Play');
    assert.equal(currentLanguage(),'en');
  }finally{Object.assign(globalThis,prior)}
});
