import test from 'node:test';
import assert from 'node:assert/strict';
import {partyPose,seats,delivery} from '../src/party-acting.js';
import {eyeLine} from '../src/party-beats.js';
import {makeNeighbor} from '../src/neighbor-rig.js';
import {aboard,back,filmLength} from '../src/film-timing.js';
import {voiceAt} from '../src/party-lines.js';

test('attention shifts eyes first, then the head and chest, even during an interrupted turn',()=>{
  const ids=seats('dot');
  const look=t=>eyeLine('hal',0,t,ids);
  const a=look(6.19),b=look(6.24),c=look(6.38);
  assert(Math.abs(a.eyes-b.eyes)>.4);
  assert(Math.abs(a.look-b.look)<.002); // The head has not started turning yet.
  assert(c.look-b.look>.12);
  assert(Math.abs(b.twist-c.twist)<.04);
  for(const player of ['hal','mack','dot','nia']){
    const group=seats(player);
    for(const [i,id] of group.entries()){
      let prev=eyeLine(id,i,0,group);
      for(let k=1;k<filmLength*120;k++){
        const cur=eyeLine(id,i,k/120,group);
        assert(Math.abs(prev.look-cur.look)<.06);
        assert(Math.abs(prev.twist-cur.twist)<.027);
        assert(Math.abs(prev.pitch-cur.pitch)<.056);
        prev=cur;
      }
    }
  }
});

test('all six guest and role combinations keep the shoulders, hands and head continuous on camera',()=>{
  const covered=new Set();
  const shots=[[0,aboard],[back,filmLength]];
  for(const player of ['dot','hal','nia','mack']){
    const ids=seats(player);
    for(const [i,id] of ids.entries()){
      const role=id+i;
      if(covered.has(role))continue;
      covered.add(role);
      const a=makeNeighbor(id,null,true);
      const joints=[[a.head,7],[a.chest,3],[a.tool.grip,11]];
      for(const arm of a.limbs)joints.push([arm.upperArm,8],[arm.forearm,10],[arm.palm,12]);
      const previous=new Map(joints.map(([node])=>[node,node.quaternion.clone()]));
      for(const [from,to] of shots){
        const first=Math.floor(from*60);
        for(let frame=first;frame<=Math.ceil(to*60);frame++){
          const t=frame/60;
          a.pose(partyPose(id,i,t,ids));
          for(const [node,max] of joints){
            const q=node.quaternion,last=previous.get(node);
            if(frame!==first){
              const angle=last.angleTo(q)*180/Math.PI;
              assert(angle<max,role+' at '+t+'s moved '+angle+'°');
            }
            last.copy(q);
          }
        }
      }
    }
  }
  assert.equal(covered.size,6);
});

test('talking has separate lip shapes and a small overlap in the greeting',()=>{
  const values=new Set();
  let overlap=false;
  for(let n=0;n<120;n++){
    const t=voiceAt.hello+n/60;
    if(delivery(0,t).open>.1&&delivery(2,t).open>.1)overlap=true;
  }
  for(let n=0;n<160;n++){
    const {round,wide}=delivery(2,voiceAt.hello+n/60);
    if(round>.28)values.add('round');
    if(wide>.28)values.add('wide');
  }
  assert(overlap);
  assert.equal(values.size,2);
});

test('every cast reaches, ducks and signals through liftoff, then reacts to the landing',()=>{
  // Measure the animated joints in millimeters, including arm length and
  // shoulder travel. A hand can be raised in the script but hidden in a pose.
  const seen=new Set();
  for(const player of ['hal','mack','dot','nia']){
    const ids=seats(player);
    for(const [i,id] of ids.entries()){
      if(seen.has(id+i))continue;
      seen.add(id+i);
      const actor=makeNeighbor(id,null,true);
      function frame(t){
        const pose=partyPose(id,i,t,ids);
        actor.pose(pose);
        return {hand:actor.limbs[1].palm.position.clone(),head:actor.head.position.clone(),jaw:pose.acting.open};
      }
      const seated=frame(7.5),start=frame(13.68),pull=frame(14.4),late=frame(15);
      const impact=frame(back+1.08),recover=frame(back+2.3);
      assert(start.jaw>.45&&impact.jaw>.45&&recover.jaw<impact.jaw,id);
      if(i===0){
        assert(pull.hand.y>pull.head.y&&late.hand.z>seated.hand.z+390,'reach for the player');
        assert(recover.head.z>impact.head.z+135,'lean back over the table');
      }else if(i===1){
        assert(start.head.y<seated.head.y-160&&start.hand.x<0,'duck behind the arm');
        assert(recover.head.y>impact.head.y+130&&impact.hand.x<0,'rise from cover');
      }else{
        assert(start.hand.x>late.hand.x+210&&pull.hand.y>pull.head.y,'signal overhead');
        assert(impact.hand.x>recover.hand.x+310,'pull the hand back toward the face');
      }
    }
  }
  assert.equal(seen.size,6);
});
