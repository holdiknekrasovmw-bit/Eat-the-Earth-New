import test from 'node:test';
import assert from 'node:assert/strict';
import {DoubleSide,Object3D,Mesh,MeshBasicMaterial,Raycaster} from 'three/webgpu';
import {makeNeighbor} from '../src/neighbor-rig.js';
import {seats,partyPose} from '../src/party-acting.js';
import {shadows} from '../src/figure-shadows.js';
import {picnicKit} from '../src/birthday-props.js';
import {hatLift,hatLands,back} from '../src/film-timing.js';
import {partyHat} from '../src/party-hat.js';

// Test the animated hair itself. A head bounding box includes the nose,
// fringe and bun, which can easily hide a gap above the crown.
test('fitted party hat rims follow the animated hair while worn',()=>{
  const checked=new Set(),ray=new Raycaster(),kit=picnicKit();
  const mat=new MeshBasicMaterial({side:DoubleSide});
  for(const player of ['dot','hal','mack','nia']){
    const ids=seats(player);
    for(const [seat,id] of ids.entries()){
      const label=id+' at '+seat;
      if(checked.has(label))continue;
      checked.add(label);
      const actor=makeNeighbor(id,null,true);
      const follow=partyHat(actor.head,kit,id,seat);
      const shell=actor.head.getObjectByName('Fitted paper cone');
      const rim=shell.geometry.attributes.position;
      const profile=actor.head.getObjectByName('Profile');
      const dye=shadows[id+'Birthday']??shadows[id];
      assert.equal(atob(dye.Profile).length,profile.geometry.attributes.position.count);
      const hair=new Mesh(profile.geometry,mat);
      // Compare the two meshes in head-local millimetres.
      const offset=shell.parent.position;
      assert.equal(shell.parent.parent,actor.head);
      for(const t of [1.55,6.44,16.94,23.35,28.47,38.77]){
        actor.pose(partyPose(id,seat,t,ids));follow();
        ray.ray.direction.set(0,-1,0);
        for(let j=0;j<64;j++){
          ray.ray.origin.set(offset.x+rim.getX(j),650,offset.z+rim.getZ(j));
          const crown=ray.intersectObject(hair,false)[0];
          assert.ok(crown,label+' at '+t+'s, missing crown '+j);
          const gap=offset.y+rim.getY(j)-crown.point.y;
          assert.ok(gap<=0,label+' at '+t+'s, rim '+j+' floats '+gap+' mm');
        }
      }
    }
  }
  mat.dispose();kit.dispose();
  assert.equal(checked.size,6);
});

test('the beam takes one hat, which bounces onto the officer and stays missing on the street',t=>{
  const kit=picnicKit();
  t.after(()=>kit.dispose());
  for(const id of ['hal','mack']){
    const actor=makeNeighbor(id,null,true);
    const move=partyHat(actor.head,kit,id,0);
    const cap=actor.head.getObjectByName('Fitted paper cone').parent;
    move(1);
    const rest=cap.position.clone();
    move(hatLift+.54);
    assert(cap.visible&&cap.position.distanceTo(rest)>100);
    move(back+.6);
    assert(!cap.visible);
    move(1);
    assert(cap.visible&&cap.position.equals(rest));
  }
  const head=new Object3D(),move=partyHat(head,kit,'guest',0);
  const cap=head.getObjectByName('Fitted paper cone').parent;
  move(15.7);
  assert(!cap.visible);
  move(hatLands);
  assert(cap.visible);
  const rest=cap.position.y;
  move(hatLands+.1);
  const first=cap.position.y;
  move(hatLands+.25);
  assert(first>cap.position.y&&cap.position.y>rest);
  move(hatLands+1);
  assert(cap.visible&&cap.position.y===rest);
});
