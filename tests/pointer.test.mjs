import test from 'node:test';
import assert from 'node:assert/strict';
import {lookAround} from '../src/walk.js';

// Simulate a delayed browser reply without asking a real OS for a cursor.
function controls(t,flags=''){
  function target(){
    const events=new Map();
    return {
      addEventListener(type,fn){
        if(!events.has(type))events.set(type,[]);
        events.get(type).push(fn);
      },
      fire(type,event={}){
        for(const fn of events.get(type)??[])fn({type,target:this,...event});
      },
      style:{},classList:{toggle(){},add(){},remove(){}}
    };
  }
  const canvas=target(),win=target(),doc=target();
  const state={focus:true,requests:0,exits:0,bites:0,pauses:0};
  Object.assign(doc,{
    hasFocus:()=>state.focus,body:target(),getElementById:target,
    exitPointerLock(){doc.pointerLockElement=null;state.exits++}
  });
  const driver={webdriver:false};
  for(const [key,value] of Object.entries({document:doc,window:win,navigator:driver,matchMedia:()=>({matches:false})})){
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{
      if(original)Object.defineProperty(globalThis,key,original);
      else delete globalThis[key];
    });
  }
  canvas.requestPointerLock=()=>{state.requests++};
  const nav=lookAround({},canvas,{},new URLSearchParams(flags),{orbit:{focus(){},place(){}}},{size:()=>1});
  nav.bind({down(){state.bites++},up(){},pause(){state.pauses++},blocked:()=>false});
  function press(options={}){
    canvas.fire('pointerdown',{pointerId:1,button:0,isTrusted:true,pointerType:'mouse',...options});
    win.fire('pointerup',{pointerId:1});
  }
  function grant(){
    doc.pointerLockElement=canvas;
    doc.fire('pointerlockchange');
  }
  return {press,grant,nav,state,doc,win,driver};
}

test('a film skip, a background page, automation and synthetic clicks never capture the cursor',t=>{
  const {press,nav,state,doc,driver}=controls(t);
  nav.suspend();press();assert.equal(state.bites,0);
  nav.resume();
  press({defaultPrevented:true});
  assert.equal(state.bites,1);assert.equal(nav.focused,false);
  doc.hidden=true;press();
  doc.hidden=false;state.focus=false;press();
  assert.equal(nav.focused,false);
  state.focus=true;press({isTrusted:false});
  assert(nav.focused);
  nav.unlock();driver.webdriver=true;press();
  assert.equal(state.requests,0);
  assert(nav.focused);
});

test('a browser Escape pauses once but normal cursor releases do not',t=>{
  const {press,grant,state,nav,doc,win}=controls(t);
  press();grant();
  doc.pointerLockElement=null;
  doc.fire('pointerlockchange');doc.fire('pointerlockchange');
  assert.equal(state.pauses,1);
  press();grant();nav.unlock();doc.fire('pointerlockchange');
  press();grant();win.fire('blur');doc.fire('pointerlockchange');
  press();grant();nav.suspend();doc.fire('pointerlockchange');
  assert.equal(state.pauses,1);
});

test('frame rendering stays local even with a focused page and trusted mouse events',t=>{
  const {press,state,nav}=controls(t,'frames');
  press();
  assert.equal(state.requests,0);
  assert.equal(state.bites,1);assert(nav.focused);
});

test('a deliberate play click works, blur releases it, and a late grant cannot override a cancellation',t=>{
  const {press,grant,state,nav,win,doc}=controls(t);
  press();grant();
  assert.equal(state.requests,1);assert(nav.focused);
  win.fire('blur');
  assert.equal(state.exits,1);assert(!nav.focused);
  press();win.fire('blur');grant();
  assert.equal(state.exits,2);assert(!nav.focused);
  press();nav.suspend();grant();
  assert.equal(state.exits,3);assert(!nav.focused);
  nav.resume();press();doc.hidden=true;doc.fire('visibilitychange');grant();
  assert.equal(state.exits,4);assert(!nav.focused);
});

