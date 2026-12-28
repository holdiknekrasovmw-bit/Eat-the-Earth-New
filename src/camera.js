import { clamp, mix, sCurve } from './lib.js';

// Position, point of interest and vertical field of view. The moving shots
// interpolate in world space so nearby objects move against the skyline.
export const views=[
  [1.977,1.149,12.008, 2.247,.895,11.788,76],       // The red hatchback
  [-.18,1.53,23.43, .13,2.76,5.51,54],         // Up the block
  [6.91,1.74,18.66, 8.36,2.47,6.35,60],        // On the sidewalk
  [5.39,1.2,3.55, 8.34,.836,5.045,34],         // The bicycle
  [6.1,1.62,13.25, 10.93,2.1,5.18,61],         // The picket fence
  [41,1.62,46.2, 40.77,2.68,17,61],           // Maple Court
  [-6.71,1.78,3.21, -14.45,2.31,12.73,60],     // The opposite side
  [-11.5,1.41,17.22, -16.9,1.29,15.42,48],    // Home workshop
  [-40.07,1.62,-36.4, -42.367,2.578,-13.5,64]          // Willow Court
];

// Portrait crops favor the subject, rather than the midpoint of the street.
export function compose(pose,view,aspect){
  const narrow=sCurve(clamp((1.32-aspect)/.84,0,1));
  if(narrow===0)return pose;
  const focus=[
    [2.247,.895,11.788,78],[1.55,2.93,6.22,78],[8.93,2.24,6.43,81],
    [8.34,.89,5.04,76],[11.71,2.08,5.98,78],[40.77,2.76,17,75],
    [-15.1,2.27,9.94,77],[-17.4,1.29,15.59,83],[-42.367,2.64,-13.5,75]
  ][view-1];
  const p=pose.slice();
  for(let i=0;i<4;i++)p[i+3]=mix(p[i+3],focus[i],narrow);
  return p;
}

// Each movement has its own length and a shallow curved rail.
// [view, seconds, position travel, gaze travel, lateral arc]
const cuts=[
  [2,4.4,[-.62,-.09,-5.6],[-.22,-.44,-3.3],.12],
  [1,4.4,[1.87,-.18,.89],[-.27,-.55,-.58],.17],
  [3,3.8,[.12,-.16,-2.56],[.91,-.18,-.91],.09],
  [5,3.6,[.52,-.3,-2.77],[1.86,.12,.1],.16],
  [4,4.2,[-.32,.51,1.68],[.06,-.09,.08],-.12],
  [9,3.7,[-.51,.07,2.62],[-1.66,-.04,2.19],.07],
  [7,3.7,[-.26,-.16,3.02],[-.08,-.22,1.68],-.12],
  [8,3.6,[-1.45,.25,-.69],[-.23,-.02,.35],.06],
  [6,4.6,[1.34,.6,-2.28],[-.36,1.98,.14],.1]
];
export const duration=cuts.reduce((s,c)=>s+c[1],0);
export function tracking(seconds){
  let t=((seconds%duration)+duration)%duration;
  for(const [number,length,travel,gaze,bow] of cuts){
    if(t>=length-1e-8){t-=length;continue}
    // Keep the wide establishing shot on the tour.
    const pose=number===1?[-.812,1.32,13.45,3.94,1.05,9.74,44]:views[number-1].slice();
    const u=clamp(t/length,0,1);
    const k=mix(u,sCurve(u),.19)-.5;
    const linear=Math.hypot(travel[0],travel[2]);
    for(let i=0;i<3;i++){pose[i]+=k*travel[i];pose[i+3]+=k*gaze[i]}
    pose[0]-=bow*travel[2]*4*k*k/linear;
    pose[2]+=bow*travel[0]*4*k*k/linear;
    return {pose,number};
  }
  return {pose:views[1],number:2};
}
