import * as T from 'three/webgpu'
import {PI,TAU,v,group,mesh,Z,box,cable,patch,M,range,unique,smooth,mix,sat,panel,bar,disc,canvasMap,standard} from './cars-form.js'

function license(p,c,s,height){
 const q=c.end(s,0,height,.024)
 const g=group(p,'Registration',q.x,q.y,q.z)
 if(s<0)g.rotation.y=PI
 box(g,M.black,0,0,-.014,.365,.185,.032,.013)
 box(g,M.aluminum,0,0,.004,.317,.158,.012,.006)
 const tex=platePaint(c.plate)
 const plate=new T.MeshStandardMaterial({map:tex,color:0xffffff,roughness:.42,metalness:.1})
 mesh(g,plate,new T.PlaneGeometry(.307,.151),0,0,.0108)
 for(let x of [-1,1])for(let y of [-1,1])disc(g,M.gunmetal,.089*x,.065*y,.012,.005,.004,'z',8)
}
const grilleEdge=standard(0x3e4254,.323,.183)
const grilleWeb=standard(0x222b3b,.55,.081)
const reflector=standard(0xa8c3d9,.209,.391)
const amber=standard(0xff8e19,.245,.054)
reflector.name='Projector'
amber.name='Signal'
M.lens.name='Lamp cover'
function grille(p,c,upper){
 const truck=c.truck
 const bottom=upper?(truck?.392:.558):(truck?.049:.117)
 const top=upper?(truck?.918:.826):(truck?.19:.319)
 const shape=(u,t,d=0)=>{
  let h=mix(bottom,top,t)
  let span=upper?(truck?.565:mix(.304,c.wagon?.509:.395,t)):(truck?.508:mix(.607,.522,t))
  const edge=(upper?.082:.047)*(1-Math.sqrt(1-sat(1-t/.354)**2))+.062*(1-Math.sqrt(1-sat(1-(1-t)/.276)**2))
  return c.end(1,(span-edge)*u,h+.015*(u*u)*(upper?1:-1),d)
 }
 const rows=unique(range(10),[.007,.025,.071,.965,.991])
 patch(p,M.dark,range(20,-1,1),rows,(u,t)=>shape(u,t,.011),Z)
 const rim=[
  ...range(20,-1,1).map(u=>shape(u,0,.019)),
  ...rows.slice(1).map(t=>shape(1,t,.019)),
  ...range(20,1,-1).slice(1).map(u=>shape(u,1,.019)),
  ...rows.slice(0,-1).reverse().map(t=>shape(-1,t,.019))
 ]
 cable(p,truck&&upper?M.aluminum:M.glossBlack,rim,truck&&upper?.026:.015,8)
 if(upper&&c.hero){
  // A cast grille with gently rounded, staggered honeycomb cells.
  for(let row=0;row<4;row++){
   const y=(row+.5)/4
   for(let j=-4;j<=4;j++){
    const x=(j+(row%2?.5:0))*.235
    if(Math.abs(x)>.894)continue
    const ring=[[1,0],[.864,.614],[.657,1],[-.657,1],[-.864,.614],[-1,0],[-.864,-.614],[-.657,-1],[.657,-1],[.864,-.614],[1,0]]
    patch(p,grilleWeb,ring.map((_,i)=>i),[0,.32,.76,1],(i,k,a,b)=>{
     const [dx,dy]=ring[i],r=1-k*.231
     return shape(x+.119*r*dx,y+.13*r*dy,[.026,.033,.031,.019][b])
    },Z)
   }
  }
  cable(p,grilleEdge,range(23,-.914,.914).map(u=>shape(u,.046,.036)),.0065,6)
  return
 }
 const count=upper?truck?5:3:2
 for(let i=-4;i<=4;i++){
  cable(p,M.blackTrim,range(8,.05,.951).map(t=>shape(i/4.82,t,.019)),truck?.008:.006,4)
 }
 for(let i=1;i<=count;i++){
  const row=i/(count+1)
  const metal=upper&&(truck||c.wagon&&i===count)
  patch(p,metal?M.aluminum:M.blackTrim,range(16,-.982,.982),[0,.5,1],(u,q)=>shape(u,row+(q-.5)*(truck?.083:.086),.022+.014*Math.sin(q*PI)),Z)
 }
}
function beam(p,chart){
 const ring=(a,b,d)=>chart(.421+Math.cos(a)*.321*b,.487+Math.sin(a)*.409*b,d)
 function turn(m,pts){
  patch(p,m,range(28,0,TAU),pts.map(e=>e[0]),(a,t,i,j)=>ring(a,t,pts[j][1]),Z)
 }
 turn(M.darkChrome,[[1,.023],[.972,.032],[.913,.026]])
 turn(M.bright,[[.926,.028],[.895,.032],[.729,.024],[.536,.023]])
 turn(reflector,[[.543,.023],[.393,.037],[.005,.047]])
 cable(p,M.led,range(14,.22*PI,.891*PI).map(a=>ring(a,.667,.033)),.0064,6)
}
function frontCorner(p,c,side){
 const {truck,wagon}=c
 function chart(u,f,d=0){
  const left=truck?.613:wagon?.547:.411
  const right=truck?.976:.987
  const radius=(1-Math.sqrt(1-sat(1-f/.36)**2))*.076+(1-Math.sqrt(1-sat(1-(1-f)/.427)**2))*.079
  const x=mix(left+radius+.039*(1-f),right-radius-.011*(1-f),u)
  const top=truck?.917:(wagon?.825:.847)+.144*u
  const bottom=truck?.491:.507+.066*u
  const h=mix(bottom+(truck?.005:.124)*u*u,top-.044*smooth(.82,1,u),f)
  const q=c.end(1,side*x,h,d)
  return q
 }
 const us=range(21),vs=unique(range(10),[.011,.043,.079,.913,.957,.989])
 patch(p,M.darkChrome,us,vs,(u,h)=>chart(u,h,.012),Z)
 const border=[
  ...us.map(u=>chart(u,0,.015)),...vs.slice(1).map(h=>chart(1,h,.015)),
  ...us.slice(0,-1).reverse().map(u=>chart(u,1,.015)),...vs.slice(0,-1).reverse().map(h=>chart(0,h,.015))
 ]
 cable(p,M.black,border,.0095,7)
 patch(p,M.aluminum,range(18,.023,.977),range(10,.057,.943),(u,h)=>chart(u,h,.018),Z)
 patch(p,M.gunmetal,range(16,.035,.88),range(9,.139,.908),(u,h)=>chart(u,h,.022),Z)
 if(truck){
  patch(p,M.bright,range(13,.059,.799),range(3,.547,.826),(u,h)=>chart(u,h,.028),Z)
  patch(p,M.bright,range(13,.059,.799),range(3,.207,.465),(u,h)=>chart(u,h,.028),Z)
  for(let k=1;k<5;k++)cable(p,M.gunmetal,[chart(k*.149,.191,.033),chart(k*.149,.88,.033)],.004)
 }else beam(p,chart)
 patch(p,amber,range(7,.807,.95),range(8,.104,.871),(u,h)=>chart(u,h,.028),Z)
 cable(p,M.bright,range(17,.061,.802).map(u=>chart(u,.13,.026)),.008,6)
 cable(p,M.led,range(20,.052,.915).map(u=>chart(u,.926,.022)),.008,7)
 patch(p,M.lens,us,vs,(u,h)=>chart(u,h,.019+.038*Math.sin(PI*h)*Math.sin(PI*u)),Z)
 // A pair of small corner openings in the bumper.
 if(!truck){
  function pod(u,t,d=0){
   let x=mix(.647-.036*t,.872+.031*t,u)
   let inset=(smooth(.244,0,t)+smooth(.739,1,t))*(u-.5)*.055
   return c.end(1,side*(x-inset),mix(.126+.008*u,.313+.026*u,t),d)
  }
  patch(p,M.blackTrim,10,12,(u,t)=>pod(u,t,.012),Z)
  patch(p,M.black,range(10,.097,.912),range(8,.108,.874),(u,t)=>pod(u,t,.018),Z)
  patch(p,M.gunmetal,range(11,.19,.848),[0,.61,1],(u,t)=>pod(u,.351+t*.276,.025+.007*t),Z)
  cable(p,reflector,range(9,.226,.815).map(u=>pod(u,.628,.031)),.0045,6)
 }else{
  const q=c.end(1,side*.719,.264,.026)
  box(p,M.black,q.x,q.y,q.z,.171,.098,.054,.026)
  box(p,M.bright,q.x,q.y,q.z+.024,.141,.062,.033,.016)
 }
}
const ruby=new T.MeshPhysicalMaterial({
 color:0xca0e1b,metalness:.19,roughness:.16,clearcoat:.91,clearcoatRoughness:.08,ior:2.32
})
function rearCorners(p,c,s){
 const dir=v(0,0,-1),t=c.truck
 // A continuous wrap-around tail lamp. Its outer flank follows the
 // shoulder crease on the rear quarter, including the return flange.
 const elbow=t?.825:.728
 const project=(u,f,d=0)=>{
  const a=sat(u/elbow), k=(1-(1-a)**1.54)
  const round=.032*(smooth(.161,0,f)+smooth(.838,1,f))
  const x=mix((t?.784:.437)+round,1,k)
  const h=mix(t?.336:.663+.025*(1-a)+.041*smooth(elbow,1,u),
              t?.938:.846+.108*a-.023*smooth(elbow,1,u),f)
  const len=t?.071:.095+.127*f
  const z=c.R+len*sat((u-elbow)/(1-elbow))*(1-round*4)
  const q=u<elbow?c.end(-1,s*x,h):c.side(s,z,h)
  const turn=smooth(elbow-.226,elbow,u)
  q.x+=d*s*turn
  q.z-=d*(1-turn)
  return q
 }
 const us=unique(range(18,0,elbow),range(9,elbow,1))
 const vs=unique(range(9),[.038,.96])
 patch(p,M.glossBlack,us,vs,(u,f)=>project(u,f,.009),dir)
 patch(p,ruby,us,vs,(u,f)=>project(mix(.017,.973,u),mix(.039,.968,f),.014),dir)
 for(let y of [.153,.255,.825,.748]){
  const path=us.map(u=>project(mix(.055,.887,u),y,.022))
  cable(p,M.brake,path,.0062,5)
 }
 patch(p,M.bright,range(13,.058,.396),range(3,.388,.612),(u,f)=>project(u,f,.021),dir)
 for(let j=0;j<9;j++){
  const u=.086+.035*j
  bar(p,M.aluminum,project(u,.392,.022),project(u,.607,.022),.0022,4)
 }
 patch(p,M.orange,range(5,.457,.662),range(3,.401,.569),(u,f)=>project(u,f,.022),dir)
 if(!t){
  cable(p,M.redLens,range(10,.671,.857).map(x=>c.end(-1,x*s,.247,.012)),.017,6)
  cable(p,M.brake,range(10,.677,.847).map(x=>c.end(-1,x*s,.248,.023)),.006,5)
 }
}
function tail(p,c){
 const t=c.truck
 const depth=v(0,0,-1)
 const at=(x,h,d)=>c.end(-1,x,h,d)
 // Lower diffuser and hatchback shut lines.
 patch(p,t?M.aluminum:M.blackTrim,range(32,-.955,.955),range(7,.021,t?.224:.186),(x,h)=>at(x,h,.009),depth)
 if(!t){
  panel(p,M.glossBlack,[[-.268,.523],[.268,.523],[.303,.824],[-.303,.824]],at,depth,.009)
  box(p,M.black,0,.214,-c.len*.5+.115,1.304,.111,.19,.052)
  for(let s of [-1,1]){
   const x=s*.536
   disc(p,M.darkChrome,x,.18,-c.len*.5+.093,.049,.244,'z',22)
   disc(p,M.aluminum,x,.18,-c.len*.5-.018,.051,.024,'z',22)
   disc(p,M.dark,x,.18,-c.len*.5-.031,.043,.002,'z',22)
  }
 }
 const edge=t?.742:.685, base=t?.281:.503
 for(let s of [-1,1]){
  rearCorners(p,c,s)
  if(!t){
   const door=range(10).map(f=>c.deck(s*mix(edge,.973,f),f,.003))
   cable(p,M.black,door,.0038)
   for(let x of [.316,.856]){
    const q=at(x*s,.364,.005)
    disc(p,M.black,q.x,q.y,q.z,.012,.005,'z',12)
    disc(p,c.paint,q.x,q.y,q.z-.004,.009,.005,'z',12)
   }
  }
  cable(p,M.black,range(12,base,1).map(h=>at(edge*s,h,.003)),.0046)
  cable(p,M.black,range(12,0,edge).map(x=>at(x*s,base,.004)),.0046)
 }
 const q=at(0,.864,.01)
 box(p,t?M.seal:M.darkChrome,q.x,q.y,q.z,t?.282:.206,t?.069:.024,.026,.012)
 license(p,c,-1,t?.108:.677)
}
export function lamps(parent,c){
 const p=group(parent,'Lighting and trim')
 grille(p,c,true);grille(p,c,false)
 for(let s of [-1,1])frontCorner(p,c,s)
 tail(p,c)
}

export function platePaint(number){
 return canvasMap(384,192,(ctx,w,h)=>{
  ctx.fillStyle='#f3f4e3';ctx.fillRect(0,0,w,h)
  ctx.strokeStyle='#2c4869';ctx.lineWidth=4;ctx.strokeRect(7,7,w-14,h-14)
  ctx.textAlign='center';ctx.font='italic bold 27px serif';ctx.fillStyle='#d32c24'
  ctx.fillText('Sunshine',w*.5,37)
  ctx.font='bold 94px sans-serif';ctx.fillStyle='#173358';ctx.fillText(number,w*.5,135,w-32)
  ctx.font='bold 16px sans-serif';ctx.fillText('GARDEN COUNTY',w*.5,169)
  ctx.fillStyle='#fccb44';ctx.fillRect(27,21,36,21)
  ctx.fillStyle='#6fad98';ctx.fillRect(w-65,21,36,21)
 },'plate:'+number)
}
