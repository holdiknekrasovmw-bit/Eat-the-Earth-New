import {clamp,fade,mix} from './scalar.js';
import {planetRadius as R,walkUnit} from './dimensions.js';

// Every model, the walking stride, the body and the fork use metres.
const gauge=s=>1+.29*fade(1.8,14,s)+.67*fade(12,68,s);
// The player stays on the surface. Beyond the valley, swallowed cake
// adds more to the width of the cut than it adds to the length of a leg.
// The same body length drives the hands, footsteps, lens and HUD. Both
// curves are smooth, strictly increasing, and have no maximum tier.
const appetite=s=>(1+(Math.max(0,s/R-.05)/.1725)**3)**.795;
// Give the player a little more reach between the cake server and the
// shovel. Only new cuts change. The volume needed for any given size,
// including the mass already earned by returning players, stays exact.
const townReach=s=>1+.045*fade(2.75,4.75,s)*(1-fade(7.25,12,s));
// The final strokes can already span a continent. Ease the natural
// flare of the fork into the curvature of the remaining cake.
export const biteSize=(s,unit=1)=>s*gauge(s*unit)*townReach(s*unit)*appetite(s*unit)**.84*(1-.244*fade(.051*R,.284*R,s*unit));

// A solo player's fork used to outgrow the mountains in a handful of
// strokes. Spread those servings over the approach to space. These are
// volume ratios, so the linear span changes by their cube root. The
// absolute span keeps growing, including through the steepest section.
// Leave the established co-op curve, stored cuts, score and size alone.
const portions=[
  [13,1],[22,1.4],[40,1.98],[90,2.34],[250,2.76],[950,3.95],
  [3500,5.8],[15000,9.5],[130000,13.5],[600000,13.5],
  [1500000,6.25],[2350000,3.4],[3280000,1]
].map(([size,count])=>[Math.log(size),-Math.log(count)/3]);
export function servingSize(s,unit=1,players=1){
  const span=biteSize(s,unit);
  const size=s*unit;
  if(players>1)return span;
  // Solo players reach the cake server at ~2.91× and the carving fork
  // at ~4.32×. Widen new servings between them, not the saved cuts.
  if(size>3&&size<4.3)return span*(1+.08*fade(3,3.35,size)*fade(4.3,3.8,size));
  if(size<=13||size>=3280000)return span;
  const at=Math.log(size);
  let i=1;
  while(at>portions[i][0])i++;
  const [a,x]=portions[i-1],[b,y]=portions[i];
  return span*Math.exp(mix(x,y,fade(a,b,at)));
}

// Spend more of the run between roof and ridgeline height. The steepest
// drop in cake per doubling comes as the player outgrows the foothills.
// Interpolate in log space so swallowing never switches the camera or
// snaps the player to a new size. Preserve the first bites and end size.
const curve=[
  [1.4,1],[2.4,2.8],[4.9,9.95],[9,22.95],[12,23.2],[22,21.10],
  [60,16.35],[180,12.3],[400,7.6],
  [900,3.4],[3500,1.95],[30000,1.02],[300000,.54],[900000,.47],
  [1700000,.72],[3250000,1]
].map(([s,m])=>[Math.log(s),Math.log(m)]);
function density(at){
  if(at<=curve[0][0]||at>=curve.at(-1)[0])return 1;
  let i=1;
  while(at>curve[i][0])i++;
  const [a,x]=curve[i-1],[b,y]=curve[i];
  return Math.exp(mix(x,y,fade(a,b,at)));
}
function capacity(s){
  if(s<=1.4)return s**.09;
  const at=Math.log(s);
  const town=fade(Math.log(1.4),Math.log(9),at);
  const valley=fade(Math.log(15),Math.log(72),at);
  const region=fade(Math.log(71),Math.log(1250),at);
  const world=fade(Math.log(.17*R),Math.log(.513*R),at);
  const local=(1+11*town)*Math.min(15,s)**.09+3*valley+4.5*region;
  return density(at)*Math.exp(mix(Math.log(local),Math.log(2.20),world));
}
// Keep the measured volume additive. Splitting a bite or changing perks
// cannot buy extra growth for the same amount of cake.
export const bodyVolume=s=>810*s**3*appetite(s)**3.09*gauge(s)**3*capacity(s);
export function heightFor(volume){
  if(volume<=bodyVolume(1.4))return (volume/810)**(1/3.09);
  let a=1.4,b=Math.cbrt(volume/810);
  for(let n=0;n<57;n++){
    const s=(a+b)*.5;
    if(a===s||b===s)break;
    if(bodyVolume(s)<volume)a=s;else b=s;
  }
  return (a+b)*.5;
}
// Invert mass independently of the camera. This also converts the saved
// size from the first planet build without altering any recorded cuts.
export function surfaceSize(massLength){
  if(massLength<=600)return massLength;
  let a=600,b=massLength;
  for(let n=0;n<52;n++){
    const s=(a+b)*.5;
    if(s*appetite(s)<massLength)a=s;else b=s;
  }
  return (a+b)*.5;
}
// Each bite keeps its actual volume and energy. More hands share the
// growth curve and the two regional unlock meters. At four seats each
// player eats about 86% of a solo route while the team is small.
// Calibrate on the actual street-to-planet playthrough. A fixed-volume
// model misses how quickly upgraded tools can clear the valley.
export const partyCost=players=>Number.isInteger(players)&&players>=2&&players<=4?players**.89:1;
const taperMass=bodyVolume(120000);
function sharedMass(mass,bite,cost){
  // In units of taperMass, x + (cost-1)x/(1+x) is the volume needed
  // for body mass x. Its slope falls smoothly from cost to one. Invert
  // after adding the bite, so splitting a serving or changing seats can
  // never earn free growth. At Earth scale the fork keeps its full reach.
  const x=mass/taperMass;
  const paid=x+(cost-1)*x/(1+x)+bite/taperMass;
  const gap=cost-paid,root=Math.sqrt(gap*gap+4*paid);
  return taperMass*(gap>=0?2*paid/(root+gap):(root-gap)*.5);
}
export function growth({unit},size,volume,players=1){
  if(!(volume>0))return size;
  const mass=bodyVolume(size*unit),bite=volume*unit**3,cost=partyCost(players);
  return Math.max(size,heightFor(cost===1?mass+bite:sharedMass(mass,bite,cost))/unit);
}

// Leg scale and the lowest point of a reach stay independent of the eyes.
export function stance(s,low=false){
  const human=low?.512:1.149,tall=low?.314:.453;
  const k=Math.max(0,s-400);
  const extra=(human-tall)*(1-fade(1,5,s));
  return tall/(1+(k/(.1575*R))**2)**.375+extra/Math.max(1,s);
}
// Restore the standing height at every scale. Preserve the authored
// headlight shot at spawn, then grow smoothly into the full stance.
export function upright(s){
  const k=Math.max(0,s-400),tall=.453+.513/(1+(k/850)**1.35);
  return tall/(1+(k/(.1575*R))**2)**.375+(1.459-tall)*(1-fade(1,5,s))/Math.max(1,s);
}
export function posture(s,low){
  if(low)return stance(s,true);
  if(s>=2.5)return upright(s);
  return mix(stance(s),upright(s),fade(1.12,2.5,s));
}
export function stride(s,unit,low,run,touch){
  const height=s*unit;
  const rate=low?.95:run?4.4:touch?1.78:1.67;
  return rate*walkUnit(height)/unit;
}

// Linear travel between short acceleration and braking ramps. 
export function absorbed(t){
  const x=clamp(t,0,1),edge=.19,rate=1/(1-edge);
  if(x<edge)return x*x*rate/(2*edge);
  if(x>1-edge)return 1-(1-x)**2*rate/(2*edge);
  return (x-edge*.5)*rate;
}
