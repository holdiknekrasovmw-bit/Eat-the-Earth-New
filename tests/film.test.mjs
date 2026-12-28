import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three/webgpu';
import {servings,servingMotion,lastPiece,plonk,cherryPosition} from '../src/last-slice.js';
import {openingAngle,surfaceGeometry} from '../src/wish-earth.js';
import {eyeLine} from '../src/party-beats.js';
import {cabinShot} from '../src/briefing.js';
import {PerspectiveCamera} from 'three/webgpu';
import {partyPose,delivery,seats} from '../src/party-acting.js';
import {voiceAt,greetLeft} from '../src/party-lines.js';
import {articulation,championshipVoices} from '../src/alien-dialogue.js';
import {dialogue} from '../src/story.js';
import {fixedCameraTime,picnicTime,filmLength,aboard,back,stand,carGlance,carPan,glow,hatLift,hatLands,shots,letterbox,framedLens} from '../src/film-timing.js';

test('the seven grabs get faster, take distinct slices and leave the last one for the server',()=>{
  const arriving=new Set();
  for(const [i,t] of servings.entries()){
    if(i>1)assert(t-servings[i-1]<servings[i-1]-servings[i-2]);
    const struck=[];
    for(let j=1;j<8;j++){
      const motion=servingMotion(t,j);
      if(motion.visible&&motion.strike&&motion.x===0&&motion.tipY<.084)struck.push(j);
    }
    assert.equal(struck.length,1);
    const j=struck[0];
    assert(servingMotion(t+.14,j).y>servingMotion(t,j).y);
    arriving.add(j);
  }
  assert.equal(arriving.size,7);
  for(let frame=0;frame<4*120;frame++){
    const t=7.48+frame/120;
    const active=new Set();
    for(const j of arriving){
      const m=servingMotion(t,j);
      if(!m.visible||!m.strike)continue;
      const hand=[...arriving].indexOf(j)%3;
      assert(!active.has(hand),'A hand cannot lift two portions at once');
      active.add(hand);
    }
  }
  for(let i=1;i<=7;i++)assert(!servingMotion(11.13,i).visible);
  assert.equal(lastPiece(11.13).depart,0);
  assert(lastPiece(12.49).roll>.24);
  assert.equal(lastPiece(14).depart,1);
});

test('the cherry separates smoothly, bounces and settles above the ceramic before the close-up',()=>{
  const floor=.0145+.01465;
  assert(Math.abs(plonk-12.986)<1/120);
  assert(cherryPosition(12.49).distanceTo(cherryPosition(12.49001))<.00001);
  assert(Math.abs(cherryPosition(plonk).y-floor)<1e-8);
  // The cherry must clear the upright candle and brass ferrule as it rolls off.
  for(let frame=0;frame<=720;frame++){
    const p=cherryPosition(11.5+frame/240);
    assert(Math.hypot(p.x,p.z)>.01465+.0121);
  }
  const heights=[];
  let previous=0,rising=false;
  for(let i=0;i<=1500;i++){
    const y=cherryPosition(plonk+i/1500).y-floor;
    assert(y>=-1e-8);
    if(rising&&y<previous)heights.push(previous);
    rising=y>previous;
    previous=y;
  }
  assert(heights.length>=3);
  for(let i=1;i<heights.length;i++)assert(heights[i]<.2*heights[i-1]);
  assert(cherryPosition(14.098).distanceTo(cherryPosition(16))<.001);
  assert(cherryPosition(16).distanceTo(new Vector3(-.0574,floor,.104))<.0001);
});

test('the film clock keeps the beam, abduction, return and handoff aligned',()=>{
  assert.equal(filmLength,42.8);assert.equal(dialogue.opening.length,13);
  for(let i=0;i<dialogue.opening.length;i++){
    const [start,end,text]=dialogue.opening[i];
    assert(start<end&&end<filmLength&&text);
    if(i)assert(start>=dialogue.opening[i-1][1]);
  }
  let last=0;
  for(let frame=0;frame<=filmLength*120;frame++){
    const t=frame/120,time=picnicTime(t);
    assert(time>=last-1e-9);
    if(t>=aboard&&t<stand)assert.equal(time,11.62);
    last=time;
  }
  for(const [t,s] of [[glow,6.02],[13.37,6.28],[aboard,11.62],[back,11.62],[stand,11.62],[filmLength,16]]){
    assert(Math.abs(picnicTime(t)-s)<1e-8);
  }
  assert(picnicTime(aboard-.001)<6.33,'The flame stays lit through liftoff');
  assert(glow<hatLift&&hatLift<aboard&&aboard<hatLands&&hatLands<voiceAt.gulp&&voiceAt.gulp<voiceAt.right);
  let start=0;
  for(const [end,held] of shots){
    assert(held>=start&&held<end);
    assert.equal(fixedCameraTime(start),held);
    assert.equal(fixedCameraTime(end-.001),held);
    start=end;
  }
  assert.equal(start,filmLength);
});

test('each speaking alien follows the recording and stops moving its mouth in the quiet',()=>{
  const starts={...voiceAt,...championshipVoices};
  // The little alien chirps between catching the hat and the first spoken line.
  const chirp=Array.from({length:90},(_,i)=>articulation('gulp',voiceAt.gulp+i/120));
  assert(chirp.some(m=>m&&m.open>.5&&m.round>.5));
  assert.equal(articulation('gulp',hatLands),null);
  assert.equal(articulation('gulp',voiceAt.right),null);
  for(const name of ['right','planet','job','threat','birthday','host','earth','waiter']){
    const t=starts[name];
    const row=(name in championshipVoices?dialogue.ending:dialogue.opening).find(([a,b])=>a<=t&&t<b);
    assert(row,name);
    assert.equal(articulation(name,t-.01),null);
    assert.equal(articulation(name,row[1]+.2),null);
    const max={open:0,round:0,wide:0};
    for(let i=0;t+i/120<row[1];i++){
      const mouth=articulation(name,t+i/120);
      if(!mouth)continue;
      for(const key of Object.keys(max)){
        const v=mouth[key];assert(v>=0&&v<=1,name);
        max[key]=Math.max(max[key],v);
      }
    }
    assert(max.open>.5&&(name==='right'||max.round>.25)&&max.wide>.25,name+' '+JSON.stringify(max));
  }
});

test('the table has three distinct guests and each voice belongs to a single guest',()=>{
  for(const player of ['hal','nia','dot','mack']){
    const actors=seats(player);
    assert.equal(new Set([player,...actors]).size,4);
    assert(['hal','mack'].includes(actors[0]));
    assert(['nia','dot'].includes(actors[2]));
    for(const [i,id] of actors.entries()){
      for(let j=0;j<filmLength*30;j++){
        const pose=partyPose(id,i,j/30,actors);
        for(const n of [...Object.values(pose.acting),pose.pitch,pose.look,pose.blink,pose.chew])assert(Number.isFinite(n));
      }
    }
  }
  for(const [guest,keys] of [[0,['cheer','dig']],[2,['hello','laugh']]]){
    for(const key of keys){
      const at=key==='cheer'?voiceAt.hello+greetLeft:voiceAt[key];
      let peak=0,change=0,prev=0;
      for(let k=0;k<200;k++){
        const t=at+k/80,a=delivery(guest,t);
        if(a.voice!==key)continue;
        peak=Math.max(peak,a.open);
        change+=Math.abs(a.open-prev);prev=a.open;
        assert.notEqual(delivery(2-guest,t).voice,key);
        assert.equal(delivery(1,t).open,0);
      }
      assert(peak>.1&&change>.25,key);
    }
    for(const k of ['thanks','piece','wait','right','planet','question','job','full','threat','birthday','what'])
      assert.equal(delivery(guest,voiceAt[k]+.31).open,0,k);
  }
});

test('the serving and shell cover one Earth and have identical UVs along the cut',t=>{
  const globe=surfaceGeometry(false),wedge=surfaceGeometry(true);
  t.after(()=>{globe.dispose();wedge.dispose()});
  assert.equal(wedge.parameters.phiLength,openingAngle);
  assert.equal(globe.parameters.phiLength+openingAngle,Math.PI*2);
  for(const g of [wedge,globe]){
    const pos=g.attributes.position,pt=new Vector3();
    for(let i=0;i<pos.count;i++)assert(Math.abs(pt.fromBufferAttribute(pos,i).length()-1)<1e-6);
  }
  const row=g=>g.parameters.widthSegments+1;
  for(const [a,b] of [[wedge,globe],[globe,wedge]]){
    for(let i=1;i<a.parameters.heightSegments;i++){
      const ia=(i+1)*row(a)-1,ib=i*row(b);
      const tip=new Vector3().fromBufferAttribute(a.attributes.position,ia);
      assert(tip.distanceTo(new Vector3().fromBufferAttribute(b.attributes.position,ib))<1e-6);
      const u=a.attributes.uv.getX(ia)-b.attributes.uv.getX(ib);
      assert(Math.abs(u-Math.round(u))<1e-6);
    }
  }
});

test('the projection, threat and fork stay in frame across aspect ratios',()=>{
  const camera=new PerspectiveCamera(45,1,.005,24);
  for(const aspect of [.462,.58,1,1.6,16/9,2.36]){
    for(const [time,points] of [
      [17.53,[[-.664,1.13,-.27],[.406,1.26,.07]]],
      [21.41,[[-.71,1.01,.59],[.48,1.13,1.03]]],
      [27.87,[[-.664,1.13,-.27],[-.664,1.566,-.27]]],
      [29.96,[[.401,1.25,.15],[.401,1.052,.15]]],
      [31.24,[[-.664,1.15,-.27],[-.18,1.08,.04]]]
    ]){
      assert(cabinShot(camera,time,aspect)>.1);
      for(const xyz of points){
        const v=new Vector3(...xyz).project(camera);
        assert(Math.abs(v.x)<1&&Math.abs(v.y)<.89&&Math.abs(v.z)<1,[time,aspect,...v.toArray()].join(' '));
      }
    }
  }
});

test('the UFO gives the mission without giving away the ending',()=>{
  const words=dialogue.opening.map(row=>row[2]).join(' ');
  assert.match(words,/happy birthday.*aw, you guys.*can we dig in.*save me a piece.*wait, wait!.*right[.].*planet into cake.*change it back.*job is to eat the whole thing.*get full/i);
  assert(words.includes('Finish the Earth or we’ll have to eat you. Happy birthday. What the hell just happened?'));
  assert.doesNotMatch(words,/cherry|my car|wish|out loud|mix-up|championship|dessert/i);
  assert(voiceAt.right>=aboard&&voiceAt.birthday<back&&voiceAt.what>back+2&&voiceAt.what<stand);
});

test('the neighbor holds eye contact through the question, then leads the turn to the car',()=>{
  const [start,end,line]=dialogue.opening.at(-1);
  assert.equal(line,'What the hell just happened?');
  assert(end<carGlance&&carGlance+.3<carPan);
  assert.equal(fixedCameraTime(start),fixedCameraTime(end));
  assert.notEqual(fixedCameraTime(end),fixedCameraTime(stand+2.16));
  for(const player of ['hal','mack','nia','dot']){
    const ids=seats(player);
    const gaze=t=>eyeLine(ids[0],0,t,ids);
    const facing=gaze(end);
    assert.deepEqual(gaze(carGlance),facing);
    assert(Math.abs(gaze(carGlance+.13).eyes-facing.eyes)>.3);
    assert(Math.abs(gaze(carPan).look-facing.look)>.35);
  }
});

test('birthday matte preserves vertical framing and clears before control returns',()=>{
  for(const aspect of [390/844,3/4,4/3,1.6,16/9,2.37]){
    const edge=letterbox(0,aspect);
    assert(edge>0&&edge<.08);
    assert.equal(letterbox(filmLength-2.5,aspect),edge);
    for(const angle of [15,34.2,38.1,45,66,72]){
      const lens=framedLens(angle,edge);
      const tangent=d=>Math.tan(d*Math.PI/360);
      assert(Math.abs(tangent(lens)*(1-2*edge)-tangent(angle))<1e-12);
      assert.equal(framedLens(angle,0),angle);
    }
    let prev=edge;
    for(let i=0;i<=150;i++){
      const t=filmLength-2.5+i/60,bar=letterbox(t,aspect);
      assert(bar>=0&&bar<=prev&&prev-bar<.001);
      assert.equal(letterbox(t,aspect,true),t<filmLength-.36?edge:0);
      prev=bar;
    }
    assert.equal(prev,0);
    assert.equal(letterbox(filmLength-.1,aspect),0);
  }
  assert(letterbox(0,.5)<letterbox(0,1.6));
  assert(letterbox(0,2.37)<letterbox(0,16/9));
});
