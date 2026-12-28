import * as T from 'three/webgpu'
import {PI,TAU,v,group,mesh,Y,Z,box,cable,patch,M,range,unique,smooth,mix,sat,panel,bar,ellipsoid} from './cars-form.js'

function cabinPane(p,c,sign,isSide){
 const rear=!isSide&&sign<0
 const truck=c.truck
 const face=isSide?v(sign,0,0):v(0,0,sign)
 const field=isSide?(t,h,d=0)=>c.cab(sign,mix(c.cabEdge(-1,h),c.cabEdge(1,h),.5+t*.5),h,d):(t,h,d=0)=>c.screen(sign,t,h,d)
 const lo=isSide?.038:rear?.095:.024
 const hi=isSide?.864:rear?.841:.923
 const heights=unique([lo,lo+.004,lo+.011,lo+.024,lo+.04,hi-.081,hi-.046,hi-.02,hi-.007,hi],range(9,lo,hi))
 const allHeights=unique([.25,.60,.72,.76,.852,.867,.923,.936,.973,.979].filter(h=>h>lo&&h<hi),heights)
 const frame=c.paint
 const metal=isSide&&c.wagon?M.aluminum:M.seal
 // Convert a longitudinal coordinate to fractional space on a window row.
 const rel=(z,h)=>2*(z-c.cabEdge(-1,h))/(c.cabEdge(1,h)-c.cabEdge(-1,h))-1
 const edge=(s,h)=>{
  const r=s<0?1:.684
  let corner=(1-Math.sqrt(1-sat(1-(h-lo)/.087)**2))*.093+(1-Math.sqrt(1-sat(1-(hi-h)/.185)**2))*.158
  if(!isSide)return s*((rear?.869:.924)-corner*.47)
  const delta=s>0?.078:(truck?.132:c.wagon?.204:.126)+.019*smooth(lo,.75,h)
  return rel(c.cabEdge(s,h)-s*(delta+corner*r),h)
 }
 const inside=(s,h)=>edge(s,h)-s*(isSide?.022:.026)
 const filter=isSide?M.glass:rear?M.tint:M.wind
 const glassPoint=(t,h,d=0)=>field(mix(edge(-1,h),edge(1,h),t),h,d)
 const pane=patch(p,filter,isSide?23:26,allHeights,(t,h)=>glassPoint(t,h),face)
 // A brushed azure gradient on the upper glazing keeps the cabin readable
 // even when it reflects the shaded side of a nearby tree.
 const samples=pane.geometry.attributes.position.count, values=new Float32Array(samples*3)
 const low=new T.Color(isSide?0x122b46:0x182a43)
 const high=new T.Color(rear?0x346896:isSide?0x477aa5:0x5294c6)
 const stride=samples/allHeights.length
 for(let i=0;i<samples;i++){
  let h=allHeights[Math.floor(i/stride)],x=2*(i%stride)/(stride-1)-1
  let a=smooth(.079,1.08,h-.06*x+.066*x*x)
  low.clone().lerp(high,a).toArray(values,i*3)
 }
 pane.geometry.setAttribute('color',new T.BufferAttribute(values,3))
 patch(p,M.innerGlass,15,allHeights,(t,h)=>glassPoint(t,h,-.008),face).renderOrder=-1
 for(let s of [-1,1]){
  const limits=unique([s<0?0:hi,s<0?lo:1],[.867,.89,.923,.936,.973,.979].filter(h=>s>0&&h>hi))
  patch(p,frame,isSide?27:24,limits,(u,h)=>field(u*2-1,h,0),face)
  patch(p,M.seat,14,limits,(u,h)=>field(u*2-1,h,-.011),face.clone().negate())
  patch(p,frame,4,allHeights,(u,h)=>field(mix(s,edge(s,h),u),h),face)
  patch(p,M.seat,2,allHeights,(u,h)=>field(mix(s,edge(s,h),u),h,-.014),face.clone().negate())
  patch(p,metal,2,allHeights,(u,h)=>field(mix(edge(s,h),inside(s,h),u),h,.003),face)
  cable(p,M.black,allHeights.map(h=>field(edge(s,h),h,.003)),.0036)
 }
 for(let h of [lo,hi]){
  let border=h===lo?(isSide?.041:.057):-.028
  patch(p,metal,24,[h,h+border*.5,h+border],(u,a)=>field(mix(edge(-1,a)-.011,edge(1,a)+.011,u),a,.004),face)
 }
 if(isSide){
  const side=(z,h,d)=>c.cab(sign,z,h,d)
  const pillars=[
   [c.doors[1],-.039,.152],
   ...(c.wagon?[[-1.344,.079,.089]]:[])
  ]
  for(let [z,tilt,width] of pillars){
   let at=h=>z+h*tilt
   patch(p,M.glossBlack,3,heights,(u,h)=>side(at(h)+(u-.5)*width,h,.006),face)
   patch(p,M.seat,2,allHeights,(u,h)=>side(at(h)+(u-.5)*width,h,-.022),face.clone().negate())
   for(let edge of [-1,1]){
    cable(p,M.blackTrim,range(10,lo,hi).map(h=>side(at(h)+edge*.5*width,h,.0065)),.004)
   }
   if(z===c.doors[1])cable(p,M.black,range(15,0,hi).map(h=>side(at(h),h,.007)),.005)
  }
  // Gasket around forward quarter and the reflective cap on the mirror mount.
  let q=side(c.front-.194,.093,.016)
  panel(p,M.glossBlack,[[.815,lo],[.957,lo],[.882,.392],[.826,.322]],field,face,.005,M.seal,.004)
  mirror(p,c,sign,q)
  if(c.truck){
   cable(p,M.black,range(11).map(h=>side(mix(c.doors[0],c.roofR+.016,h),h,.002)),.005)
  }
  cable(p,M.seal,range(13).map(u=>field(mix(edge(-1,lo),edge(1,lo),u),lo,.004)),.0045)
 }else{
  let screen=(t,h,d)=>c.screen(sign,t,h,d)
  if(!rear||!truck){
   for(let j of (rear?[0]:[-1,1])){
    const t0=j===-1?-.724:j===1?.062:.089
    const t1=j===-1?-.115:j===1?.678:-.518
    const pivot=screen(t0,lo+.016,.019)
    bar(p,M.black,pivot,screen(t0,lo+.028,.048),.013)
    const blade=screen(mix(t0,t1,.746),lo+.067,.037)
    bar(p,M.seal,pivot,blade,.009)
    const path=range(12).map(u=>screen(mix(t0+.146,t1+.178,u),lo+.041+.054*u+.009*Math.sin(u*PI),.031))
    cable(p,M.black,path,.011,6)
    cable(p,M.blackTrim,path.map(q=>q.add(v(0,.006,.005*sign))),.003,4)
   }
  }
  if(rear){
   for(let j=0;j<7;j++){
    let h=mix(.22,.745,j/6)
    cable(p,M.blackTrim,range(12,-.766,.766).map(t=>screen(t,h,.002)),.0012,3)
   }
  }
 }
}
function mirror(p,c,s,q){
 const o=group(p,'Wing mirror',q.x,q.y,q.z)
 if(s<0)o.scale.x=-1
 const factor=c.truck?1.26:c.hero?1.177:1.096
 o.scale.multiplyScalar(factor)
 const center=v(.123,.071,-.057)
 bar(o,M.seal,v(-.038,-.018,.008),v(.113,.052,-.056),.039,12,.029)
 bar(o,M.glossBlack,v(.024,.013,-.022),v(.081,.043,-.045),.031,10)
 // A continuous waist seam between the painted cover and lower gasket.
 const surface=(angle,h,d=0)=>{
  const r=Math.pow(1-Math.abs(h)**2.81,.355)
  const x=Math.cos(angle)*r
  return center.clone().add(v(x*.112,.067*h+.004*x*h,.003+.103*Math.sin(angle)*r-.012*x+d))
 }
 const angles=range(22,0,PI)
 const lower=[-1,-.981,-.937,-.856,-.72,-.538,-.344]
 const upper=[-.344,-.161,.05,.275,.481,.692,.817,.902,.966,.991,1]
 patch(o,M.seal,angles,lower,(a,h)=>surface(a,h),Z)
 patch(o,c.truck?M.glossBlack:c.paint,angles,upper,(a,h)=>surface(a,h),Z)
 const rim=[...upper.map(h=>surface(0,h)),...upper.slice(0,-1).reverse().map(h=>surface(PI,h)),
  ...lower.slice(0,-1).reverse().map(h=>surface(PI,h)),...lower.slice(1).map(h=>surface(0,h))]
 patch(o,M.mirror,rim.map((_,i)=>i),[.001,.333,.866,1],(i,f)=>center.clone().lerp(rim[i],f).add(v(0,0,-.004*(1-f))),v(0,0,-1))
 cable(o,M.black,rim,.0063,6)
 cable(o,M.bright,range(9,.039,.922).map(a=>surface(a,-.314,.002)),.0048,5)
}
function cockpit(p,c){
 const {truck,hero}=c
 const y=c.belt(0),z=c.front,w=c.b
 const up=y+.03
 // Molded inner door cards, dashboard, and parcel shelf.
 box(p,M.dark,0,y-.19,(c.front+c.rear)*.5,w*1.69,.26,c.front-c.rear,.06)
 for(let s of [-1,1]){
  box(p,M.seat,s*(w-.165),y-.122,(c.front+c.rear)*.5,.109,.199,c.front-c.rear-.1,.055)
 }
 box(p,M.seat,0,up-.159,z-.151,w*1.69,.186,.398,.074)
 box(p,M.black,0,up-.041,z-.193,w*1.52,.04,.234,.013)
 box(p,M.seal,0,c.belt(c.rear)-.046,c.rear+.183,w*1.63,.084,.355,.03)
 for(let s of [-1,1]){
  const face=v(0,0,-s)
  patch(p,M.black,range(20,-1,1),[0,1],(t,h)=>c.screen(s,t,0,-.005).add(v(0,-.231*h,0)),face)
 }
 const frontSeatZ=truck?.064:-.118
 const rearSeatZ=truck?-.672:hero?-.911:-1.096
 for(let row=0;row<2;row++){
  const zSeat=row?rearSeatZ:frontSeatZ
  const level=y+.041+(row?-.023:0)+(hero?.049:.064)
  for(let sign of [-1,1]){
   const x=sign*(w*.419)
   let seat=group(p,'Bucket seat',x,level,zSeat)
   seat.rotation.x=-.142
   box(seat,M.seat,0,-.209,0,.467,.589,.155,.079)
   box(seat,M.stitch,0,-.18,.066,.281,.429,.058,.028)
   for(let side of [-1,1]){
    box(seat,M.seat,side*.165,-.157,.053,.104,.416,.136,.054)
    bar(seat,M.darkChrome,v(.065*side,.041,0),v(.065*side,.168,0),.008,7)
   }
   box(seat,M.seat,0,.194,0,.235,.179,.155,.071)
   box(seat,M.stitch,0,.201,.062,.181,.142,.038,.021)
  }
 }
 const sx=w*.407
 ellipsoid(p,M.blackTrim,sx,y+.013,z-.286,.221,.109,.189)
 const steering=group(p,'Steering wheel',sx,y+.002,z-.431)
 steering.rotation.x=.402
 mesh(steering,M.seal,new T.TorusGeometry(.163,.016,6,24))
 box(steering,M.blackTrim,0,-.014,0,.142,.098,.048,.021)
 for(let a of [0,PI,-.5*PI])bar(steering,M.blackTrim,v(),v(.162*Math.cos(a),.162*Math.sin(a),0),.018)
 box(p,M.blackTrim,0,y+.056,z-.31,.187,.117,.041,.014)
 const mirror=c.screen(1,0,.836,-.106)
 bar(p,M.seal,mirror,c.screen(1,0,.922,-.004),.012)
 box(p,M.glossBlack,mirror.x,mirror.y,mirror.z,.231,.073,.047,.021)
}
function luggage(p,c){
 // Rail channel and raised rails on the family wagon.
 if(c.wagon){
  for(let s of [-1,1]){
   for(let a of [.089,.894]){
    let q=c.roof(.804*s,a)
    box(p,M.seal,q.x,q.y+.017,q.z,.073,.072,.194,.032)
   }
   let path=range(24,.038,.947).map(f=>c.roof(.804*s,f,.073*smooth(.038,.127,f)*smooth(.947,.856,f)))
   cable(p,M.aluminum,path,.022,8)
  }
 }else if(c.hero){
  const base=c.roof(0,.153)
  ellipsoid(p,M.black,base.x,base.y+.012,base.z,.046,.026,.062)
  bar(p,M.seal,base,base.clone().add(v(0,.202,-.141)),.011,8,.005)
 }
 // Integrated trailing edge with a high-level centre stop lamp.
 const top=(t,f)=>c.screen(-1,t,1,-.058+f*(c.truck?.106:.192)).add(v(0,.003+.022*Math.sin(f*PI)-.025*f,0))
 patch(p,c.paint,range(20,-1,1),5,top,Y)
 patch(p,c.paint,range(20,-1,1),[0,.2,1],(t,h)=>top(t,1).add(v(0,-h*.044,.019*h)),v(0,0,-1))
 cable(p,M.redLens,range(16,-.32,.32).map(t=>top(t,1).add(v(0,-.017,-.004))),.012,6)
}
function cargoBox(p,c){
 const {R,rear,b}=c
 const y=c.belt(R),bottom=y-.364,z=(R+rear)*.5
 box(p,M.blackTrim,0,bottom,z,2*b-.143,.053,rear-R+.04,.026)
 for(let i=-8;i<=8;i++)box(p,M.rubber,i*.089,bottom+.028,z,.044,.024,rear-R-.061,.009)
 for(let s of [-1,1]){
  box(p,M.blackTrim,s*(b-.171),y-.193,z,.154,.373,rear-R,.029)
  box(p,M.rubber,s*(b-.146),y+.006,z,.197,.039,rear-R+.062,.019)
  box(p,M.blackTrim,s*(b-.22),bottom+.062,c.axes[0],.278,.196,.803,.077)
  box(p,M.rubber,0,y-.193,z+s*(rear-R)*.5,1.625,.375,.116,.035)
 }
 box(p,c.paint,0,y-.067,R-.018,1.724,.117,.176,.052)
}
export function cabin(parent,c){
 const p=group(parent,'Cabin')
 cockpit(p,c)
 patch(p,M.seat,range(18,-1,1),12,(t,h)=>c.roof(t,h,-.012),v(0,-1,0))
 for(let s of [-1,1]){
  cabinPane(p,c,s,false)
  cabinPane(p,c,s,true)
 }
 luggage(p,c)
 if(c.truck)cargoBox(p,c)
}
