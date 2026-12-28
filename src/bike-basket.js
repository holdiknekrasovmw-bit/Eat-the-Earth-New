import * as T from 'three/webgpu'
import {PI,TAU,v,Y,Z,group,M,standard,disc,cable,bar,ellipsoid,patch,range} from './cars-form.js'

const cane=[0xd59a51,0xc5823d,0xe9b469,0xf4c681].map(color=>standard(color,.79,.01,{side:T.DoubleSide}))
const rawhide=standard(0x93522e,.69,.05)
const branch=standard(0x517327,.79,.02)
const greens=[0x608c2e,0x387038,0x84a936].map(color=>standard(color,.72,0,{side:T.DoubleSide}))
const head=standard(0x542009,.92,.005)
const pollen=standard(0x92511f,.88,.01)
const petals=[0xfcad09,0xffcf13,0xffde12,0xe6740c,0xffefc3].map(color=>standard(color,.72,.015,{side:T.DoubleSide}))

function basket(p){
 const at=(t,h,d=0)=>{
  let x=Math.cos(t),z=Math.sin(t)
  const shape=a=>Math.sign(a)*Math.pow(Math.abs(a),.721)
  return v(shape(x)*(.154+.057*h+d),h*.222,shape(z)*(.117+.046*h+d))
 }
 const ribs=28,rows=21
 const rim=range(ribs*3,0,TAU)
 // Woven split willow. Adjacent courses pass alternately inside and
 // outside each upright. The rounded lip is bound with three strands.
 for(let i=0;i<rows;i++){
  const offset=t=>(i%2?1:-1)*.0048*Math.cos(ribs*t*.5)
  patch(p,cane[i===16||i===18?3:i%3],rim,[0,.231,.831,1],(a,f,j,k)=>at(a,(i+.045+.956*f)/rows,offset(a)+[0,.0012,.0012,0][k]),false)
 }
 for(let i=0;i<ribs;i++){
  const a=i*TAU/ribs
  let pts=range(7).map(h=>at(a,h))
  cable(p,cane[(i%2)+1],pts,.0054,5)
 }
 for(let i of [-1,0,1]){
  cable(p,cane[i+1],rim.map(a=>at(a,.992+.021*i,i===0?.0025:0)),.0054,6)
 }
 for(let h of [.015,.107,.708]){
  cable(p,cane[h===.708?3:1],rim.map(a=>at(a,h,.003)),.0043,5)
 }
 patch(p,rawhide,rim,[0,1],(a,h)=>at(a,0).multiplyScalar(h),Y)
 for(let i of [-1,1]){
  let u=-PI*.5+i*.511
  const top=at(u,.913)
  const end=v(.052*i,.214,-.244)
  const path=[at(u,.517,.004),top,at(u,1.065,.016),end,v(.03*i,.155,-.185),at(u,.573,-.01)]
  cable(p,rawhide,path,.011,7)
  bar(p,rawhide,end,v(.014*i,.213,-.264),.008,6)
  const tab=at(u,.678,.011)
  disc(p,M.bright,tab.x,tab.y,tab.z,.006,.014,'z',8)
 }
}
function leaf(p,origin,tip,w,i){
 const perpendicular=v(tip.z-origin.z,0,origin.x-tip.x).normalize()
 const at=(u,t)=>{
  const q=origin.clone().lerp(tip,u)
  const a=Math.sin(u*PI)
  const k=1+.039*Math.sin(20*PI*u)
  q.y+=a*(.037+.014*Math.sin(i*2.32)-.019*Math.abs(t))
  return q.addScaledVector(perpendicular,t*w*a*k)
 }
 patch(p,greens[i%3],10,[-1,0,1],at,Y)
 if(i%3!==1)cable(p,greens[(i+1)%3],range(7).map(u=>at(u,0)),.001,3)
}
function bloom(p,origin,direction,scale,hue=0,daisy=false){
 const o=group(p,daisy?'Daisy':'Sunflower',origin.x,origin.y,origin.z)
 o.quaternion.setFromUnitVectors(Z,direction.normalize())
 o.scale.setScalar(scale)
 const counts=daisy?[9]:[15,13]
 for(let l=0;l<counts.length;l++){
  let n=counts[l]
  for(let i=0;i<n;i++){
   const a=(i+.413*l)*TAU/n,turn=Math.sin(i*7.165+a)*.077
   const len=(l===0?.071:.059)+.005*Math.sin(i*2.266+l)
   const color=daisy?petals[4]:petals[l===1&&(i+hue)%4===2?3:((i*11+hue+l)%3)]
   // Petals curl towards the light. Their ridge catches a thin highlight.
   const petal=(u,t)=>{
    const w=(daisy?.015:.0126)*Math.sin(.117+u*2.98)**.76
    const d=.015+(len-.015)*u
    const angle=a+turn*u
    let z=.013*(l+u*u)+.0067*Math.sin(i*2.37)*u-.006*Math.sin(u*PI)+w*Math.abs(t)*.5
    return v(Math.cos(angle)*d-Math.sin(angle)*w*t,Math.sin(angle)*d+Math.cos(angle)*w*t,z)
   }
   patch(o,color,[0,.345,.64,.903,1],[-1,0,1],petal,Z)
  }
 }
 ellipsoid(o,daisy?petals[1]:head,0,0,.008,.031,.031,.014,daisy?8:14)
 if(daisy)return
 ellipsoid(o,pollen,0,0,.019,.016,.016,.007,10)
 for(let i=0;i<13;i++){
  let a=i*TAU/13
  ellipsoid(o,pollen,.023*Math.cos(a),.023*Math.sin(a),.017,.002,.0025,.0036,5)
 }
}
export function wovenBasket(parent){
 const p=group(parent,'Market basket',0,.774,.607)
 basket(p)
 // Stem coordinates are relative to the bottom of the basket.
 const stems=[
  [-.161,.294,.044,-.91,.515,.45,1.09],
  [-.108,.394,-.038,-.91,.678,-.33,1.119],
  [-.023,.342,.118,-.26,.61,1,1.13],
  [.104,.413,.035,.349,.627,.863,1.09],
  [-.013,.445,.016,-.703,.886,.712,.956],
  [.156,.292,.067,.873,.551,.398,.97],
  [.085,.354,-.085,.526,.771,-.773,.943],
  [-.104,.309,-.098,-.119,.464,-1,.946]
 ]
 for(let i=0;i<stems.length;i++){
  const [x,y,z,nx,ny,nz,w]=stems[i]
  const point=v(x,y,z),start=v(x*.18,.038,z*.11)
  bar(p,branch,start,point,.0048,6,.0037)
  bloom(p,point,v(nx,ny,nz),w,i)
 }
 for(let j=0;j<8;j++){
  const a=j*TAU/8+.14
  const point=v(.189*Math.cos(a),.298+.039*Math.sin(3.76*j),.133*Math.sin(a))
  bar(p,branch,v(0,.069,0),point,.0022,4)
  bloom(p,point,v(Math.cos(a),.84,Math.sin(a)),.391+.051*Math.sin(a*3),0,true)
 }
 for(let i=0;i<32;i++){
  const a=i*2.399
  const upper=i%3
  const u=upper?.241:.176
  const h=upper?.239+.026*Math.sin(i*8.377):.368
  const start=v(.051*Math.cos(a),.189,.043*Math.sin(a))
  const tip=v(u*Math.cos(a),h,.741*u*Math.sin(a))
  leaf(p,start,tip,.033+.009*Math.cos(i*2.23),i)
 }
}
