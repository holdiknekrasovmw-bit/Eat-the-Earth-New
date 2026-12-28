/* A steel step-through roadster with matching mudguards and a removable basket.
 * All measurements are in metres. Local Z is forward, the crank faces -X. */
import * as T from 'three/webgpu'
import {PI,TAU,v,X,Y,Z,group,mesh,M,standard,disc,cable,bar,box,ellipsoid,patch,mix,range,groundShade} from './cars-form.js'
import {wovenBasket} from './bike-basket.js'

const mint=new T.MeshPhysicalMaterial({color:0x53d6ae,roughness:.24,metalness:.23,clearcoat:.83,clearcoatRoughness:.13,ior:2.13})
const emerald=standard(0x267b68,.34,.18)
const ivory=standard(0xffefd1,.52,.05)
const whitewall=standard(0xe3cf9e,.76,.035)
const leather=standard(0x7e3617,.62,.03)
const honey=standard(0xb75e31,.53,.03)
const piping=standard(0xd49a65,.48,.02)
const brass=standard(0xc9934c,.26,.59)
const steel=M.aluminum,bright=M.bright,black=M.seal
const radius=.341,base=.551
const crank=v(0,.287,-.094),seatPost=v(0,.768,-.212),headBottom=v(0,.724,.421),headTop=v(0,.912,.368)
const hub=s=>v(0,radius,s*base)
const offset=(q,x,y=0,z=0)=>q.clone().add(v(x,y,z))
function bentTube(p,m,knots,r,n=16,sides=8){
 const curve=new T.CatmullRomCurve3(knots)
 return mesh(p,m,new T.TubeGeometry(curve,n,r,sides,false))
}
function sleeve(p,m,a,b,along,width,r,n=12){
 const d=b.clone().sub(a).normalize().multiplyScalar(width*.5)
 const q=a.clone().lerp(b,along)
 return bar(p,m,q.clone().sub(d),q.clone().add(d),r,n)
}
function wheel(p,s){
 const origin=hub(s)
 const g=group(p,s>0?'Front wheel':'Rear wheel',origin.x,origin.y,origin.z)
 g.foodSlot=s>0?2:1
 const arc=range(64,0,TAU)
 const radial=(x,r,a)=>v(x,r*Math.sin(a),r*Math.cos(a))
 const ring=(m,profile,outward=true)=>{
  patch(g,m,arc,profile.map(e=>e[0]),(a,t,i,j)=>radial(t,profile[j][1],a),outward)
 }
 ring(M.rubber,[[-.016,.297],[-.022,.305],[-.024,.317],[-.021,.329],[-.014,.337],[-.007,.34],[0,.341],[.007,.34],[.014,.337],[.021,.329],[.024,.317],[.022,.305],[.016,.297]])
 ring(steel,[[-.014,.302],[-.015,.297],[-.014,.286],[-.009,.278],[.009,.278],[.014,.286],[.015,.297],[.014,.302]],false)
 for(let sign of [-1,1]){
  ring(whitewall,[[.0229,.304],[.0246,.313],[.0246,.318],[.0236,.324]].map(([x,r])=>[x*sign,r]),sign<0)
  ring(bright,[[.0152,.293],[.0154,.299]].map(([x,r])=>[x*sign,r]),sign<0)
  disc(g,steel,.032*sign,0,0,.029,.007,'x',18)
  disc(g,bright,.058*sign,0,0,.016,.017,'x',14)
  disc(g,M.gunmetal,.068*sign,0,0,.011,.011,'x',6)
 }
 disc(g,M.darkChrome,0,0,0,.018,.091,'x',18)
 disc(g,bright,0,0,0,.014,.118,'x',18)
 // Opposing spoke groups lace through holes in each hub flange.
 for(let i=0;i<36;i++){
  const a=TAU*i/36+.053*s
  const side=i%2?1:-1, direction=i%4<2?1:-1
  bar(g,(i%3===0?M.gunmetal:steel),radial(side*.033,.024,a+direction*.889),radial(0,.28,a),.00116,4)
  bar(g,M.gunmetal,radial(0,.264,a),radial(0,.282,a),.00243,4)
 }
 const valve=.305+s*1.531
 bar(g,black,radial(0,.243,valve),radial(0,.281,valve),.0038,6)
 bar(g,brass,radial(0,.251,valve),radial(0,.27,valve),.0043,6)
}
function guard(parent,s){
 const axle=hub(s)
 const start=s>0?.968:.678,end=s>0?PI+.44:PI+.267
 const steps=range(35,start,end)
 const q=(a,h,r=.369)=>v(h*.033,radius+(r-.013*h*h)*Math.sin(a),s*base+(r-.013*h*h)*Math.cos(a))
 patch(parent,mint,steps,range(7,-1,1),(a,h)=>q(a,h),true)
 patch(parent,M.gunmetal,steps,range(4,-1,1),(a,h)=>q(a,h,.365),false)
 for(let sign of [-1,1]){
  const stay=s>0?3.246:2.97
  cable(parent,bright,steps.map(a=>q(a,sign)),.0031,4)
  bar(parent,steel,offset(axle,.044*sign),q(stay,sign),.0038,6)
  let end=q(stay,sign)
  disc(parent,M.gunmetal,end.x,end.y,end.z,.0064,.011,'x',8)
 }
 if(s<0){
  const point=q(2.671,0)
  const light=group(parent,'Tail light',point.x,point.y,point.z)
  light.rotation.x=.494
  box(light,steel,0,.003,.004,.063,.045,.034,.015)
  box(light,M.redLens,0,.004,-.021,.048,.031,.017,.008)
  bar(light,M.brake,v(-.021,.004,-.03),v(.021,.004,-.03),.003,5)
  patch(parent,leather,range(5,-1,1),[0,.1,.927,1],(t,h)=>q(end,t*(1-.173*h)).add(v(0,-.077*h,.019*h)),v(0,0,-1))
  for(let i of [-1,1]){
   const tip=q(end,i*.671)
   disc(parent,brass,tip.x,tip.y-.009,tip.z,.005,.009,'z',8)
  }
 }
}
function frame(p){
 bar(p,mint,crank,seatPost,.0182,14)
 const down=[crank,v(0,.31,-.011),v(0,.368,.107),v(0,.49,.247),v(0,.644,.351),offset(headBottom,0,.056,-.015)]
 const upper=[offset(crank,0,.113,-.028),v(0,.424,.015),v(0,.49,.141),v(0,.622,.245),v(0,.797,.331),offset(headTop,0,-.032,.01)]
 bentTube(p,mint,down,.022,23,12)
 bentTube(p,mint,upper,.013,21,10)
 bar(p,mint,headBottom,headTop,.0247,16)
 for(let m of [.032,.971])sleeve(p,steel,headBottom,headTop,m,.022,.0269)
 for(let m of [.181,.814])sleeve(p,brass,headBottom,headTop,m,.005,.0256)
 for(let m of [.189,.793])sleeve(p,ivory,crank,seatPost,m,.013,.0188)
 for(let m of [.165,.811])sleeve(p,brass,crank,seatPost,m,.0033,.0193)
 for(let m of [.165,.743]){
  const u=(new T.CatmullRomCurve3(down)).getPoint(m),w=(new T.CatmullRomCurve3(upper)).getPoint(m)
  bar(p,mint,u,w,.008,9)
 }
 disc(p,emerald,crank.x,crank.y,crank.z,.034,.074,'x',20)
 disc(p,bright,crank.x,crank.y,crank.z,.028,.138,'x',20)
 for(let i of [-1,1]){
  let rear=offset(hub(-1),i*.046),front=offset(hub(1),i*.049)
  bar(p,mint,rear,offset(seatPost,i*.012,-.029,.006),.009,10,.011)
  bar(p,mint,rear,offset(crank,i*.022),.0103,10,.0136)
  disc(p,mint,rear.x,rear.y,rear.z,.025,.008,'x',16)
  disc(p,steel,front.x,front.y,front.z,.021,.008,'x',16)
  let fork=[front,offset(front,0,.047,-.04),offset(front,-i*.005,.13,-.08),offset(headBottom,i*.042,-.047,.017),offset(headBottom,i*.033,-.009,.009)]
  bentTube(p,mint,fork,.0125,16,9)
  const crown=v(i*.041,.671,.442)
  bar(p,bright,crown,offset(headBottom,.028*i,-.007,.006),.015,9)
 }
 bar(p,steel,v(-.037,.717,.429),v(.037,.717,.429),.017,10)
 // Cable-actuated rim brakes.
 for(let s of [-1,1]){
  const top=s>0?v(0,.706,.436):v(0,.655,-.298)
  const pinch=s>0?v(0,.626,.45):v(0,.535,-.337)
  for(let i of [-1,1]){
   bentTube(p,steel,[top,offset(top,i*.042,-.023),offset(pinch,i*.031)],.0068,9,7)
   box(p,M.seal,i*.023,pinch.y,pinch.z,.014,.018,.037,.005)
  }
 }
}
function transmission(p){
 const hubZ=-base,y=radius
 const arm=.173,angle=.68
 // Small rear cog, five-spoke crank and continuous chain.
 disc(p,M.gunmetal,-.047,y,hubZ,.045,.012,'x',23)
 disc(p,M.darkChrome,-.054,crank.y,crank.z,.107,.009,'x',32)
 disc(p,mint,-.059,crank.y,crank.z,.099,.009,'x',32)
 disc(p,ivory,-.066,crank.y,crank.z,.068,.006,'x',26)
 disc(p,mint,-.071,crank.y,crank.z,.064,.005,'x',26)
 let chain=[]
 for(let a of range(19,-PI/2,PI/2))chain.push(v(-.05,crank.y+.11*Math.sin(a),crank.z+.11*Math.cos(a)))
 for(let a of range(13,PI/2,PI*1.5))chain.push(v(-.05,y+.047*Math.sin(a),hubZ+.047*Math.cos(a)))
 chain.push(chain[0])
 const path=new T.CatmullRomCurve3(chain.slice(0,-1),true)
 mesh(p,M.gunmetal,new T.TubeGeometry(path,108,.0051,5,true))
 for(let i=0;i<36;i++){
  const q=path.getPointAt(i/36)
  disc(p,steel,-.056,q.y,q.z,.0024,.0023,'x',5)
 }
 // A pressed chainguard carried back to the rear sprocket.
 function line(a,b,offset=0){return v(-.066-offset,.398+.012*Math.sin(a*PI)-.042*b,mix(hubZ-.015,crank.z,a))}
 patch(p,mint,18,4,(u,t)=>line(u,t),v(-1,0,0))
 cable(p,ivory,range(16).map(u=>line(u,.611,.002)),.0027,5)
 cable(p,bright,range(17).map(u=>line(u,0,.001)),.0038,5)
 for(let i of [-1,1]){
  const root=offset(crank,i*.077),end=offset(root,0,i*arm*Math.sin(angle),i*arm*Math.cos(angle))
  bar(p,steel,root,end,.015,8,.011)
  disc(p,M.darkChrome,root.x,root.y,root.z,.019,.023,'x',7)
  disc(p,M.gunmetal,end.x+i*.059,end.y,end.z,.01,.128,'x',8)
  for(let j of [-1,1]){
   box(p,black,end.x+i*.065,end.y,end.z+j*.026,.096,.023,.021,.006)
   box(p,M.orange,end.x+i*.065,end.y,end.z+j*.036,.068,.012,.004)
   bar(p,steel,offset(end,i*(.067+.046*j),0,-.037),offset(end,i*(.067+.046*j),0,.037),.004,6)
  }
 }
}
function saddle(p){
 const postTop=v(0,.873,-.234)
 bar(p,steel,seatPost,postTop,.014,13)
 sleeve(p,bright,crank,seatPost,1,.023,.0227)
 disc(p,M.gunmetal,seatPost.x,seatPost.y,seatPost.z,.009,.056,'x',8)
 const back=v(0,.918,-.351)
 for(let i of [-1,1]){
  bar(p,M.darkChrome,offset(postTop,i*.023,0,.099),offset(postTop,i*.057,-.027,-.087),.005,7)
  bar(p,M.gunmetal,postTop,offset(postTop,i*.048),.014,8)
  let spring=range(37,0,TAU*3.66).map(t=>offset(back,i*.058+.015*Math.cos(t),-.071+.0024*t,.041+.015*Math.sin(t)))
  cable(p,steel,spring,.0035,5)
 }
 const stations=[[0,.004,.019],[.015,.041,.021],[.055,.076,.019],[.127,.098,.012],[.19,.104,.006],[.28,.097,.001],[.365,.080,-.003],[.53,.051,-.006],[.722,.035,-.004],[.85,.033,.001],[.922,.029,.001],[.977,.021,-.002],[1,.003,-.01]]
 const contour=new T.CatmullRomCurve3(stations.map(([u,w,dy])=>v(w,dy,u*.268)))
 function profile(u,t,h=0){
  const q=contour.getPoint(u)
  const crown=.011+.009*Math.sin(PI*u)
  return offset(back,t*q.x,q.y-crown*t*t+h,q.z)
 }
 const length=range(32)
 patch(p,leather,length,range(12,-1,1),(u,t)=>profile(u,t),Y)
 for(let i of [-1,1]){
  patch(p,honey,length,[0,.246,.716,1],(u,t)=>profile(u,i*(1-.172*t*t),-.031*t),v(i,0,0))
  cable(p,piping,length.map(u=>profile(u,i)),.0019,5)
  for(let k of [.13,.212,.302,.829]){
   const q=profile(k,.858*i,.0008)
   ellipsoid(p,brass,q.x,q.y,q.z,.0043,.0023,.0043,8)
  }
 }
 for(let u of [0,1])patch(p,leather,range(6,-1,1),3,(t,h)=>profile(u,t*(1-.172*h*h),-.031*h),v(0,0,u*2-1))
 patch(p,leather,length,range(5,-1,1),(u,t)=>profile(u,t*.828,-.031),v(0,-1,0))
}
function handlebar(p){
 const center=v(0,1.039,.397)
 bentTube(p,bright,[headTop,v(0,.982,.344),v(0,1.016,.35),center],.014,15,10)
 bar(p,M.darkChrome,offset(center,-.032),offset(center,.032),.018,12)
 for(let i of [-1,1]){
  const grip=v(i*.278,1.087,.266),end=v(i*.319,1.079,.135)
  const line=[center,offset(center,i*.101),offset(center,i*.183,.029),offset(center,i*.243,.049,-.05),grip,end]
  bentTube(p,bright,line,.0124,17,9)
  bar(p,honey,grip,end,.0187,14,.0179)
  for(let k of [.026,.957])sleeve(p,brass,grip,end,k,.009,.0196)
  for(let k of [.11,.16,.79,.84])sleeve(p,leather,grip,end,k,.003,.0191)
  let mount=offset(grip,-.007*i,0,.026)
  ellipsoid(p,M.gunmetal,mount.x,mount.y,mount.z,.026,.022,.023,10)
  const blade=offset(mount,.084*i,-.021,-.123)
  bentTube(p,steel,[mount,offset(mount,.031*i,.002,.003),offset(mount,.062*i,-.012,-.041),blade],.0052,10,7)
  ellipsoid(p,bright,blade.x,blade.y,blade.z,.009,.009,.009,8)
  const route=[mount,offset(mount,-.093*i,.02,.046),v(.062*i,1.004,.451),v(.041*i,.804,.421)]
  if(i===1)route.push(v(.021,.698,.449))
  else route.push(v(-.033,.741,.286),v(-.015,.586,.219),v(-.017,.489,.12),v(-.022,.428,.003),v(-.027,.406,-.092),v(-.028,.448,-.159),v(-.021,.631,-.232),v(-.009,.655,-.299))
  bentTube(p,black,route,.0028,41,5)
 }
 const bell=v(.201,1.12,.381)
 disc(p,black,bell.x,bell.y-.021,bell.z,.026,.014,'y',14)
 ellipsoid(p,brass,bell.x,bell.y,bell.z,.032,.025,.032,18)
 disc(p,bright,bell.x,bell.y+.025,bell.z,.006,.005,'y',9)
 bar(p,M.darkChrome,offset(bell,0,-.019),offset(bell,.01,.004,-.046),.004,6)
 ellipsoid(p,black,bell.x+.01,bell.y+.005,bell.z-.046,.012,.008,.009,8)
}
function equipment(p){
 for(let i of [-1,1]){
  let loop=[v(.068*i,.739,-.723),v(.077*i,.739,-.658),v(.077*i,.739,-.354),v(.068*i,.739,-.304)]
  bentTube(p,steel,loop,.0065)
  for(let k of [0,2])bar(p,steel,offset(hub(-1),i*.056),loop[k],.0053)
  bar(p,steel,loop[3],offset(seatPost,i*.02,-.019),.0047)
 }
 for(let z of [-.724,-.619,-.51,-.402,-.306])bar(p,steel,v(-.071,.739,z),v(.071,.739,z),.005)
 bentTube(p,bright,[v(-.041,.744,-.67),v(-.041,.744,-.421),v(0,.756,-.372),v(.041,.744,-.421),v(.041,.744,-.67)],.0047)
 // The kickstand rests to the left of the drivetrain.
 const foot=v(.233,.0286,-.319)
 bar(p,steel,v(.039,.309,-.167),foot,.0095)
 ellipsoid(p,black,foot.x,foot.y+.006,foot.z,.018,.012,.024,10)
 const light=v(0,.747,.761)
 bar(p,steel,v(0,.683,.571),offset(light,0,-.024,-.018),.008,6)
 ellipsoid(p,mint,light.x,light.y,light.z-.028,.041,.041,.043,16)
 disc(p,bright,light.x,light.y,light.z+.005,.042,.021,'z',20)
 disc(p,brass,light.x,light.y,light.z+.016,.038,.006,'z',20)
 ellipsoid(p,M.led,light.x,light.y,light.z+.021,.035,.035,.015,18)
 for(let k of [-2,-1,0,1,2]){
  let u=k*.011
  const height=Math.sqrt(.001154-u*u)
  let path=range(8,-height,height).map(h=>offset(light,u,h,.021+.015*Math.sqrt(Math.max(0,1-(u*u+h*h)/.001225))))
  cable(p,ivory,path,.0014,4)
 }
 for(let i of [-1,1]){
  bar(p,steel,v(.053*i,.342,base),v(.118*i,.77,.671),.005)
  bentTube(p,emerald,[v(.118*i,.765,.683),v(.118*i,.765,.482),v(.083*i,.808,.432),v(.019*i,.867,.397)],.0055)
 }
}
export function buildBike(parent){
 const root=group(parent,'Mint roadster')
 const p=group(root,'Frame and wheels')
 p.rotation.z=-.098
 for(let s of [-1,1]){
  wheel(p,s);guard(p,s)
  groundShade(root,0,s*base,.128,.341)
 }
 frame(p);transmission(p);saddle(p);handlebar(p);equipment(p);const basket=group(p,'Sunflower basket');basket.foodSlot=3;wovenBasket(basket)
 const shade=groundShade(root,.072,.018,.598,1.67)
 shade.material=shade.material.clone();shade.material.opacity=.17
 return root
}
