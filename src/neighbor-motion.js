// Pose clips are evaluated from an absolute time. Seeking, stopping,
// exporting a portrait and replaying the same take all use the same rig.
import {clamp,fade,mix} from './scalar.js';

// A monotonic cubic track. Flatten tangents at reversals, carry velocity
// through the intermediate poses and let the two endpoints rest.
export function track(points){
  const n=points.length;
  const slopes=points.slice(1).map(([x,y],i)=>(y-points[i][1])/(x-points[i][0]));
  const v=points.map((_,i)=>{
    const a=slopes[i-1],b=slopes[i];
    return a*b>0?2*a*b/(a+b):0;
  });
  return t=>{
    if(t<=points[0][0])return points[0][1];
    for(let i=1;i<n;i++){
      const [end,b]=points[i];
      if(t>end)continue;
      const [start,a]=points[i-1],d=end-start,k=(t-start)/d;
      return a+(b-a)*k*k*(3-2*k)+d*k*(1-k)*(v[i-1]*(1-k)-v[i]*k);
    }
    return points[n-1][1];
  };
}

// A short, symmetric shutter on a pose curve. Explicit time sampling
// keeps the same overlap on a slow frame, in a replay or when seeking.
// Only use for soft gestures, never a planted foot or contact marker.
export function gesture(points,span=.019){
  const at=track(points);
  return t=>{
    const h=Math.min(span,.5*Math.max(0,Math.min(t,1-t)));
    return (at(t-2*h)+4*at(t-h)+6*at(t)+4*at(t+h)+at(t+2*h))/16;
  };
}

// A walk of a few steps along a fixed heading, in millimetres.
// The group shares a destination but each person takes their own steps.
export const motion={
  hal: {lead:-1,step:454,spread:143,toe:.094,roll:.90,lift:.87, sway:54,drop:40,rise:20,lean:.052,twist:.099,pace:2.40,action:3.12},
  nia: {lead:-1,step:561,spread:68,toe:.021,roll:1.06,lift:1.08,sway:29,drop:30,rise:23,lean:.029,twist:.136,pace:2.02,action:2.57},
  mack:{lead: 1,step:598,spread:86,toe:.088,roll:.99,lift:1.13,sway:43,drop:51,rise:29,lean:.106,twist:.134,pace:1.89,action:3.10},
  dot: {lead: 1,step:352,spread:105,toe:.163,roll:.75,lift:.70, sway:41,drop:29,rise:16,lean:.036,twist:.086,pace:2.84,action:3.36}
};
export const walkDuration=d=>.82+d/1070;
export function journeyAt(time,length){
  const duration=walkDuration(length);
  const start=.145,ease=.48;
  const side=t=>ease*(t**3-.5*t**4);
  const x=clamp(time-start,0,duration-2*start),remaining=duration-2*start-x;
  const travel=x<ease?side(x/ease):remaining<ease?duration-2*start-ease-side(remaining/ease):x-.5*ease;
  return {length,travel:length*travel/(duration-2*start-ease),fraction:clamp(time/duration,0,1)};
}

// The outsole is curved at the toe and heel. Integrate the horizontal
// rolling distance of the ankle from the rotating contact point. A shoe
// can roll over the ball of the foot without skating or sinking.
function soleArc(c){
  const zScale=c.id==='hal'?1.24:1.09,yScale=c.ankle*.012;
  const hull=[[215,15],[211,12],[201,7],[184,2],[160,0],[-32,0],[-55,1],[-69,4],[-76,6]];
  if(c.id==='mack')hull.push([181,0],[-61,0]);
  const y=[],z=[0],step=.002;
  for(let i=0;i<=410;i++){
    const a=(i-154)*step,s=Math.sin(a)*zScale,h=Math.cos(a);
    y[i]=Math.max(...hull.map(([u,v])=>(c.ankle-v*yScale)*h+u*s));
    if(i)z[i]=z[i-1]+.5*(y[i]+y[i-1])*step;
  }
  const at=(arr,angle)=>{
    const u=clamp(154+angle/step,0,409.99),i=Math.floor(u);
    return mix(arr[i],arr[i+1],u-i);
  };
  return {rise:a=>at(y,a)-c.ankle,travel:a=>at(z,a)-z[154]};
}

const roll=track([[-.32,0],[-.085,.031],[.075,.162],[.191,.342],[.323,.415],[.53,.208],
  [.705,-.025],[.86,-.169],[.95,-.158],[1.088,-.033],[1.217,0]]);
const clearance=track([[.12,0],[.26,13],[.44,47],[.615,61],[.716,56],[.832,36],[.971,0]]);
const tau=Math.PI*2;
const shortest=(x,y)=>Math.min(x,y)-Math.max(0,18-Math.abs(y-x))**2/72;

// The weight-bearing shoe sits under the supporting hip. The free
// leg can point out, trail behind, or bend forward in a resting pose.
const poses={
  hal: {shoes:[[-185,-96,-.094],[178,52,.393]],hip:23,twist:.14,tilt:.047},
  nia: {shoes:[[-206,-142,-.16],[103,55,.433]],hip:48,twist:.21,tilt:.092},
  mack:{shoes:[[-208,84,-.274],[103,-126,.151]],hip:46,twist:-.129,tilt:.103},
  dot: {shoes:[[-114,-33,-.418],[148,63,.169]],hip:-27,twist:-.189,tilt:-.056}
};

export function locomotion(c,waist,limbs){
  const m=motion[c.id],arc=soleArc(c);
  const hal=c.id==='hal',nia=c.id==='nia',mack=c.id==='mack',dot=c.id==='dot';
  const {shoes,hip:shiftX,twist,tilt}=poses[c.id];
  const hips=limbs.map(l=>l.hip.clone());
  const footPlan=(k,s,n,length,spacing)=>{
    if(k<0||k>=n-1){
      const [x,z,yaw]=shoes[s>0?1:0];
      return [x,(k<0?0:length)+z,yaw];
    }
    return [m.spread*s,spacing*(k+1)-8,s*m.toe];
  };
  return function feet(step,amount,route,breath,dip,bend,strideScale=1){
    const n=route?Math.max(2,Math.ceil(route.length/m.step-.18)):Infinity;
    const spacing=route?route.length/n:m.step*strideScale;
    const u=route?route.fraction*(n+1.72)-.36:step*m.pace+.17*c.phase;
    const closer=n+1-u;
    const ease=h=>Math.max(0,h+.25)**2/3;
    // A short first stride and an extra gathering step at the far end.
    // Transfer weight onto the last supporting shoe before stopping.
    let travel=spacing*(u<1.25&&route?ease(u):closer<1.25?n-ease(closer):u-.5);
    if(route){
      const support=shoes[m.lead<0?1:0][1],end=shoes[m.lead*(n%2?1:-1)>0?1:0][1];
      travel+=.417*support*fade(-.12,.98,u)*fade(2,.96,u);
      travel+=.414*end*fade(-.12,.98,closer)*fade(2,.96,closer);
    }
    const walk=route?fade(-.32,.67,u)*fade(n+1.32,n+.24,u):amount;
    const stride=m.lead*Math.cos(Math.PI*u)*walk;
    const support=-m.lead*Math.sin(Math.PI*(u+.082))*walk;
    const sprint=route?0:clamp((strideScale-1)/.84,0,1);
    const high=mix(Math.sin(Math.PI*(u-.105))**2,Math.cos(Math.PI*u)**2,sprint);
    const energy=route?fade(-.36,.45,u)*fade(n+1.36,n+.53,u):walk;
    const rest=1-walk;
    const rock=support*(1-.06*bend);
    const turn=m.twist*stride;
    const x=shiftX*rest+m.sway*rock-12*bend+breath*2;
    const z=-14+8*walk+7*bend;
    let y=c.waist+breath*2.6-dip+walk*(-m.drop+high*(m.rise+sprint*25));
    // Landing compression just after both feet meet the ground.
    y-=7*energy*(.5+.5*Math.cos(tau*(u-.092)))**3;
    waist.rotation.set(.018+.018*walk,turn+twist*rest,tilt*rest+.052*rock,'YXZ');
    for(let j=0;j<2;j++){
      const l=limbs[j],s=l.side,a=l.foot,hip=hips[j];
      const offset=s===m.lead?0:1;
      let k=2*Math.floor((u+.345-offset)/2)+offset;
      if(route)k=clamp(k,offset,n-(n%2===offset?0:1));
      let p=u-k;
      if(sprint){
        // Keep the outsole stationary on contact, but leave the ground
        // earlier and land later. Long running strides need a brief
        // flight phase or the planted shins pull the hips underground.
        const off=.135-.354*sprint,on=.934+.292*sprint;
        if(p<off)p=.135+.48*(p-off)/(off+.345);
        else if(p>on)p=.934+.721*(p-on)/(1.655-on);
        else p=.135+.799*(p-off)/(on-off);
      }
      const from=route?footPlan(k-2,s,n,route.length,spacing):[s*m.spread,(k-1)*spacing-8,s*m.toe];
      const to=route?footPlan(k,s,n,route.length,spacing):[s*m.spread,(k+1)*spacing-8,s*m.toe];
      const q=fade(.135,.934,p);
      const run=route?1:walk;
      const restPose=footPlan(-1,s,0,0,0);
      const amp=run*m.roll*clamp((to[1]-from[1])/(1.62*spacing),.36,1);
      const angle=roll(p)*amp;
      const yaw=mix(restPose[2],mix(from[2],to[2],q),run)+s*.057*4*q*(1-q)*amp;
      // Keep sole pressure while the knee folds. The shoe is airborne
      // only after push-off and until the next heel contact.
      const sweep=arc.travel(angle);
      const lift=clearance(p)*(1+sprint*1.26)*m.lift*run*(.41+.59*amp);
      const rollHeight=arc.rise(angle);
      const pass=fade(.34,.646,p)*fade(.873,.696,p);
      const clearanceY=Math.max(lift,0)+rollHeight*(1-pass)+pass*3*amp;
      a.position.set(
        mix(restPose[0],mix(from[0],to[0],q),run)+s*(hal?24:nia?9:15)*4*q*(1-q)*amp+Math.sin(yaw)*sweep,
        c.ankle+clearanceY,
        mix(restPose[1],mix(from[1],to[1],q)-travel,run)+Math.cos(yaw)*sweep
      );
      a.rotation.set(angle,yaw,0,'YXZ');
      l.groundClearance=clearanceY-rollHeight;
      l.planted=amp===0||p<=.12||p>=.971;
      l.roll=angle;
      hip.set(c.hip*s,0,0).applyQuaternion(waist.quaternion);
      const span=(hip.x+x-a.position.x)**2+(hip.z+z-a.position.z)**2;
      const ceiling=a.position.y-hip.y+Math.sqrt(Math.max(0,(c.thigh+c.shin-5.2)**2-span));
      y=shortest(y,ceiling);
    }
    waist.position.set(x,y,z);
    for(let j=0;j<2;j++)limbs[j].hip.copy(hips[j]).add(waist.position);
    return {u,walk,support,rest,turn,stride,high,energy,m,travel,delta:route?travel-route.travel:0};
  };
}

