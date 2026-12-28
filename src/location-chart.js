// A small orthographic locator uses the real coastlines. It is only
// drawn when the world sheet is opened, never in the gameplay loop.
import coasts from './coasts.json';
const {sin,cos,asin,atan2,sqrt,PI}=Math,rad=PI/180;
let land;
function continents(){
  if(land)return land;
  const sheet=document.createElement('canvas');sheet.width=1440;sheet.height=720;
  const ctx=sheet.getContext('2d');
  for(const ring of coasts){
    ctx.beginPath();
    for(let i=0;i<ring.length;i+=2)ctx.lineTo(720+ring[i]*.04,360-ring[i+1]*.04);
    ctx.closePath();ctx.fill();
  }
  land=ctx.getImageData(0,0,1440,720).data;
  return land;
}
export function label([lon,lat]){
  const coord=(n,pos,neg)=>Math.abs(n).toFixed(2)+'° '+(n<0?neg:pos);
  return coord(lat,'N','S')+'  ·  '+coord(lon,'E','W');
}
export function chart(canvas,[lon,lat],done=false){
  const ctx=canvas.getContext('2d'),N=canvas.width,C=N/2,R=Math.round(C*.87);
  canvas.classList.toggle('cleanPlate',done);
  ctx.clearRect(0,0,N,N);
  if(done)return placeSetting(ctx,C);
  const mask=continents();
  // Offset the orientation slightly so a coastal player sees inland too.
  const mid=lon+22,phi=lat*.67*rad,sp=sin(phi),cp=cos(phi);
  function project(lambda,beta){
    const l=(lambda-mid)*rad,t=beta*rad,c=cos(t);
    return [C+R*c*sin(l),C-R*(cp*sin(t)-sp*c*cos(l)),sp*sin(t)+cp*c*cos(l)];
  }
  const disk=(x,y,r,fill,stroke,w=1)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,2*PI);
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke()}
  };
  // Project the coastline mask onto the globe. Use one alpha mask for
  // land and its lower rim so even small islands follow the same curve.
  const relief=document.createElement('canvas');relief.width=relief.height=N;
  const paint=relief.getContext('2d'),shape=paint.createImageData(N,N);
  for(let j=-R;j<=R;j++){
    const y=j/R;
    for(let i=-R;i<=R;i++){
      const x=i/R,r=x*x+y*y;
      if(r>=1)continue;
      const z=sqrt(1-r);
      const a=mid+atan2(x,cp*z-sp*y)/rad,b=asin(sp*z+cp*y)/rad;
      const u=Math.floor(((a+540)%360)*4),v=Math.min(719,Math.floor((90-b)*4));
      shape.data[((C-j)*N+C+i)*4+3]=mask[(1440*v+u)*4+3];
    }
  }
  paint.putImageData(shape,0,0);
  paint.globalCompositeOperation='source-in';
  const coast=(fill,x,y)=>{
    paint.fillStyle=fill;paint.fillRect(0,0,N,N);
    ctx.drawImage(relief,x,y);
  };
  const ocean=ctx.createRadialGradient(.64*C,.53*C,0,C,C,R);
  ocean.addColorStop(0,'#7ae6e2');ocean.addColorStop(.6,'#38b7cc');ocean.addColorStop(1,'#237da7');
  ctx.save();ctx.translate(C,C+R);ctx.scale(1,.1);
  const shadow=ctx.createRadialGradient(0,0,0,0,0,R*.84);
  shadow.addColorStop(0,'#28544544');shadow.addColorStop(1,'#30544500');
  disk(0,0,R*.84,shadow);ctx.restore();
  disk(C,C,R+9,'#cef1ed','#aad7d1',2);
  disk(C,C,R,ocean);
  ctx.save();ctx.clip();
  coast('#187f8f',2,8);coast('#ffe29b',0,4);
  const hills=paint.createRadialGradient(.72*C,.6*C,20,C,C,R);
  hills.addColorStop(0,'#dcdf83');hills.addColorStop(.38,'#a9d577');hills.addColorStop(.9,'#58ac77');hills.addColorStop(1,'#88bf7d');
  coast(hills,0,0);
  const line=(fn,n=360)=>{
    let pen=false;ctx.beginPath();
    for(let i=0;i<=n;i++){
      const [x,y,h]=fn(i/n);
      if(h>=0){if(pen)ctx.lineTo(x,y);else ctx.moveTo(x,y)}
      pen=h>=0;
    }
    ctx.stroke();
  };
  ctx.lineWidth=1.6;ctx.strokeStyle='#fffde736';
  for(let i=-180;i<180;i+=30)line(t=>project(i,180*t-90),180);
  for(let i=-60;i<=60;i+=30)line(t=>project(360*t-180,i));
  const shade=ctx.createLinearGradient(.32*C,.32*C,1.63*C,1.62*C);
  shade.addColorStop(0,'#ffffed50');shade.addColorStop(.48,'#ffffff00');shade.addColorStop(1,'#002e5378');
  ctx.fillStyle=shade;ctx.fillRect(0,0,N,N);
  const glow=ctx.createRadialGradient(C,C,R*.88,C,C,R);
  glow.addColorStop(0,'#d8ffff00');glow.addColorStop(1,'#c5fafa60');
  disk(C,C,R,glow,'#f8ffff7a',8);
  ctx.restore();

  // Short wind streaks float above the oceans. Keep the pin clear.
  const [x,y]=project(lon,lat);
  function cloud(left,top,length,angle,mirrored=false){
    if(Math.hypot(x-left,y-30-top)<length*.61+60)return;
    ctx.save();ctx.translate(left,top);ctx.rotate(angle);
    ctx.scale((mirrored?-1:1)*length/140,length/140);
    const mist=ctx.createLinearGradient(0,-28,0,14);
    mist.addColorStop(0,'#fffef7');mist.addColorStop(.58,'#fffefa');mist.addColorStop(1,'#d9f2f1');
    ctx.fillStyle=mist;ctx.shadowColor='#1d709066';ctx.shadowOffsetY=8;ctx.shadowBlur=5;
    ctx.beginPath();ctx.moveTo(-69,8);
    ctx.bezierCurveTo(-64,-2,-52,-4,-41,-3);
    ctx.bezierCurveTo(-38,-17,-24,-21,-16,-18);
    ctx.bezierCurveTo(-3,-42,35,-34,35,-9);
    ctx.bezierCurveTo(45,-11,53,-4,55,2);
    ctx.quadraticCurveTo(65,2,69,8);ctx.quadraticCurveTo(11,16,-69,8);ctx.fill();
    ctx.shadowColor='transparent';ctx.beginPath();ctx.moveTo(-15,19);
    ctx.quadraticCurveTo(12,12,54,18);ctx.quadraticCurveTo(25,24,-15,19);ctx.fill();
    ctx.restore();
  }
  cloud(112,218,135,-.28);cloud(570,282,87,.16,true);
  cloud(214,468,129,.12,true);cloud(628,508,105,-.2);
  // Point exactly at the saved latitude and longitude.
  disk(x,y,18,'#fff7da85','#fffdee',2);
  ctx.save();ctx.translate(x,y);
  ctx.beginPath();ctx.moveTo(0,0);
  ctx.bezierCurveTo(-9,-13,-29,-29,-29,-46);ctx.arc(0,-46,29,PI,2*PI);
  ctx.bezierCurveTo(29,-29,9,-13,0,0);ctx.closePath();
  ctx.fillStyle='#e32249';ctx.strokeStyle='#fff9e7';ctx.lineJoin='round';ctx.lineWidth=5;
  ctx.shadowColor='#16393f58';ctx.shadowBlur=8;ctx.shadowOffsetY=4;
  ctx.fill();ctx.stroke();ctx.shadowColor='transparent';
  disk(0,-46,11,'#fffbed');
  ctx.restore();
}

// One small payoff for finishing. The globe turns into the empty plate
// from the tool drawer, with just a few crumbs and marks from the fork.
function placeSetting(ctx,C){
  ctx.save();ctx.translate(C,C);ctx.rotate(-.37);
  ctx.strokeStyle='#d97b5d61';ctx.lineWidth=54;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-118,53);ctx.bezierCurveTo(-11,93,130,21,147,-21);ctx.stroke();
  ctx.strokeStyle='#fffff9bd';ctx.lineWidth=5;
  for(let j=0;j<4;j++){
    ctx.beginPath();ctx.moveTo(-117,28+13*j);ctx.quadraticCurveTo(19,90+11*j,144,-46+14*j);ctx.stroke();
  }
  ctx.shadowColor='#713a2333';ctx.shadowBlur=3;ctx.shadowOffsetY=4;
  const crumbs=[[-117,27,11],[-99,16,6],[-122,81,4],[-133,15,3],[142,7,9],
    [133,19,4],[158,26,6],[-135,-48,6],[107,-42,7],[72,-121,4],[-69,7,4],[-84,-83,12],
    [-72,-95,4],[-48,79,6],[-11,101,4],[29,129,10],[12,134,4],[108,42,5],[58,-137,7]];
  for(const [x,y,r] of crumbs){
    ctx.save();ctx.translate(x,y);ctx.rotate(x*.21);ctx.scale(r,r);
    ctx.fillStyle=r%2?'#893829':'#b24d36';
    ctx.beginPath();ctx.moveTo(-1,.3);ctx.lineTo(-.6,-.84);ctx.lineTo(.3,-1);
    ctx.lineTo(1,-.2);ctx.lineTo(.62,.93);ctx.lineTo(-.53,.71);ctx.fill();
    ctx.fillStyle='#f29b6680';ctx.fillRect(-.6,-.6,.85,.46);ctx.restore();
  }
  ctx.restore();
}
