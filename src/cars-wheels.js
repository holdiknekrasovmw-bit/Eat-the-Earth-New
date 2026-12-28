import * as T from 'three/webgpu'
import {PI,TAU,v,group,X,disc,patch,M,box,canvasMap,groundShade,standard,range} from './cars-form.js'

let tread
export function makeTread(){
 if(tread)return tread
 const treadMap=canvasMap(256,384,(ctx,w,h)=>{
  ctx.fillStyle='#34353a';ctx.fillRect(0,0,w,h)
  // The flashes on the edges catch highlights at grazing incidence.
  for(let i=0;i<8;i++){
   for(let row=0;row<5;row++){
    let y=i*48+(row%3)*13-30, x=w*(row/5)
    const a=8+Math.abs(row-2)*3
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+11,y+(row<2?a:-a));ctx.lineTo(x+29,y+(row<2?a+3:-a-3));ctx.lineTo(x+53,y+(row<2?a*2:-a*2))
    ctx.strokeStyle='#191a1f';ctx.lineWidth=5;ctx.stroke()
    ctx.save();ctx.translate(0,2);ctx.lineWidth=1;ctx.strokeStyle='#686776';ctx.stroke();ctx.restore()
   }
  }
  for(let i=1;i<5;i++){
   let x=w*i/5
   ctx.fillStyle='#17181d';ctx.fillRect(x-4,0,10,h)
   ctx.fillStyle='#49484e';ctx.fillRect(x-6,0,2,h)
  }
 },'tread')
 tread=new T.MeshStandardMaterial({map:treadMap,color:0xbbbfc1,roughness:.83})
 return tread
}
export function raisedLettering(){
 const tex=canvasMap(512,192,(ctx,w,h)=>{
   ctx.fillStyle='#363740';ctx.fillRect(0,0,w,h)
   ctx.fillStyle='#373a41'
   ctx.font='bold 29px sans-serif'
   ctx.textAlign='center';ctx.fillText('TOURING      225 / 45    R 17',w*.5,h*.78)
   ctx.strokeStyle='#141619';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,112);ctx.lineTo(w,112);ctx.stroke()
   ctx.strokeStyle='#32343b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,116);ctx.lineTo(w,116);ctx.stroke()
 },'tires')
 return new T.MeshStandardMaterial({color:0xd5cdd4,map:tex,roughness:.78})
}
let emboss
function wheel(parent,style){
 const truck=style==='pickup',wagon=style==='wagon',hero=!truck&&!wagon
 if(!emboss)emboss=raisedLettering()
 // Wheel-local radius is one, axis points out on positive X.
 const n=hero?48:36
 const hub=truck?.619:.686, rim=hub-.069
 function turn(m,pts,mode,uv=null) {
  return patch(parent,m,range(n),range(pts.length-1),(a,b,i,j)=>{
    const [x,r]=pts[j],phi=TAU*a
    return v(x,r*Math.cos(phi),r*Math.sin(phi))
  },mode,uv)
 }
 // With theta growing y -> z, the tangent crossed by positive x points radially outward.
 turn(M.rubber,[[-.292,.56],[-.332,.80],[-.321,.9],[-.29,.96],[-.26,.99],[-.23,1]],false)
 turn(makeTread(),[[-.265,.987],[-.218,1],[.224,1],[.278,.98]],false,(u,t)=>[1-t,u*9])
 turn(emboss,[[.278,.98],[.312,.951],[.334,.913],[.347,.851],[.342,.77],[.33,hub+.014],[.315,hub]],false,(u,t)=>[u*3,t])
 turn(M.black,[[.323,hub+.03],[.328,hub+.018],[.331,hub-.008]],false)
 // Inner barrel, ventilated brake disc and caliper.
 turn(M.blackTrim,[[.31,hub-.038],[-.196,hub-.038]],false)
 // A closed brake drum provides a solid back to the edible wheel.
 disc(parent,M.black,-.132,0,0,hub-.016,.304,'x',n)
 disc(parent,standard(0x5b6267,.4,.62),.087,0,0,hub-.084,.047,'x',n)
 disc(parent,M.gunmetal,.12,0,0,.25,.043,'x',20)
 box(parent,truck?M.blackTrim:standard(0x982733,.46,.4),.149,-.025,.434,.113,.38,.134,.046)
 turn(M.aluminum,[[.29,hub-.002],[.327,hub],[.339,hub-.018],[.334,hub-.049],[.287,rim-.005]],false)
 turn(M.bright,[[.342,hub-.012],[.343,hub-.029]],false)
 let count=truck?6:wagon?7:5
 for(let j=0;j<count;j++){
  const ang=j*TAU/count
  const p=group(parent,'Alloy spoke')
  p.rotation.x=ang
  let wid=truck?.142:wagon?.084:.129
  // Cast alloy, concave face with a folded edge. A faceted split on the station wagon.
  let layers=[[.12,.127,.216,.00],[.208,.106,.264,.009],[.302,wid*.897,.305,.012],[rim-.066,wid,.348,truck?.018:.041],[rim+.025,wid*1.27,.321,truck?.02:.052]]
  patch(p,standard(0xe4dfd5,.244,.376),[0,.14,.21,.82,.87,1],range(layers.length-1),(u,t,i,jj)=>{
   let [r,w,x,f]=layers[jj]
   return v(x-[.10,.018,.003,0,.011,.10][i],r,f+(u-.5)*2*w)
  },X)
  if(wagon||truck){
   const groove=group(p,'Spoke split')
   groove.position.set(.287,.364,-.004)
   box(groove,M.gunmetal,0,0,0,.015,.274,.024,.005).rotation.z=-.21
  }
  const delta=ang+PI/count
  const py=Math.cos(delta)*.149,pz=Math.sin(delta)*.149
  disc(parent,M.seal,.279,py,pz,.047,.017,'x',10)
  disc(parent,M.bright,.293,py,pz,.029,.026,'x',6)
 }
 disc(parent,M.aluminum,.218,0,0,.199,.127,'x',n)
 disc(parent,M.darkChrome,.282,0,0,.107,.011,'x',22)
 disc(parent,M.aluminum,.292,0,0,.094,.018,'x',22)
 disc(parent,M.bright,.307,0,0,.07,.012,'x',22)
}
const wheelSets=new Map()
export function wheels(parent,c) {
 let template=wheelSets.get(c.type)
 if(!template){
  template=new T.Group()
  wheel(template,c.type)
  wheelSets.set(c.type,template)
 }
 let r=c.wh
 let id=0
 for(let z of c.axes){
  for(let s of [-1,1]){
   const o=template.clone(true)
   o.name='Wheel'; o.foodSlot=++id
   parent.add(o)
   let cx=s*(c.b-.355*r+.002)
   o.position.set(cx,r-.002,z);o.scale.setScalar(r)
   if(s<0)o.rotation.y=PI
   groundShade(parent,cx,z,r*1.85,r*2.22).foodSlot=-id
  }
 }
 groundShade(parent,0,0,c.b*2.8,c.len*1.28)
 groundShade(parent,0,c.axes[0]*.69,c.b*2.3,c.len*.79)
 groundShade(parent,0,c.axes[1]*.69,c.b*2.3,c.len*.79)
}
