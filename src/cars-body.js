import * as T from 'three/webgpu'
import {PI,TAU,v,group,Y,box,cable,patch,mesh,M,cProfile,range,unique,smooth,mix,sat,disc,ellipsoid} from './cars-form.js'

const models = {
 hatch: {
  len:3.78,b:.924,wh:.391,arch:.433,axes:[-1.121,1.114],
  sill:.139,cap:[.20,.259],rear:-1.566,front:.855,roofR:-1.161,roofF:.201,height:1.692,upperB:.671,
  line:[[-1.69,1.026],[-1.557,1.069],[-1.11,1.108],[-.645,1.097],[.161,1.046],[.858,1.017],[1.21,.991],[1.482,.943],[1.631,.864]],
  doors:[-1.187,-.237,.649],
 },
 wagon: {
  len:4.53,b:.965,wh:.403,arch:.447,axes:[-1.362,1.336],
  sill:.184,cap:[.229,.29],rear:-1.877,front:1.002,roofR:-1.59,roofF:.284,height:1.808,upperB:.717,
  line:[[-2.046,1.098],[-1.931,1.152],[-1.36,1.169],[.14,1.112],[1.04,1.079],[1.56,1.034],[1.86,.991],[1.982,.937]],
  doors:[-1.381,-.198,.813],
 },
 pickup: {
  len:5.20,b:1.027,wh:.458,arch:.535,axes:[-1.554,1.596],
  sill:.259,cap:[.144,.206],rear:-.982,front:1.122,roofR:-.912,roofF:.533,height:1.997,upperB:.777,
  line:[[-2.60,1.242],[-1.69,1.242],[-1,1.242],[.05,1.209],[1.19,1.177],[1.70,1.182],[2.28,1.177],[2.53,1.144]],
  doors:[-.864,-.105,1.014],
 }
}
const finishes = new Map(), insets = new Map()
// C1 monotone interpolation for the shoulder and beltline. Close pairs
// of samples are used where there is a hard break in the sheet metal.
// The knots and their tangents are fixed for the entire model.
function fair(pts){
 const n=pts.length
 const slope=k=>(pts[k+1][1]-pts[k][1])/(pts[k+1][0]-pts[k][0])
 const tangent=pts.map((_,k)=>{
  if(k===0)return slope(0)
  if(k===n-1)return slope(n-2)
  let a=slope(k-1), b=slope(k)
  return a*b<=0?0:2*a*b/(a+b)
 })
 return x=>{
  if(x<=pts[0][0])return pts[0][1]
  if(x>=pts[n-1][0])return pts[n-1][1]
  let i=0
  while(x>pts[i+1][0])i++
  const a=pts[i][0],b=pts[i+1][0],u=(x-a)/(b-a),w=u*u
  return mix(pts[i][1],pts[i+1][1],w*(3-2*u))+(b-a)*(u*(1-u)**2*tangent[i]-w*(1-u)*tangent[i+1])
 }
}
const cabinWidth=fair([[0,0],[.25,.071],[.72,.424],[.852,.612],[.923,.758],[.973,.894],[1,1]])
const cabinRise=fair([[0,0],[.60,.677],[.76,.845],[.867,.933],[.936,.981],[.979,.997],[1,1]])

// Evaluated at the same longitudinal stations for all adjacent panels.
export function sectionPlan(type,color,plate){
 const c={...models[type],type,plate,truck:type==='pickup',wagon:type==='wagon',hero:type==='hatch'}
 if(!finishes.has(color)){
  const m=new T.MeshPhysicalMaterial({color,metalness:.09,roughness:.242,clearcoat:.91,clearcoatRoughness:.108,specularIntensity:1.15,ior:1.845,vertexColors:true})
  m.name='Clear coat'
  finishes.set(color,m)
  insets.set(color,new T.MeshStandardMaterial({color:new T.Color(color).multiplyScalar(.142),roughness:.433}))
 }
 c.paint=finishes.get(color)
 c.recess=insets.get(color)
 const {len,b,sill,axes,height,cap,arch,wh,truck,wagon}=c
 c.R=-len*.5+cap[0]; c.F=len*.5-cap[1]
 c.lip=truck?.069:wagon?.052:.043
 c.belt=fair(c.line)
 c.sectionY=(z,y)=>(y-sill)/(c.belt(z)-sill)
 const sillWidth=truck?
 [[0,.884],[.03,.918],[.12,.956],[.18,.956],[.196,.95],[.265,.963],[.75,.988],[.793,.998],[.824,.996],[.855,.989],[.941,.962],[.974,.948],[1,.908]]:
 [[0,.866],[.029,.928],[.065,.943],[.084,.929],[.115,.929],[.184,.943],[.216,.954],[.281,.968],[.434,.987],[.632,.996],[.762,.999],[.782,.998],[.818,.982],[.862,.961],[.933,.931],[.976,.896],[1,.864]]
 const zFront=truck?[[0,-.084],[.092,-.056],[.115,.009],[.255,.018],[.342,.008],[.368,-.024],[.466,-.046],[.919,-.064],[.975,-.084],[1,-.121]]:
 [[0,-.086],[.035,-.028],[.06,.002],[.108,.009],[.133,-.007],[.311,-.008],[.362,.009],[.417,.022],[.491,.020],[.712,-.001],[.868,-.037],[.942,-.067],[.981,-.093],[1,-.124]]
 const zRear=truck?[[0,-.068],[.046,.023],[.206,.017],[.242,-.01],[.264,-.062],[.97,-.068],[1,-.079]]:
 [[0,-.088],[.026,-.057],[.137,-.016],[.203,-.008],[.225,-.027],[.373,.012],[.442,.013],[.487,-.004],[.511,-.038],[.933,-.044],[1,-.073]]
 c.rows=unique(sillWidth.map(q=>q[0]),zFront.map(q=>q[0]),zRear.map(q=>q[0]))
 const sillAt=fair(sillWidth),frontAt=fair(zFront)
 const width=(z,h,y)=>{
  const dF=smooth(c.F-.79,c.F,z), dR=smooth(c.R+.53,c.R,z)
  const narrow=(truck?.034:.082)*dF+(truck?.024:.044)*dR
  const dz=Math.min(Math.abs(axes[0]-z),Math.abs(axes[1]-z))
  const d=Math.hypot(dz,Math.max(0,y-wh))-arch
  const f=(truck?.052:wagon?.061:.077)*smooth(.248,.052,d)*smooth(1,.794,h)
  const door=smooth(axes[0]+.246,axes[0]+.648,z)*smooth(axes[1]-.216,axes[1]-.635,z)
  const crease=.352-.093*Math.tanh(z*1.63)
  const contour=-.019*Math.exp(-(((h-crease)*9)**2))+.009*Math.exp(-(((h-crease+.076)*12)**2))
  return (sillAt(h)-narrow)*b+f+door*contour
 }
 c.side=(s,z,h,d=0)=>{
  const rear=cProfile(zRear,h)*smooth(Math.min(c.R+.304,c.rear),c.R,z)
  const front=frontAt(h)*smooth(c.F-.349,c.F,z)
  const y=mix(sill,c.belt(z),h)
  return v(s*(width(z,h,y)+d),y,z+front-rear)
 }
 // A whole row of transverse points uses a single shoulder sample.
 const frontRows=new Map(),rearRows=new Map(),beltRows=new Map()
 c.end=(s,t,h,d=0)=>{
  const rows=s>0?frontRows:rearRows
  let q=rows.get(h)
  if(!q)rows.set(h,q=c.side(1,s>0?c.F:c.R,h))
  const bow=cap[s>0?1:0]*Math.pow(Math.max(0,1-.42*t*t-.58*(t**6)),.606)
  const up=(truck?.021:s>0?.079:.039)*(1-t*t)*h**3
  return v(t*q.x,q.y+up,q.z+s*(bow+d))
 }
 c.cabEdge=(s,h)=>{
  const base=s>0?c.front:c.rear,top=s>0?c.roofF:c.roofR
  const step=h*(.773+.227*h)
  return mix(base,top,step)-s*(truck?.061:.097)*smooth(.727,1,h)
 }
 c.cab=(s,z,h,d=0)=>{
  let q=beltRows.get(z)
  if(!q)beltRows.set(z,q=c.side(1,z,1))
  const roof=c.height-.065-(truck?.043:.071)*smooth(c.roofF-.651,c.roofF,z)-(truck?.032:.068)*smooth(c.roofR+.666,c.roofR,z)
  const rw=c.upperB-.046*smooth(c.roofR+.506,c.roofR,z)-.047*smooth(c.roofF-.514,c.roofF,z)
  return v(s*(mix(q.x,rw,cabinWidth(h))+d),mix(q.y,roof,cabinRise(h)),z)
 }
 c.screen=(s,t,h,d=0)=>{
  const z=c.cabEdge(s,h),q=c.cab(1,z,h)
  const bow=(s>0?.196:truck?.042:.126)*(1-.38*h)
  return v(t*q.x,q.y+mix(s>0?.061:truck?0:.034,.065,h)*(1-t*t),q.z+s*(bow*(1-t*t)+d))
 }
 // Boundary-preserving loft between a pair of bowed transverse sections.
 function loft(a,b,longitudinal,camber,za=null,zb=null){
  // Rows and columns reuse the same exact section samples, including
  // the offset samples used to calculate the reflected highlights.
  const sa=a(1),sb=b(1),columns=new Map(),rows=new Map()
  return (t,f,d=0)=>{
   if(!columns.has(t))columns.set(t,[a(t),b(t)])
   if(!rows.has(f))rows.set(f,longitudinal(mix(za??sa.z,zb??sb.z,f)))
   const [start,end]=columns.get(t),contour=rows.get(f)
   const q=start.clone().lerp(end,f)
   q.z+=contour.z-mix(sa.z,sb.z,f)
   q.x+=t*(contour.x-mix(sa.x,sb.x,f))
   q.y+=contour.y-mix(sa.y,sb.y,f)+camber(t,f)+d
   return q
  }
 }
 c.hood=loft(t=>c.screen(1,t,0),t=>c.end(1,t,1),z=>c.side(1,z,1),(t,f)=>{
  const at=Math.abs(t)
  const chine=.022*Math.exp(-(((at-.774)*9)**2))-.006*Math.exp(-(((at-.572)*7)**2))
  return (chine+.021*(1-t*t))*Math.sin(f*PI)
 },c.front,c.F)
 c.deck=loft(t=>c.end(-1,t,1),t=>c.screen(-1,t,0),z=>c.side(1,z,1),(t,f)=>.007*(1-t*t)*Math.sin(f*PI),c.R,c.rear)
 c.roof=loft(t=>c.screen(-1,t,1),t=>c.screen(1,t,1),z=>c.cab(1,z,1),(t,f)=>.021*(1-t*t)*Math.sin(f*PI))
 return c
}
export const tEnd=[-1,-.998,-.99,-.97,-.943,-.906,-.858,-.811,-.737,-.653,-.565,-.457,-.354,-.232,-.114,0,.114,.232,.354,.457,.565,.653,.737,.811,.858,.906,.943,.97,.99,.998,1]

function fenders(p,c,s,axle) {
 const {arch,wh,lip}=c
 const path=range(28,0,PI)
 // Edge of wheel opening and the rolled inner flange.
 const edge=(a,deltaX,deltaR=0)=>{
  const theta=sat(a/PI)*PI,rr=arch+deltaR
  const z=axle+Math.cos(theta)*rr,y=a<0||a>PI?c.sill:wh+Math.sin(theta)*rr
  return c.side(s,z,c.sectionY(z,y),deltaX)
 }
 const u=[-.1,...path,PI+.1]
 patch(p,c.hero?c.paint:M.blackTrim,u,[0,.108,.315,.722,1],(a,b,i,j)=>edge(a,[.003,.014,.021,.013,.001][j],b*lip),v(s,0,0))
 patch(p,M.rubber,u,[0,.13,1],(a,b,i,j)=>edge(a,[.005,-.023,-.324][j],-.001),s>0)
 patch(p,M.dark,u,[0,1],(a,b)=>edge(a,-.322).lerp(v(s*(c.b-.315),c.sill,axle),b),v(s,0,0))
}
function sidePanel(p,c,s,opposite){
 const {arch,axes,wh,R,F}=c
 // Each door skin is a reflection of the opposite skin. Preserve
 // its separate paint stream and the original outward triangle order.
 if(opposite){
  const g=opposite.clone()
  const pos=g.attributes.position.array,norm=g.attributes.normal.array,ids=g.index.array
  for(let i=0;i<pos.length;i+=3){pos[i]=-pos[i];norm[i]=-norm[i]}
  for(let i=0;i<ids.length;i+=3){
   const b=ids[i+1];ids[i+1]=ids[i+2];ids[i+2]=b
  }
  return mesh(p,c.paint,g).geometry
 }
 let steps=range(c.hero?39:26,R,F)
 for(let a of axes){
  steps.push(a-arch-.0005,...range(28,0,PI).map(t=>a+Math.cos(t)*arch),a+arch+.0005)
 }
 let stations=unique(steps,[c.rear,c.front,R+.04,R+.108,F-.102,F-.036],c.line.map(([z])=>z).filter(z=>z>=R&&z<=F))
 c.stations=stations
 const rows=unique(c.rows,range(9,.221,.481),c.truck?[.537,.589,.631,.692,.726]:[])
 const base=stations.map(z=>{
  const dst=Math.min(Math.abs(axes[0]-z),Math.abs(axes[1]-z))
  return dst<=arch+.00001?c.sectionY(z,wh+Math.sqrt(Math.max(0,arch**2-dst**2))):0
 })
 const heights=new Float64Array(stations.length*rows.length)
 const skin=patch(p,c.paint,stations,rows,(z,h,i,j)=>{
  const h0=base[i],y=mix(Math.max(h,h0),mix(h0,1,h),.015)
  heights[j*stations.length+i]=y
  return c.side(s,z,y)
 },v(s,0,0),null,true)
 // Normals from the design surface keep reflections smooth even where
 // the tessellation follows a wheel arch or meets a sharp shoulder.
 const attr=skin.geometry.attributes.normal
 heights.forEach((h,i)=>{
  const z=stations[i%stations.length]
  let az=c.side(s,Math.min(F,z+.014),h).sub(c.side(s,Math.max(R,z-.014),h))
  let ay=c.side(s,z,Math.min(1,h+.009)).sub(c.side(s,z,Math.max(0,h-.009)))
  let n=ay.cross(az).normalize().multiplyScalar(s)
  attr.setXYZ(i,n.x,n.y,n.z)
 })
 return skin.geometry
}
function bodySide(p,c,s,opposite){
 const {arch,axes,wh}=c
 const panel=sidePanel(p,c,s,opposite)
 for(let a of axes)fenders(p,c,s,a)
 const side=(z,h,d)=>c.side(s,z,h,d)
 const bottom=axes[0]+arch+.009, top=axes[1]-arch-.009
 let skirt=range(13,bottom,top)
 patch(p,c.hero?c.paint:M.blackTrim,skirt,[0,.043,.070,.094],(z,h,i,j)=>side(z,h,[.003,.015,.012,.001][j]),v(s,0,0))
 if(c.truck){
  box(p,M.rubber,s*(c.b-.038),.26,.01,.25,.083,2.36,.037)
  box(p,M.aluminum,s*(c.b+.074),.267,.01,.021,.037,2.282,.009)
  for(let j=0;j<14;j++)box(p,M.seal,s*(c.b+.012),.3,.5+.037*j,.106,.007,.011)
 }
 for(let z of c.doors){
  const rear=z===c.doors[0],front=z===c.doors[2]
  const doorEdge=rear&&!c.truck?
    fair([[.097,axes[0]+arch+.139],[.193,axes[0]+arch+.128],[.28,axes[0]+arch+.096],[.465,axes[0]+arch+.041],[.583,axes[0]+arch-.021],[.728,axes[0]+.244],[.817,z+.092],[.928,z+.014],[1,z]]):
    h=>rear?z+.011*smooth(.77,.214,h):
    front?z-.06*smooth(.99,.7,h)+.021*smooth(.474,.25,h):z-.031*Math.sin(PI*h)
  const curve=range(36,.097,1)
  const pts=curve.map(h=>side(doorEdge(h),h,c.truck?.0091:.0042))
  if(rear&&!c.truck){
   const at=(z,h)=>Math.hypot(z-axes[0],Math.max(c.belt(z)*h+c.sill*(1-h)-wh,0))
   let segment=[]
   for(let i=0;i<pts.length;i++){
    if(at(doorEdge(curve[i]),curve[i])>arch+c.lip*.25)segment.push(pts[i])
    else if(segment.length){cable(p,M.black,segment,.0037);segment=[]}
   }
   cable(p,M.black,segment,.0037)
  }else cable(p,M.black,pts,.0037)
 }
 cable(p,M.black,range(17,c.truck?c.doors[0]+.011:bottom+.130,c.doors[2]-.039).map(z=>side(z,.097,.004)),.0035)
 for(let i=0;i<2;i++){
  const z=c.doors[i]+(i===0?(c.truck?.17:.261):.182),h=c.truck?.76:.862
  const q=side(z,h,.006)
  const indent=ellipsoid(p,c.recess,q.x,q.y,q.z,.015,.046,.1)
  indent.rotation.z=s*.36
  const handle=group(p,'Handle',q.x,q.y,q.z)
  handle.rotation.z=s*.345
  handle.scale.set(1.26,1.218,1.157)
  box(handle,c.truck?M.bright:c.paint,s*.022,.006,.003,.037,.035,.167,.014)
  for(let a of [-1,1])box(handle,c.truck?M.aluminum:c.paint,s*.006,.004,a*.071,.042,.035,.033,.013)
  if(i===1)disc(handle,M.mirror,s*.044,.006,-.064,.007,.003)
 }
 // A hinged fuel flap on the driver's side.
 if(s>0&&!c.hero){
  const z=(c.truck?-1.36:-1.669), h=c.truck?.789:.732
  cable(p,M.black,range(20,0,TAU).map(a=>side(z+.079*Math.cos(a),h+.081*Math.sin(a),.0045)),.0028)
 }
 if(c.truck)cable(p,M.black,range(16).map(h=>side(-1.033,h,.0092)),.007)
 return panel
}
export function body(p,c){
 const {paint,truck,sill,R,F}=c
 const shell=group(p,'Body')
 box(shell,M.dark,0,sill+.055,0,c.b*1.41,.171,c.len-.33,.044)
 patch(shell,M.dark,tEnd,13,(x,f)=>c.end(-1,x,0).lerp(c.end(1,x,0),f),v(0,-1,0))
 let opposite
 for(let s of [-1,1]){
  opposite=bodySide(shell,c,s,opposite)
  patch(shell,paint,tEnd,c.rows,(t,h)=>c.end(s,t,h),v(0,0,s))
  if(s>0)cable(shell,paint,tEnd.map(t=>c.end(1,t,1)),.002,5)
 }
 let span=(a,b)=>unique([0,1],c.stations.filter(z=>z>a&&z<b).map(z=>(z-a)/(b-a)))
 const ts=unique(tEnd,range(34,-.952,.952))
 const rows=span(c.front,F)
 const hood=patch(shell,paint,ts,rows,(t,h)=>c.hood(t,h),Y,null,true)
 // Consistent normals at panel transitions suppress tessellation highlights.
 for(let j=0;j<rows.length;j++)for(let i=0;i<ts.length;i++){
  const t=ts[i],u=rows[j]
  let du=c.hood(t,sat(u+.018)).sub(c.hood(t,sat(u-.018)))
  let dt=c.hood(Math.min(1,t+.014),u).sub(c.hood(Math.max(-1,t-.014),u))
  let n=du.cross(dt).normalize()
  hood.geometry.attributes.normal.setXYZ(j*ts.length+i,n.x,n.y,n.z)
 }
 // A narrow cowl under the windshield seats the wiper pivots.
 patch(shell,M.black,range(25,-.907,.907),[0,.013,.042],(t,h)=>c.hood(t,h,.004),Y)
 // The three open runs meet at ~108°. Centre them on the same
 // corner and overlap by r / tan(54°) to close the mitre in close-up.
 const hem=range(26,-.777,.777).map(t=>c.hood(t,1,.001))
 for(let s of [-1,1]){
  const edge=range(15).map(f=>c.hood(s*mix(.905,.777,f),f,.0025))
  const k=s<0?0:hem.length-1,corner=c.hood(s*.777,1,.00175)
  const meet=prev=>corner.clone().lerp(prev,-.00315/corner.distanceTo(prev))
  edge[edge.length-1]=meet(edge.at(-2))
  hem[k]=meet(hem[k-s])
  cable(shell,M.black,edge,.0043)
 }
 cable(shell,M.black,hem,.0043)
 if(!truck)patch(shell,paint,tEnd,span(R,c.rear),(t,h)=>c.deck(t,h),Y)
 patch(shell,paint,tEnd,16,(t,h)=>c.roof(t,h),Y)
 for(let s of [-1,1]){
  cable(shell,M.seal,range(20).map(f=>c.roof(s*.952,f,.001)),.005)
 }
 return shell
}

// The lower panels fall into a warm, saturated half-tone while the
// bonnet and greenhouse carry broad highlights in the same paint.
export function paintBody(car,c){
 car.traverse(o=>{
  if(!o.isMesh||o.material!==c.paint)return
  let g=o.geometry
  if(g.type!=='BufferGeometry')g=o.geometry=g.clone()
  const points=g.attributes.position,n=points.count
  const cols=new Float32Array(n*3)
  for(let i=0;i<n;i++){
   let y=points.getY(i),z=points.getZ(i)
   let level=y<.09?.79:smooth(c.sill-.016,c.belt(z)*.98,y)
   let warm=smooth(.43,.84,level)
   cols[3*i]=mix(.694,1.019,level)
   cols[3*i+1]=mix(c.hero?.616:.717,c.hero?1.118:1.032,warm)
   cols[3*i+2]=mix(.759,c.hero?.928:1.046,level)
  }
  g.setAttribute('color',new T.BufferAttribute(cols,3))
 })
}
