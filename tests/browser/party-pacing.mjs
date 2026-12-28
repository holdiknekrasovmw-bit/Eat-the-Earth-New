// Estimate simultaneous play on an existing single-player route. Run
// from the project root with the .json summary written by marathon.cjs.
// This does not simulate collisions or waiting for another player.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {bodyVolume,partyCost} from '../../src/growth.js';

const data=JSON.parse(readFileSync(process.argv[2],'utf8'));
const {entries,bites,ratio,seconds}=data;
assert.equal(entries.filter(e=>!e.miss).length,bites);
assert.equal(ratio,1,'Complete the journey before estimating shared time');
const rows=[];
for(let players=1;players<=4;players++){
  const cost=partyCost(players),taper=bodyVolume(120000);
  let wall=0,prior=0,mass=bodyVolume(1),total=0;
  const stats={players};
  for(const e of entries){
    const next=bodyVolume(e.s);
    // Difference quotient of the cumulative mass paid by a party.
    // At large sizes a forkful increasingly counts at its full volume.
    const effort=1+(cost-1)/((1+mass/taper)*(1+next/taper));
    wall+=effort*(e.clock-prior)/players;
    if(!e.miss)total+=effort;
    prior=e.clock;mass=next;
    if(e.s>=9)stats['9x']??=Math.round(wall/60);
    if(e.span>=1000)stats['1 km bite']??=Math.round(wall/60);
  }
  if(players===1)assert(Math.abs(wall-seconds)<.02*seconds);
  rows.push({...stats,minutes:Math.round(wall/60),teamBites:Math.round(total),each:Math.round(total/players)});
}
console.log('The first row is the recorded solo run. The other rows assume everyone eats at that pace without waiting or overlap.');
console.table(rows);
