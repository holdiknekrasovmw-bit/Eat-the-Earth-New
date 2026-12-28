import * as T from 'three/webgpu';
import {V,rng,clamp,mix,fade,TAU} from './lib.js';
import {spongeOf} from './portions.js';

// Repeatable at a point, including undo and replay. Don't tie every first
// bite in the neighborhood to the same contour or the same wrist angle.
export function fractureSeed(p,sequence){
  const x=Math.round(p.x*2000),y=Math.round(p.y*2000),z=Math.round(p.z*2000);
  let k=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)^Math.imul(sequence+1,1103515245);
  k=Math.imul(k^(k>>>16),0x45d9f3b);
  return (k^(k>>>15))>>>0;
}

// On a large stroke the axis-aligned box can overlap the entire town
// although the actual torn edge lies kilometres away. Reject only small
// bounds with room for the cutter's rough rim, shear, and seam allowance.
export function clearOf(tool,box){
  const {min:a,max:b}=box;
  const xx=b.x-a.x,yy=b.y-a.y,zz=b.z-a.z,d2=xx*xx+yy*yy+zz*zz;
  if(d2>tool.r*tool.r*.58)return false;
  const d=tool.distance((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5);
  const width=Math.sqrt(d2);
  return d>Math.min(1.56*width+.153*tool.r,6.1*width+.032*tool.r);
}
const samples=256;
// Tool footprints are expressed in the working plane of the actual
// blade. A saved stroke without a tool keeps the original torn shape.
// The outline, depth law and roughness go through the same solid used
// for meshing, volume, collision, contact and save replay.
const profiles={
  mint:  {x:1.04,y:.50,p:5.4,depth:.42,curve:3.2,grain:.66,tear:.15},
  cherry:{x:.724,y:.96,p:2.1,depth:.82,curve:1.9,grain:.61,tear:.13},
  honey: {wedge:true,depth:.872,curve:4.7,grain:.56,tear:.10},
  plum:  {x:.64,y:.64,p:2,depth:1.18,curve:6.6,grain:.45,tear:.083},
  tongs: {x:.708,y:.713,p:6.2,depth:.82,curve:6.35,grain:.75,tear:.17},
  scoop: {x:.893,y:.893,p:2,depth:.925,curve:2,grain:.48,tear:.085},
  tide:  {x:1.023,y:.738,p:2.25,depth:1.01,curve:2.2,grain:.66,tear:.147},
  ember: {x:.445,y:1.24,p:3.65,depth:.93,curve:3.8,grain:.62,tear:.104},
  // Keep all earlier solids above for physical replay. New cuts use
  // the actual serving surface, while old saves retain their contours.
  knife: {x:1.024,y:.472,p:3.6,depth:.46,curve:3.6,grain:.58,tear:.124},
  spoon: {x:.834,y:1,p:2,depth:.942,curve:2.23,grain:.63,tear:.123},
  carve: {x:.716,y:.86,p:2.45,depth:1.092,curve:3.07,grain:.98,tear:.55},
  grip:  {x:.831,y:.808,p:4.4,depth:.902,curve:4,grain:.74,tear:.17},
  slab:  {x:1.046,y:.82,p:7.57,depth:.711,curve:4.28,grain:.58,tear:.107},
  ladle: {x:.963,y:.955,p:2.08,depth:1.096,curve:2.1,grain:.61,tear:.11},
  spade: {x:1.02,y:.962,p:3.41,depth:1.062,curve:3.2,grain:.67,tear:.147},
  melon:   {x:1,y:1,p:2,depth:1,curve:2,grain:0,tear:0},
  pizza:   {x:.48,y:1.30,p:6,depth:.981,curve:4.6,grain:.14,tear:.018},
  icecream:{x:1.121,y:1.134,p:2.13,depth:1.14,curve:2.14,grain:.217,tear:.052},
  whisk:   {x:1.146,y:1.146,p:2,depth:1.205,curve:2.55,grain:.48,tear:.09},
  star:    {depth:1.154,curve:6,grain:.047,tear:.012},
  golden:  {x:1.016,y:1.094,p:3.4,depth:1.032,curve:3.11,grain:.87,tear:.20}
};
const starSlope=(1/.51-Math.cos(TAU/10))/Math.sin(TAU/10);
function outline(shape,c,s,angle,phase){
  if(shape===profiles.star){
    // Fold onto a single tip-to-valley edge. Intersect a radial ray
    // with the straight lip, keeping one point toward the top of the cut.
    const a=Math.acos(Math.max(-1,Math.min(1,Math.sin(5*angle))))/5;
    return 1.316/(Math.cos(a)+starSlope*Math.sin(a));
  }
  if(shape.wedge)return 1/Math.max(-s/.697,(Math.abs(c)+.568*s)/.672);
  const radius=Math.pow(Math.abs(c/shape.x)**shape.p+Math.abs(s/shape.y)**shape.p,-1/shape.p);
  if(shape===profiles.ember)return radius*(1+.057*Math.cos(14*angle+phase));
  if(shape===profiles.cherry||shape===profiles.spoon)return radius*(1+.105*s);
  if(shape===profiles.carve)return radius*(1-.135*Math.cos(6*angle)*Math.max(0,s)**2);
  if(shape===profiles.knife)return radius*(1-.106*c);
  if(shape===profiles.spade)return radius*(1+.099*s-.066*Math.cos(3*angle));
  if(shape===profiles.whisk)return radius*(1+.112*Math.sin(6*angle)+.023*Math.sin(12*angle));
  if(shape===profiles.golden)return radius*(1-.245*Math.cos(2*Math.PI*c)**6*Math.max(0,s)**2);
  return radius;
}
// The angular knots and metal outlines are identical across strokes.
// Keep the original double precision until the torn rim goes into the
// Float32 table. Ember alone rotates its scallops with the cut angle.
const cosine=new Float64Array(samples),sine=new Float64Array(samples);
for(let j=0;j<samples;j++){
  const a=TAU*j/samples;
  cosine[j]=Math.cos(a);sine[j]=Math.sin(a);
}
const outlines=new Map();
function template(shape){
  if(!shape||shape===profiles.ember)return null;
  let values=outlines.get(shape);
  if(!values){
    values=new Float64Array(samples);
    for(let j=0;j<samples;j++)values[j]=outline(shape,cosine[j],sine[j],TAU*j/samples,0);
    outlines.set(shape,values);
  }
  return values;
}
// Sample the remaining web of cake between this touch and nearby
// damage. A thin lip breaks away in one piece instead of leaving a
// perfect row of rings. Store just the directions and reach of the rips.
function bridges(o,w,h,n,r,prior){
  const out=[],v=V(),d=V(),q=V();
  for(const cut of prior){
    v.subVectors(cut.o,o);
    if(v.lengthSq()>12*r*r||Math.abs(v.dot(n))>r*1.36)continue;
    const x=v.dot(w),y=v.dot(h),l=Math.hypot(x,y);
    if(l<r*.31)continue;
    d.copy(w).multiplyScalar(x/l).addScaledVector(h,y/l);
    let near=0;
    for(let i=2;i<=16;i++){
      q.copy(o).addScaledVector(d,r*i*.091);
      if(cut.distance(q.x,q.y,q.z)<0){near=i*.091;break}
    }
    if(!near)continue;
    out.push([x/l,y/l,near,cut.seed]);
  }
  out.sort((a,b)=>a[2]-b[2]);return out.slice(0,3);
}

// The entry point is the contact under the crosshair. The leading edge
// reaches further into the cake and slightly across the face. At hand
// scale use that measured offset, in metres at the grip, to pull the cut
// towards the steel. The unpierced heel yields less than the leading lip.
// Profiles list the usual depth at the leading edge, projected width
// between the two outer rails, side and fore/aft room, and torn depth.
// Wide serving heads have room behind their narrow leading rails.
const purchase={
  dessert:[.021,.022,.949,.943,.703],
  mint:   [.020,.006,.888,.888,.384],
  cherry: [.015,.007,.825,.868,.679],
  honey:  [.019,.003,.876,.861,.681],
  plum:   [.033,.020,.951,.918,.927],
  tongs:  [.017,.012,.842,.844,.625],
  scoop:  [.019,.064,.932,.915,.6],
  tide:   [.015,.013,.934,.913,.834],
  ember:  [.021,.025,.957,.949,.851]
};
function workingEdge(stroke){
  // Saved strokes without an edge must keep their exact original solids.
  if(!stroke.edge)return null;
  const id=stroke.tool||'dessert',limits=purchase[id];
  if(!limits)return null;
  // The first mouthfuls must fit the metal. As the growing fork
  // folds larger servings, ease back into the wider growth curve.
  const blend=1-fade(1.4,4.8,stroke.body||1);
  if(!blend)return null;
  const [across,along,drive,width]=stroke.edge;
  const [embed,span,sx,sy,deep]=limits;
  const depth=clamp(drive/embed,.27,1.51)-1;
  const spread=clamp(width/span,.42,1.26)-1;
  const firm=stroke.held ? .059 : 0;
  return {blend,across,along,
    x:sx*(1+.162*spread+.066*depth+firm*.49),
    y:sy*(1+.089*depth+firm*.53),
    depth:deep*(1+.362*depth+firm)};
}

// The rim lives in the plane of the tine row and the direction of the
// stroke. Independent failure at the two shoulders and under each prong
// gives shallow scrapes, broad flakes and tapered pulls different lips.
function rim(rnd,r,material,stroke,links,edge,pattern){
  const shape=profiles[stroke.form||stroke.tool];
  const {press=.76,cant=0,pull=0,twist=0,held=false}=stroke;
  const base=spongeOf(material);
  const dry=['roll','birthday','vanilla','cocoa'].includes(base);
  const sticky=['caramel','berry','velvet'].includes(base);
  const crumble=dry?1.17:sticky?.91:1;
  const load=clamp(.52*press+.34*rnd()+(held?.15:0),.21,1);
  const sweep=clamp(rnd()+pull*.23+.045*(press-.73),0,1);
  const long=fade(.61,.966,sweep),shallow=fade(.44,.085,sweep);
  const across=rnd.range(.8,1.055)-.256*long+.112*shallow;
  const split=clamp(.34*cant+rnd.range(-.18,.18)+.117*twist,-.26,.26);
  const tail=rnd.range(.38,.75)+.155*load-.26*shallow+.28*long;
  const nose=rnd.range(.62,1.04)+.315*long-.294*shallow+.17*Math.abs(pull);
  const taper=rnd.range(-.27,.22)+(sticky?-.07:0);
  const flank=rnd.range(-.31,.31)+twist*.22;
  const power=rnd.range(1.36,4.14)+(dry?.42:0);
  // Localized chips and pulled strands. Their width follows the cake,
  // while grain and direction remain coherent as the tool cuts deeper.
  const count=rnd.int(4,9);
  const chips=new Float64Array(4*count);
  for(let j=0;j<count;j++){
    const a=rnd()*TAU,i=4*j;
    chips[i]=Math.cos(a);chips[i+1]=Math.sin(a);
    chips[i+2]=rnd.range(9,67);chips[i+3]=rnd.range(-.266,.189)*crumble*(shape?.grain??1);
  }
  const side=rnd()<.5?-1:1;
  const clip=rnd.range(.54,1.13),cutAngle=rnd.range(-1.08,1.08);
  const cx=side*Math.cos(cutAngle),cy=Math.sin(cutAngle);
  const pitch=.007486*(stroke.pitchScale||1)*(stroke.unit||1)/r;
  const wide=fade(4,18,stroke.biteScale||1);
  const teeth=Array.from({length:4},(_,i)=>[(i-1.5)*pitch,rnd.range(.072,.255)*crumble]);
  // The main thread already sampled this stroke. Still advance the seeded
  // generator above so both paths produce the very same shear and depth.
  const table=pattern||new Float32Array(samples+1);
  const baseShape=pattern?null:template(shape);
  if(!pattern)for(let j=0;j<samples;j++){
    const a=TAU*j/samples,c=cosine[j],s=sine[j];
    const width=across*(1+c*split+s*taper-.127*long*s);
    const u=Math.abs((c-s*flank)/width),v=Math.abs(s/(s>0?nose:tail));
    let q=Math.pow(u**power+v**power,-1/power);
    // Near-tangential contact lifts a crescent from one side.
    q+=shallow*.17*Math.sin(3*a+flank*3.65)*s*s;
    const sidePlane=c*cx+s*cy;
    if(sidePlane>.1)q=Math.min(q,clip/sidePlane);
    const lead=fade(.12,.69,s);
    if(!shape&&lead>0){
      const x=q*c;
      let torn=-.067;
      for(const [tooth,length] of teeth){
        const t=(x-tooth)/pitch;
        torn+=length*Math.exp(-t*t*(18-11*wide));
      }
      q+=lead*torn*(1-.88*wide);
    }
    if(shape)q=mix(baseShape?baseShape[j]:outline(shape,c,s,a,cutAngle),q,shape.tear);
    // Keep the irregular, seeded outline. The four points form a
    // contiguous tongue of cake that tears thinner behind the fork.
    if(edge){
      const u=c/edge.x,v=s/edge.y;
      const along=Math.hypot(u,v);
      const core=shape?q/along:Math.pow(Math.abs(u/.751)**2.56+
        Math.abs(v/(s>0?.811:.618))**2.56,-1/2.56);
      const carried=shape?core:mix(q/along,core,.58);
      q=mix(q,carried,edge.blend);
    }
    for(let i=0;i<chips.length;i+=4)q+=chips[i+3]*Math.exp((c*chips[i]+s*chips[i+1]-1)*chips[i+2]);
    for(const [x,y,d,id] of links){
      // Pull toward a thin edge and peel a tongue along it.
      const dot=c*x+s*y;
      if(dot<.49)continue;
      const bend=c*y-s*x,shift=.13*Math.sin(id);
      const k=Math.exp(-5.3*(bend-shift)**2);
      const join=Math.min(1.34,d+.17);
      q+=k*Math.max(.083,join-q)*fade(.76,.19,d-q)*(shape?.grain??1);
    }
    table[j]=clamp(q,.279,1.326);
  }
  if(!pattern)table[samples]=table[0];
  function radius(x,y){
    let a=Math.atan2(y,x)*samples/TAU;
    if(a<0)a+=samples;
    if(a>=samples)return table[0];
    const j=a|0;
    return mix(table[j],table[j+1],a-j);
  }
  return {radius,table,shallow,long,crumble};
}

// At continental scale a whole street can lie just inside the torn lip.
// Bound the distance over each small mesh before sending its vertices
// to the cutting worker. Only a definite sign is a shortcut. A zero
// means the ordinary per-triangle cutter still owns the decision.
function smallBounds({o,r,n,w,h,lean,shear,plunge,depth,curvature,rough,table,radius,
  shape,stance,sx,sy,sz,backstop,distance}){
  const stretch=(1+Math.hypot(lean,shear))/Math.min(1,plunge);
  const roll=stance?Math.hypot(sx,sy,sz):0;
  const axis=(flat,axial)=>Math.pow(flat**curvature+(axial/depth)**curvature,-1/curvature);
  return (box,seam=0)=>{
    const {min:a,max:b}=box;
    const width=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
    if(!(width<.008*r)||!(seam>=0&&seam<=.018*r))return 0;
    const cx=(a.x+b.x)*.5,cy=(a.y+b.y)*.5,cz=(a.z+b.z)*.5;
    const x=(cx-o.x)/r,y=(cy-o.y)/r,z=(cz-o.z)/r;
    let f=(x*n.x+y*n.y+z*n.z)/plunge;
    let u=x*w.x+y*w.y+z*w.z-f*lean,v=x*h.x+y*h.y+z*h.z-f*shear;
    const l=Math.hypot(u,v,f),dr=.5*width*stretch/r+1e-10;
    if(l+dr<.22)return -1;
    if(l-dr>1.41)return 1;
    if(l-dr<=.22||l+dr>=1.41)return 0;
    u/=l;v/=l;f/=l;
    // The sphere subtends an angle asin(dr / l). A slightly larger
    // chord covers every normalised direction within that sphere.
    const e=1.002*dr/l,side=Math.hypot(u,v);
    if(side<e+.00002)return 0;
    const angle=Math.atan2(v,u)*samples/TAU+samples;
    const arc=Math.asin(e/side)*samples/TAU+1e-9;
    const start=angle-arc,end=angle+arc;
    const at=t=>{const k=Math.floor(t),j=k%samples;return mix(table[j],table[j+1],t-k)};
    let low=at(start),high=low;
    const last=at(end);
    low=Math.min(low,last);high=Math.max(high,last);
    // The rim interpolates linearly between 256 knots. Its extremes
    // are at the ends of the arc or at one of the knots it crosses.
    for(let k=Math.ceil(start);k<end;k++){
      const q=table[k%samples];low=Math.min(low,q);high=Math.max(high,q);
    }
    const axial=Math.abs(f),t=axis(side/radius(u,v),axial);
    const min=axis((side+e)/low,axial+e),max=axis((side-e)/high,Math.max(0,axial-e));
    // |sin'| and |cos'| are at most one. Summing the weighted
    // frequencies in skin gives <9 for the four ripples and <2
    // for the rolled lip. Include the complete possible tine groove.
    let range=Math.max(t-min,max-t)+9*rough*e;
    if(shape===profiles.golden&&f-e<-.16)range+=.099;
    if(!shape&&f-e<-.18&&Math.abs(u)<.87+e)range+=.107;
    if(stance){
      const q=u*sx+v*sy+f*sz,lower=q-e*roll,upper=q+e*roll;
      // At this projection even the lowest stop is beyond the
      // maximum cut plus the .138 shoulder. The smooth minimum is
      // non-expanding in the larger of its two input errors.
      if(upper>.16){
        if(lower<=0)return 0;
        range=Math.max(range,backstop*e*(2+roll/q)/lower);
      }
    }
    const margin=(dr+range+1e-8)*r;
    const d=distance(cx,cy,cz)+seam;
    return d>margin?1:d< -margin?-1:0;
  };
}

export function spoon(p,n,up,rad,seed,earth=false,reach=1,stroke={},material='',links=null,prior=[],pattern=null){
  const profile=profiles[stroke.form||stroke.tool];
  // Convert extra depth to the same volume gain in all three directions.
  const roundScale=profile===profiles.melon?Math.cbrt(stroke.plunge||1):1;
  const rnd=rng(seed),r=rad*rnd.range(.943,1.031)*roundScale;
  const w=V().crossVectors(up,n);
  if(w.lengthSq()<1e-6)w.crossVectors(Math.abs(n.x)<.8?V(1,0,0):V(0,0,1),n);
  w.normalize();
  const h=V().crossVectors(n,w);
  const {press=.76,cant=0,rake=.42,pull=0,twist=0,held=false}=stroke;
  const o=p.clone().addScaledVector(n,r*(earth?.032:rnd.range(-.094,.079)));
  if(profile===profiles.melon||profile===profiles.icecream||profile===profiles.whisk){
    // Seat the round cutters below the frosting to bring up a full dome.
    o.copy(p).addScaledVector(n,-r*(profile===profiles.melon?.29:.243));
  }
  if(profile===profiles.star)o.copy(p).addScaledVector(n,-.11*r);
  const edge=workingEdge(stroke);
  if(edge){
    const scale=(stroke.unit||1)/r;
    o.addScaledVector(w,clamp(.29*edge.across*scale,-.107,.107)*r*edge.blend);
    o.addScaledVector(h,clamp(.214*edge.along*scale,-.148,.148)*r*edge.blend);
    // A deliberate plunge is more repeatable than an unsupported tear.
    o.addScaledVector(n,-.64*o.clone().sub(p).dot(n)*edge.blend);
  }
  // At continental scale the cut can be wider than the distance to
  // the tines. Start the scoop at its near lip and carry the far edge
  // forward. Aim at the toes to make a centred, downward cut instead.
  const stance=earth&&stroke.stance;
  const toward=stance&&V().fromArray(stance);
  if(stance)o.addScaledVector(toward,-.172*r*stance[4]);
  if(!links)links=bridges(o,w,h,n,r,prior);
  const {radius,table,shallow,long,crumble}=rim(rnd,r,material,stroke,links,edge,pattern);
  const shape=profile,skew=shape?.grain??1;
  const lean=skew*clamp(.133*cant+twist*.145+rnd.range(-.107,.107),-.274,.274);
  const shear=skew*clamp(-.219*rake-.156*pull+rnd.range(-.081,.081),-.324,.324);
  const pullDepth=clamp(.49+.415*press+(held?.077:0)+rnd.range(-.104,.31)-shallow*.227+long*.047,.556,1.209);
  const bottom=shape?shape.depth*mix(.935,pullDepth,.5):pullDepth;
  const depth=shape===profiles.melon?1:reach*(edge?mix(bottom,edge.depth,.794*edge.blend):bottom)*(1+(stroke.extraDepth||0));
  // The old extraDepth was applied inside the rough-rim limit. Replay
  // those strokes exactly, including their capped tips. New prongs draw
  // the same piece out along the normal, past the rim if necessary.
  const plunge=shape===profiles.melon?1:stroke.plunge||1;
  const power=shape?.curve??rnd.range(1.41,3.67);
  const curvature=!shape&&edge?mix(power,2.36,.487*edge.blend):power;
  const z0=rnd()*14,d=rnd()*13,g=rnd()*18;
  const tineFreq=r/((stroke.unit||1)*.007486*(stroke.pitchScale||1));
  const wide=fade(4,18,stroke.biteScale||1);
  const rough=crumble*rnd.range(.67,1.1)*skew*(edge?1-.129*edge.blend:1);
  const sx=stance&&toward.dot(w),sy=stance&&toward.dot(h);
  const sz=stance&&plunge*toward.dot(n)+lean*sx+shear*sy;
  const backstop=stance&&mix(1.83,Math.max(.285,(stance[3]+p.clone().sub(o).dot(toward))/r),stance[4]);
  function skin(u,v,f){
    const side=Math.sqrt(u*u+v*v);
    const planar=side>.00001?side/radius(u,v):0;
    const z=Math.abs(f)/depth;
    const t=shape===profiles.melon?1:1/Math.pow(planar**curvature+z**curvature,1/curvature);
    const large=Math.sin(u*5.55+f*3.45+d)*Math.cos(v*4.87+f*2.68+z0);
    const fold=Math.sin(u*11.1+v*7.61+g)*Math.cos(v*10.7+f*7-d);
    const bits=Math.sin(u*25.4+v*15.3+f*22.9+z0)*Math.sin(v*29.1-u*14.7+g);
    const fleck=Math.sin(57.1*u+44.5*v+g)*Math.sin(54.3*v-32.3*u+f*32+z0);
    // A big scoop extends well past the four prongs. Keep their channels
    // near the centre and shallow relative to the wider torn surface.
    let tine=0;
    if(shape===profiles.golden&&f<-.16){
      const trough=Math.max(0,Math.cos((u*t+.025*v)*TAU*2-.01));
      tine=trough*trough*.099*fade(.84,.64,Math.abs(u))*fade(-.16,-.66,f);
    }else if(!shape&&f<-.18&&Math.abs(u)<.87){
      const x=(u*t+.023*v+.01*f)*tineFreq+wide*.073*Math.sin(v*4.23+g);
      const groove=Math.max(0,-Math.cos(x*TAU));
      const strength=mix(.107,.025*fade(2.04,1.62,Math.abs(x)),wide);
      tine=groove*groove*strength*fade(.91,.68,Math.abs(u))*fade(-.22,-.72,f)*fade(-.85,-.24,v);
    }
    const cut=clamp(t+rough*(.063*large+.046*fold+.028*bits+.013*fleck)+tine,.257,1.354);
    if(!stance)return cut;
    const projection=u*sx+v*sy+f*sz;
    if(projection<=0)return cut;
    // A rolled lip with the same ripples as the main cutting surface.
    const bound=backstop*(.946+.021*large+.016*fold+.009*bits)/projection;
    const round=Math.max(0,.138-Math.abs(cut-bound));
    return Math.max(.233,Math.min(cut,bound)-round*round/.552);
  }
  // The signed test and surface generator are inverse mappings of one
  // another. The local shear follows the blade as it travels under the skin.
  // The largest stretch of the shear and plunge bounds the entire
  // cutter, even on oblique surfaces. Keep the original bounds at rest.
  const trace=1+lean*lean+shear*shear+plunge*plunge;
  const stretch=Math.sqrt((trace+Math.sqrt(Math.max(0,trace*trace-4*plunge*plunge)))*.5);
  const inv=1/r,max=plunge===1?1.715*r:Math.max(1.715,1.37*stretch)*r;
  function distance(x,y,z){
    x-=o.x;y-=o.y;z-=o.z;
    const d2=x*x+y*y+z*z;
    if(d2>max*max)return Math.sqrt(d2)-1.12*r;
    const f=(x*n.x+y*n.y+z*n.z)*inv/plunge;
    const u=(x*w.x+y*w.y+z*w.z)*inv-f*lean;
    const v=(x*h.x+y*h.y+z*h.z)*inv-f*shear;
    const l=Math.sqrt(u*u+v*v+f*f);
    if(l<.22||l>1.41)return (l-.84)*r;
    const s=1/l;
    return (l-skin(u*s,v*s,f*s))*r;
  }
  function project(u,v,f,out){
    const t=skin(u,v,f)*r;
    out.copy(o).addScaledVector(w,t*(u+lean*f)).addScaledVector(h,t*(v+shear*f)).addScaledVector(n,t*f*plunge);
    return t;
  }
  function shell(u,v,f,out){project(u,v,f,out);return out}
  const box=new T.Box3().setFromCenterAndSize(o,V(2*max,2*max,2*max));
  const light=stroke.light&&V().fromArray(stroke.light);
  const boxSide=r>1040?smallBounds({o,r,n,w,h,lean,shear,plunge,depth,curvature,rough,table,
    radius,shape,stance,sx,sy,sz,backstop,distance}):null;
  // A rig can have dozens of detailed old cavities fully inside one
  // large cut. Prove a box lies in the cutter's solid core before
  // copying any of its vertices. In unsheared coordinates the norm
  // below is convex, so testing all eight corners bounds every face.
  let narrow,wideRim;
  const spread=(1+Math.hypot(lean,shear))*Math.max(1,n.length())/Math.min(1,plunge);
  function region({min:a,max:b},seam,checkOutside){
    if(!(seam>=0&&seam<=.018*r&&curvature>=1))return 0;
    narrow??=Math.min(...table);
    wideRim??=Math.max(...table);
    // Far from the centre a tiny old cavity only spans a few degrees
    // of the outline. Bound its projection by the sheared half diagonal.
    // Include both knots bordering the arc since radius is interpolated.
    const x=(a.x+b.x)*.5-o.x,y=(a.y+b.y)*.5-o.y,z=(a.z+b.z)*.5-o.z;
    const f=(x*n.x+y*n.y+z*n.z)*inv/plunge;
    const u=(x*w.x+y*w.y+z*w.z)*inv-f*lean,v=(x*h.x+y*h.y+z*h.z)*inv-f*shear;
    const e=.5*Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)*inv*spread+1e-9;
    const side=Math.hypot(u,v),nearest=Math.max(.22,Math.hypot(side,f)-e);
    if(nearest>1.354001)return 1;
    let width=narrow,widest=wideRim;
    if(side>e){
      const angle=Math.atan2(v,u)*samples/TAU+samples;
      const arc=Math.asin(e/side)*samples/TAU+1e-9;
      width=Infinity;widest=0;
      for(let k=Math.floor(angle-arc);k<=Math.ceil(angle+arc);k++){
        const t=table[k%samples];
        width=Math.min(width,t);widest=Math.max(widest,t);
      }
    }
    // Conversely, the broadest radius, furthest ripple and deepest
    // possible tine bound how far the cut can extend. Unknown boxes
    // still use the ordinary signed samples at full precision.
    if(checkOutside&&nearest>.257001&&shape!==profiles.melon){
      const swell=.15*rough+(shape===profiles.golden?.099:shape?0:.107)+1e-6;
      const flat=side>e+.00002?(side-e)/widest:0;
      const axial=Math.max(0,Math.abs(f)-e)/depth;
      if(nearest>swell&&flat**curvature+axial**curvature>(1-swell/nearest)**-curvature)return 1;
    }
    // Skin ripples can retreat by .15*rough. The stance blend retreats
    // by at most .138²/.552. Inside .22 the signed test always passes.
    // Outside, dividing by a lower bound on radius is conservative.
    const margin=seam/r+1e-6+(stance ? .0345 : 0);
    const limit=1/(1+(margin+.15*rough)/nearest);
    const outer=(shape===profiles.melon?1-.15*rough:1.354)-margin;
    for(let i=0;i<8;i++){
      const x=(i&1?b.x:a.x)-o.x,y=(i&2?b.y:a.y)-o.y,z=(i&4?b.z:a.z)-o.z;
      if(x*x+y*y+z*z>=max*max)return 0;
      const f=(x*n.x+y*n.y+z*n.z)*inv/plunge;
      const u=(x*w.x+y*w.y+z*w.z)*inv-f*lean,v=(x*h.x+y*h.y+z*h.z)*inv-f*shear;
      if(Math.hypot(u,v,f)>=outer)return 0;
      if((Math.hypot(u,v)/width)**curvature+(Math.abs(f)/depth)**curvature>=limit**curvature)return 0;
      if(stance&&u*sx+v*sy+f*sz>=.9*backstop*limit)return 0;
    }
    return -1;
  }
  const coversBox=(box,seam)=>region(box,seam,false)<0;
  // Keep the shortcut on this exact distance function. Projecting a
  // street onto terrain replaces distance, invalidating the box proof.
  distance.boxSign=(box,seam=0)=>region(box,seam,true);
  return {o,r,n,w,h,p,shell,project,box,max,distance,boxSide,coversBox,seed,depth:depth*plunge,plunge,links,light,pattern:table,
    params:[p.toArray(),n.toArray(),up.toArray(),rad,seed,earth,reach,stroke,material,links]};
}
