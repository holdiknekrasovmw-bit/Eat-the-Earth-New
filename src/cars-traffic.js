// Sculpt in the same local metres as the parked cars, then put each car
// into the indexed, cuttable valley mesh. A winding road still takes one
// material and no additional scene objects, even at street level.
import {Color,Matrix4} from 'three/webgpu';
import {sectionPlan} from './cars-body.js';
import {mix,range,smooth,v,PI,TAU} from './cars-form.js';
import {fieldUnit} from './earth-space.js';
import {registration} from './cars-traffic-paint.js';

const {sin,cos,abs}=Math;
const seal=0x161c29,liner=0x0e111a,trim=0x354154,steel=0x768598,
      silver=0xc2cfd9,bright=0xe8eedf,red=0xf6312c,amber=0xff911b;
const span=[-1,-.989,-.947,-.86,-.76,-.615,-.43,-.218,0,.218,.43,.615,.76,.86,.947,.989,1];
const doors=[0,.092,.23,.38,.492,.633,.757,.813,.894,.94,.975,1];
const lower=[0,.21,.43,.75,1],shoulder=[0,.101,.35,.55,.67,.71,.798,.913,1];

// The tyre contact rectangle determines a rigid frame. A shear would
// stretch wheels into ovals and tip the roof on a banked section.
function park(kit,first,c,x,z,heading,deck,wheels){
  const y=deck??kit.height(x,z),yaw=heading-PI/2;
  const road=kit.place(x,z,yaw,1/fieldUnit,y);
  const d=c.b-.355*c.wh,[rear,front]=c.axes;
  const height=deck==null?road.base:()=>0;
  const rl=height(-d,rear),rr=height(d,rear),fl=height(-d,front),fr=height(d,front);
  const bank=(rr+fr-rl-fl)/(4*d),pitch=(fl+fr-rl-rr)/(2*(front-rear));
  const level=(rl+rr+fl+fr)*.25-pitch*(rear+front)*.5;
  const up=v(-bank,1,-pitch).normalize(),along=v(0,pitch,1).normalize();
  const frame=new Matrix4().makeBasis(v().crossVectors(up,along),up,along);
  frame.premultiply(new Matrix4().makeRotationY(-yaw)).setPosition(x,y+level/fieldUnit,z);
  const q=v(),{pos}=kit.surface;
  for(let k=first;k<pos.length;k+=3)q.fromArray(pos,k).multiplyScalar(1/fieldUnit).applyMatrix4(frame).toArray(pos,k);
  // Two different road triangles can pass under the same axle. Seat
  // each tyre independently, leaving travel inside the rolled lip.
  if(deck!=null)return;
  for(const [start,end] of wheels){
    let gap=Infinity;
    for(let i=start;i<end;i+=3)gap=Math.min(gap,pos[i+1]-kit.height(pos[i],pos[i+2]));
    const travel=Math.min((c.arch-c.wh)*.69/fieldUnit,-gap-.003/fieldUnit);
    for(let i=start+1;i<end;i+=3)pos[i]+=travel;
  }
}

export function trafficCar(kit,x,z,heading,type,color,plate=null,deck=null){
  const camper=type==='camper';
  const c=sectionPlan(camper?'pickup':type,color),{surface}=kit;
  const p=kit.place(0,0,0,1,0),first=surface.pos.length;
  const paint=new Color(color),tone=light=>paint.clone().multiplyScalar(light);
  // Each patch shares its own vertices and has a crease at the edge.
  // Keep the winding outward so the normals survive a cut and a replay.
  let end=surface.uv.length;
  function plain(){
    surface.uv.fill(.84,end);
    end=surface.uv.length;
  }
  function grid(us,vs,position,ink,reverse=false,sample=null){
    const n=us.length,shaded=typeof ink==='function';
    for(let j=0;j<vs.length;j++)for(let i=0;i<n;i++){
      const u=us[i],t=vs[j],q=position(u,t);
      const k=p.vertex(q.x,q.y,q.z,shaded?ink(u,t):ink);
      if(sample){
        const [x,y]=sample(u,t);
        if(end<2*k)surface.uv.fill(.84,end,2*k);
        surface.uv[2*k]=x/512;surface.uv[2*k+1]=1-y/512;
        end=2*k+2;
      }
      if(i&&j){
        if(reverse)surface.quad(k-n-1,k-1,k,k-n);
        else surface.quad(k-n-1,k-n,k,k-1);
      }
    }
  }
  const car={c,p,grid,paint,tone,camper,plate},wheels=[];
  for(const s of [-1,1]){
    side(car,s);
    for(const axle of c.axes){
      const start=surface.pos.length;
      wheel(car,axle,s);
      wheels.push([start,surface.pos.length]);
    }
    cabin(car,s,true);
    cabin(car,s,false);
    bumper(car,s);
  }
  top(car);
  plain();
  park(kit,first,c,x,z,heading,deck,wheels);
}

function side({c,p,grid,paint,tone},s){
  const {axes,wh,arch,sill,b,R,F}=c;
  function side(z,h,d=0){
    const q=c.side(s,z,h,d);
    // On the short nose the bumper swell starts inside the wheel arch.
    // Ease it in after the opening to keep its last strip facing out.
    if(c.hero&&z>c.front)q.z=mix(q.z,z,smooth(F,F-.081,z)*smooth(.236,.338,h)*smooth(.67,.54,h));
    return q;
  }
  const flip=s>0;
  const between=range(13,axes[0]+arch,axes[1]-arch);
  const spans=[range(3,R,axes[0]-arch),between,range(4,axes[1]+arch,F)];
  const stations=[];
  // The lower door skins stop at the ends of the flared wheel arches.
  for(const [i,run] of spans.entries()){
    grid(run,lower,(z,t)=>side(z,c.sectionY(z,wh)*t),
      (z,t)=>t===0?trim:tone(.53+.37*t),flip);
    for(const z of run)stations.push([z,wh]);
    const axle=axes[i];
    if(axle==null)continue;
    const arc=range(14,0,PI);
    for(const a of arc.slice(1,-1))stations.push([axle-arch*cos(a),wh+arch*sin(a)]);
    const opening=[-.1,...arc,PI+.1];
    function archPoint(a,r,d){
      const angle=Math.min(PI,Math.max(0,a));
      const z=axle-r*cos(angle),y=a===angle?wh+r*sin(angle):sill;
      return side(z,c.sectionY(z,y),d);
    }
    grid(opening,[-.32,0],(a,t)=>archPoint(a,arch,t),liner,flip);
    const well=opening.map(a=>archPoint(a,arch,-.32).toArray());
    p.polygon(s<0?well.reverse():well,liner);
    grid(opening,[[0,.006,seal],[.23,.021,trim],[.83,.016,c.hero?paint:steel],[1,.003,trim]],
      (a,[r,d])=>archPoint(a,arch+r*c.lip,d),(a,[,,ink])=>ink,flip);
  }
  grid(stations,shoulder,([z,y],u)=>side(z,mix(c.sectionY(z,y),1,u)),
    ([z,y],u)=>tone((.81+.24*u+.21*Math.exp(-(((u-.71)*17)**2)))*mix(.78,1,smooth(.17,0,y-wh)*(1-u)+u)),flip);
  grid(between,[0,.067,.116],(z,t)=>side(z,t,.016),(z,t)=>t===.116?steel:seal,flip);
  if(c.truck)p.box(s*(b+.015),.292,0,.152,.083,2.054,steel);
  for(const [i,edge] of c.doors.entries()){
    const positions=i||c.truck?doors.slice(1):[.093,.225,.387,.467,.53,.626,.712,.739,.787,.84,.923,.961,1];
    grid([-.007,.007],positions,(dx,h)=>{
      let z=edge-.027*sin(h*PI);
      if(!i&&!c.truck){
        const y=mix(sill,c.belt(edge),h);
        const radius=arch+c.lip+.043;
        const d=Math.sqrt(Math.max(0,radius**2-Math.max(0,y-wh)**2));
        z=mix(axes[0]+d,edge,smooth(.69,.958,h));
      }
      return side(z+dx,h,.012);
    },seal,flip);
    if(i===2)continue;
    const q=side(edge+(i===0&&!c.truck?.32:.209),c.truck?.754:.841,.009);
    p.box(q.x,q.y,q.z,.032,.064,.191,trim);
    p.box(q.x+.025*s,q.y+.007,q.z,.044,.036,.209,silver);
  }
}

function wheel({c,grid,p},axle,s){
  const r=c.wh,cx=c.b-r*.355+.002;
  const pos=(x,radius,a)=>v(s*(cx+r*x),r-.003+r*radius*cos(a),axle+r*radius*sin(a));
  const hub=c.truck?.628:.69;
  const profile=[
    [-.297,.432,liner],[-.316,.88,seal],[-.219,1,0x363944],
    [-.101,1,0x242733],[.104,1,0x242733],[.242,1,0x363944],
    [.319,.93,0x22252d],[.348,.843,0x30333d],[.322,hub+.02,liner],
    [.333,hub,silver],[.347,hub-.03,bright],[.318,hub-.07,steel],
    [.162,hub-.07,seal],[.153,hub-.116,0x52586a],[.129,.124,trim]
  ];
  const angles=range(24,0,TAU);
  grid(angles,profile,(a,[x,y])=>pos(x,y,a),(a,[,,col])=>col,s<0,
    (a,[x,y])=>[108+s*98*y*sin(a),342-98*y*cos(a)]);
  const spokes=c.hero?5:c.wagon?7:6;
  for(let n=0;n<spokes;n++){
    const phase=TAU*n/spokes;
    grid([-1,-.68,.61,1],[[.112,.272,.73],[.284,.284,.29],[hub-.143,.344,.145],[hub-.055,.328,.18]],
      (u,[rad,x,w])=>pos(x-.08*abs(u)**4,rad,phase+u*w+.235*rad),
      u=>abs(u)===1?steel:silver,s>0);
  }
  grid(range(12,0,TAU),[[.152,.183,trim],[.288,.183,silver],[.314,.128,bright],[.323,.096,trim],[.328,.02,steel]],
    (a,[x,y])=>pos(x,y,a),(a,[,,col])=>col,s<0);
  const caliper=pos(.201,.426,1.3);
  p.box(caliper.x,caliper.y,caliper.z,.029,.133,.077,c.truck?trim:0xc43327);
}

// A cool sky fades into the darker verge at the foot of the glass.
// The offset highlight runs through the separate panes of each door.
const ground=new Color(0x24405b),sky=new Color(0x87c5e9),cloud=new Color(0xc8e4ef);
function glaze(u,h){
  const t=h+.151*u-.055*u*u;
  const k=smooth(.213,.81,t),reflection=.17*Math.exp(-(((t-.636)*12)**2));
  return ground.clone().lerp(sky,.03+.641*k).lerp(cloud,reflection);
}

function cabin({c,p,grid,paint},s,side){
  const flip=side?s>0:s<0;
  const point=(u,h,d=0)=>side?c.cab(s,u,h,d):c.screen(s,u,h,d);
  const edge=(e,h)=>side?c.cabEdge(e,h):e;
  const lo=.059,hi=.884;
  const rows=[lo,lo+.052,.265,.426,.524,.61,.733,hi-.066,hi];
  const inset=(e,h)=>{
    const bend=.031*smooth(.132,lo,h)+.092*smooth(hi-.17,hi,h);
    return edge(e,h)-e*(bend+(side&&e<0?(c.wagon?.203:.135):.088));
  };
  const columns=side?range(12,-1,1):span;
  for(const h of [[0,lo],[hi,.937,.978,1]]){
    grid(columns,h,(u,h)=>point(mix(edge(-1,h),edge(1,h),.5+.5*u),h),paint,flip);
  }
  for(const e of [-1,1]){
    grid([0,.8,1],rows,(u,h)=>point(mix(edge(e,h),inset(e,h),u),h),
      (u,h)=>u===1?seal:paint,e<0?flip:!flip);
  }
  const pillars=[h=>inset(-1,h)];
  if(side){
    if(c.wagon)pillars.push(h=>-1.253+h*.141);
    pillars.push(h=>c.doors[1]-.052*h);
  }
  pillars.push(h=>inset(1,h));
  for(let i=1;i<pillars.length;i++){
    const start=pillars[i-1],end=pillars[i];
    const a=h=>start(h)+(i===1?.02:.059);
    const b=h=>end(h)-(i===pillars.length-1?.02:.059);
    grid([0,1],rows,(u,h)=>point(mix(start(h),a(h),u),h),seal,flip);
    grid([0,1],rows,(u,h)=>point(mix(b(h),end(h),u),h),seal,flip);
    grid(range(side?5:12),rows,(u,h)=>point(mix(a(h),b(h),u),h),
      (u,h)=>glaze(side?.65*mix(a(h),b(h),u):2*u-1,h),flip,
      (u,h)=>{
        const x=mix(a(h),b(h),u),t=(h-lo)/(hi-lo);
        if(side)return [5+502*(x-c.rear)/(c.front-c.rear),211-78*t];
        return s>0?[164+x*170,113-108*t]:[256-x*267,211-78*t];
      });
  }
  for(const row of [[lo,lo+.045],[hi-.024,hi]]){
    grid(columns,row,(u,h)=>point(mix(inset(-1,h),inset(1,h),.5+.5*u),h,.012),
      side&&row[0]===lo?silver:seal,flip);
  }
  if(side){
    const foot=point(c.front-.192,.112,.013);
    const center=foot.clone().add(v(.164*s,.079,-.081));
    p.beam(foot.toArray(),center.toArray(),.066,.052,seal);
    const rim=range(12,0,TAU);
    grid(rim,[[.12,.093,paint],[.73,.072,paint],[1,.015,paint],[1,-.026,seal],[.851,-.033,seal],[.8,-.035,silver],[.01,-.039,0x80afc4]],
      (a,[r,d])=>center.clone().add(v(s*.139*r*cos(a),.083*r*sin(a),d)),
      (a,[,,col])=>col,s>0);
    return;
  }
  if(s===1||!c.truck){
    for(const pivot of s>0?[-.81,-.067]:[-.29]){
      grid(range(7),[.13,.157],(u,h)=>point(pivot+u*.714,h+u*.074+.015*sin(PI*u),.027),seal,flip);
    }
  }
}

function top({c,grid,p,paint,tone,camper}){
  // The bonnet, roof and tail lip track the same cambered sections as
  // the panes, including the bowed base of the windscreen.
  const roofColor=camper?0xffefce:paint;
  grid(span,range(8),c.hood,(u,t)=>tone(1+.16*smooth(.68,.78,abs(u))*sin(t*PI)),true);
  if(c.wagon){
    // Recess the sunroof into the actual skin. A pane over a second
    // roof would read as a thin shell to the terrain depth sampler.
    const right=[.183,.379,.555,.686,.711,.739,.75,.833,.932,1];
    const columns=[...right.map(x=>-x).reverse(),0,...right];
    const rows=[0,.108,.231,.359,.427,.44,.449,.457,.502,.604,.716,.831,.87,.881,.89,.897,.946,1];
    const inside=(u,t)=>abs(u)<=.739&&t>=.44&&t<=.89;
    grid(columns,rows,(u,t)=>{
      const end=smooth(.5,.44,t)+smooth(.825,.89,t);
      const bend=smooth(.555,.69,abs(u))*smooth(.93,.755,abs(u))*.04;
      return c.roof(u-Math.sign(u)*bend*end,t,inside(u,t)?-.007:0);
    },(u,t)=>{
      if(!inside(u,t))return paint;
      if(abs(u)>=.711||t<=.449||t>=.881)return seal;
      return glaze(u,t-.15);
    },true);
  }else grid(span,range(10),c.roof,roofColor,true);
  grid(span,[0,1],(u,f)=>c.end(-1,u,0).lerp(c.end(1,u,0),f),liner);
  grid(span,[0,.064],(u,t)=>c.hood(u,t,.011),seal,true);
  for(const s of [-1,1]){
    grid([-.009,.009],range(9),(dx,t)=>c.hood(s*mix(.9,.772,t)+dx,t,.009),trim,true);
    grid([.92,.942],range(10),(u,t)=>c.roof(s*u,t,.008),trim,s>0);
    if(c.wagon){
      for(const t of [.106,.868]){
        const q=c.roof(.784*s,t);
        p.box(q.x,q.y+.033,q.z,.081,.086,.186,seal);
      }
      grid(range(6,0,TAU),[.057,.112,.215,.46,.674,.861,.925],(a,t)=>{
        const h=.097*smooth(.057,.172,t)*smooth(.925,.797,t);
        return c.roof(.784*s,t,h).add(v(.029*cos(a),.027*sin(a),0));
      },(a,t)=>a>PI?steel:silver);
    }
  }
  // Rolled spoiler and recessed stop lamp above the rear glass.
  grid(span,[0,.5,1],(u,t)=>c.screen(-1,u,1,t*(c.truck?.074:.132)).add(v(0,.013*sin(PI*t)-.02*t,0)),roofColor);
  grid(span,[0,.04],(u,t)=>c.screen(-1,u,1,c.truck?.074:.132).add(v(0,-.02-t,0)),(u,t)=>abs(u)<.32?red:roofColor);
  if(!c.truck){
    grid(span,range(3),c.deck,paint,true);
    return;
  }
  const length=c.rear-c.R,mid=(c.R+c.rear)*.5,y=c.belt(c.R);
  p.box(0,y-.319,mid,1.81,.045,length,trim);
  for(const s of [-1,1]){
    p.box(s*.88,y-.153,mid,.134,.306,length,seal);
    p.box(s*.886,y,mid,.179,.046,length+.09,trim);
    p.box(0,y-.153,mid+s*(length-.11)*.5,1.69,.33,.114,seal);
  }
  for(let n=-6;n<=6;n++)p.box(n*.123,y-.294,mid,.067,.027,length-.217,steel);
  if(camper){
    const rings=[[0,.917,.733],[.041,.937,.759],[.674,.865,.69],[.784,.844,.645],[.817,.789,.589]];
    const coords=range(24,0,TAU);
    const corner=u=>Math.sign(u)*abs(u)**.3;
    const wall=(u,[h,w,d])=>v(w*corner(cos(u)),y+h,mid-d*corner(sin(u)));
    grid(coords,rings,wall,roofColor);
    p.polygon(coords.slice(0,-1).map(a=>wall(a,rings.at(-1)).toArray()),roofColor);
    for(const face of [-1,0,1]){
      grid([-1,-.939,-.889,-.113,0,.113,.889,.939,1],[0,.079,.13,.43,.738,.921,1],(u,t)=>{
        const h=.169+.446*t,f=(h-.041)/.633;
        const w=mix(.937,.865,f),d=mix(.759,.69,f);
        const a=u*(.747-.073*abs(2*t-1)**6),r=(1-abs(a)**(2/.3))**.15;
        return face?v(face*(w*r+.013),y+h,mid+a*d):v(w*a,y+h,mid-d*r-.013);
      },(u,t)=>abs(u)===1||t===0||t===1?silver:abs(u)>.92||t<.1||t>.9?seal:glaze(u,t),face>=0);
    }
    p.box(0,y+.128,mid-.767,.24,.048,.042,trim);
  }
}

function bumper({c,p,grid,tone,plate},s){
  const front=s>0,flip=!front;
  const at=(u,h,d=0)=>c.end(s,u,h,d);
  const hub=c.sectionY(front?c.F:c.R,c.wh);
  const heights=lower.slice(0,-1).map(t=>hub*t).concat(shoulder.map(t=>mix(hub,1,t)));
  grid(span,heights,at,(u,h)=>h<.093?trim:tone(.62+.453*h),flip);
  if(front){
    for(const high of [false,true]){
      const grille=(u,t,d)=>{
        const width=high?(c.truck?.557:mix(.314,.449,t)):mix(.582,.49,t);
        return at(u*(width-.048*abs(2*t-1)**5),high?mix(.507,c.truck?.87:.827,t):mix(.126,.327,t),d);
      };
      const columns=range(9,-1,1);
      grid(columns,[0,.18,.36,.51,.72,.86,1],(u,t)=>grille(u,t,.018),liner);
      for(const t of high?[.15,.385,.62,.856]:[.24,.597]){
        grid(columns,[t,t+.066],(u,h)=>grille(u,h,.027),high&&t>.77||c.truck?silver:trim);
      }
    }
  }else{
    grid(range(13,-.831,.831),[.056,.183],(u,t)=>at(u,t,.016),seal,flip);
    for(const f of [-1,1]){
      grid([-.008,.008],[.427,.588,.68,.814,.93,1],(d,t)=>at(f*.652+d,t,.016),seal,flip);
      grid(range(8,0,.652),[.418,.432],(u,t)=>at(f*u,t,.019),seal,f>0);
    }
  }
  for(const f of [-1,1]){
    const reverse=s!==f;
    function lamp(u,t,d){
      const left=c.truck?(front?.588:.747):.474;
      const round=.051*abs(2*t-1)**4;
      const x=mix(left+round,.985-round,u);
      const low=c.truck?.481:front?.538+.134*u*u:.652+.044*u;
      return at(f*x,mix(low,c.truck?.91:.829+.126*u,t),d);
    }
    const us=[0,.06,.213,.412,.687,.765,.791,.928,1];
    const lip=[0,.079,.183,.39,.619,.726,.855,.934,1];
    grid(us,lip,(u,t)=>lamp(u,t,.024),(u,t)=>{
      if(u===0||u===1||t===0||t===1)return seal;
      if(u>.79&&t<.855)return amber;
      if(front)return t>.811?bright:t<.2?silver:steel;
      return t===.39&&u<.687?bright:t>.72||t<.234?red:0x9e1822;
    },reverse);
    // Carry the lens over the corner rather than leaving a gap at
    // grazing angles. The outer flange meets the end of the side panel.
    grid([0,.393,.785,1],lip,(u,t)=>{
      const reach=front?.121:(c.truck?.105:.132+.075*t);
      const edge=lamp(1,t,.024),h=mix(c.truck?.481:front?.672:.696,c.truck?.91:.955,t);
      const corner=c.side(f,front?c.F:c.R,h,.021);
      if(u<=.393)return edge.lerp(corner,u/.393);
      return c.side(f,(front?c.F:c.R)-s*reach*(u-.393)/.607,h,.019);
    },(u,t)=>u===1||t===0||t===1?seal:front?amber:t>.72||t<.234?red:0x9e1822,reverse);
    if(front){
      // A recessed projector, a light guide and the corner air scoop.
      grid(range(14,0,TAU),[[1,trim],[.827,bright],[.635,steel],[.506,0x425c76],[.051,0xcef1fb]],
        (a,[r])=>lamp(.39+.208*r*cos(a),.473+.319*r*sin(a),.043),
        (a,[,col])=>col,reverse);
      grid(range(6,.067,.817),[.792,.881],(u,t)=>lamp(u,t,.039),0xfff5d3,reverse);
      grid([.629,.817,.873],[.125,.25,.313],(u,t)=>at(f*(u+.076*t),t,.018),seal,reverse);
      grid(range(4,.672,.846),[.176,.224],(u,t)=>at(f*u,t,.029),silver,reverse);
    }else{
      grid([.633,.742,.82],[.221,.254],(u,t)=>at(f*u,t,.024),red,reverse);
    }
  }
  const logo=at(0,front?.677:.842,.05);
  p.box(logo.x,logo.y,logo.z,.146,.035,.022,silver);
  const q=at(0,front?.399:.609,.053);
  p.box(0,q.y,q.z-.017*s,.427,.197,.036,seal);
  if(plate==null){
    p.box(0,q.y,q.z+.004*s,.385,.162,.011,0xffefcd);
    p.box(0,q.y+.056,q.z+.014*s,.385,.027,.008,0x397aa1);
  }else grid([-1,1],[-1,1],(u,t)=>v(.196*s*u,q.y+.085*t,q.z+.009*s),0xffffff,false,registration(plate));
}
