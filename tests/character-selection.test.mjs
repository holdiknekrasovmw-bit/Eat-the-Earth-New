import test from 'node:test';
import assert from 'node:assert/strict';
import {journey} from '../src/journey.js';
import {neighbors,neighborFor} from '../src/neighbors.js';
import {seats} from '../src/party-acting.js';
import {storageKey} from '../src/bite-log.js';

const open=(query='')=>journey(new URLSearchParams(query));
test('the opening seats the three other characters, including on a first visit',()=>{
  for(const id of [undefined,...neighbors.map(c=>c.id)]){
    const cast=new Set([neighborFor(id).id,...seats(id)]);
    assert.deepEqual(cast,new Set(neighbors.map(c=>c.id)));
  }
});

test('title selection survives reload without taking ownership of a running world',()=>{
  const old=globalThis.localStorage,entries=new Map();
  globalThis.localStorage={
    getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)
  };
  try{
    const player=open();
    assert.equal(player.here.character,undefined);
    for(const {id} of neighbors){
      player.selectCharacter(id);
      assert.equal(open().here.character,id);
      assert.equal(entries.has(storageKey),false);
      assert.equal(player.here.view,null);
      assert.equal(player.score.bites,0);
    }
    player.save();
    const saved=entries.get(storageKey),other=open();
    other.selectCharacter('nia');
    assert.equal(entries.get(storageKey),saved);
    assert.equal(player.here.character,'dot');
    player.here.seconds=42;
    player.save();
    assert(player.canSave);
    assert.equal(open().here.seconds,42);
    const solo=structuredClone(other.here),before=[...entries];
    other.setGuest();
    other.adopt(player.here);
    assert.equal(other.here.character,'nia');
    other.selectCharacter('mack');
    other.save();
    assert.equal(other.here.character,'mack');
    assert.deepEqual([...entries],before);
    other.setGuest(false);
    assert.deepEqual(other.here,solo);
    for(const mode of ['preview','nosave','frames']){
      const lab=open(mode);
      lab.selectCharacter('hal');
      assert.equal(lab.here.character,'hal');
      assert.deepEqual([...entries],before);
    }
    other.selectCharacter('unknown');
    assert.deepEqual(other.here,solo);
    assert.deepEqual([...entries],before);
  }finally{
    if(old===undefined)delete globalThis.localStorage;
    else globalThis.localStorage=old;
  }
});
