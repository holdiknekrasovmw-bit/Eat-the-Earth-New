// One small mipmapped sheet travels with the entire fleet. The clear
// patch at (.84,.84) leaves the baked enamel and brightwork unchanged.
import {tex,rng,TAU} from './lib.js';

const plates=['SYC 428','MNT 632','BAY 118','ECO 623','LVL 752','MLY 913','JLY 465'];
const origin=i=>[228+i%2*142,231+Math.floor(i/2)*69];
export function registration(i){
  const [x,y]=origin(i);
  return (u,t)=>[x+67+65*u,y+31-29*t];
}

export function trafficPaint(bridge=false){
  return tex(512,512,g=>{
    g.fillStyle='white';g.fillRect(0,0,512,512);
    const r=rng(2273);
    // Broad tonal silhouettes keep the inside of the glass legible
    // through the blue reflection that moves over its actual curvature.
    function pane(y,w,h,front){
      g.save();g.translate(0,y);
      g.beginPath();g.rect(0,0,w,h);g.clip();
      const gradient=g.createLinearGradient(0,0,0,h);
      gradient.addColorStop(0,'#718294');gradient.addColorStop(.17,'#c4dbe9');
      gradient.addColorStop(.58,'#fafcff');gradient.addColorStop(.85,'#c5d6e4');gradient.addColorStop(1,'#8e9eb2');
      g.fillStyle=gradient;g.fillRect(0,0,w,h);
      for(const x of front?[.232,.768]:[.342,.703]){
        const a=x*w;
        g.fillStyle='#1722346b';
        g.beginPath();
        g.moveTo(a-33,h);g.lineTo(a-29,h*.71);
        g.quadraticCurveTo(a-27,h*.61,a-18,h*.61);
        g.lineTo(a+21,h*.61);g.quadraticCurveTo(a+31,h*.62,a+36,h);
        g.fill();
        g.beginPath();g.ellipse(a,h*.551,front?19:12,h*.106,0,0,TAU);g.fill();
      }
      if(front){
        g.fillStyle='#131e338f';g.fillRect(w/2-3,0,6,25);g.fillRect(w/2-22,20,44,10);
        g.strokeStyle='#20324396';g.lineWidth=5;g.beginPath();g.arc(w*.758,h*.976,31,Math.PI,TAU);g.stroke();
      }
      // Diffuse tree line at the foot of the sky and slanting cloud glints.
      g.fillStyle='#132d4c59';g.beginPath();g.moveTo(0,h);
      for(let i=0;i<=w;i+=2)g.lineTo(i,h*(.717+.075*Math.sin(i*.035)+r.range(-.05,.05)));
      g.lineTo(w,h);g.fill();
      for(const [x,d] of [[.23,.067],[.306,.012],[.71,.132],[.856,.023]]){
        g.fillStyle='#ffffff37';g.beginPath();g.moveTo(x*w,0);
        g.lineTo((x+d)*w,0);g.lineTo((x+d)*w-.656*h,h);g.lineTo(x*w-.656*h,h);g.fill();
      }
      g.restore();
    }
    pane(0,328,118,true);
    pane(129,512,88,false);
    // Concentric sidewall ribs and embossed tyre information.
    g.save();g.translate(108,342);
    for(const radius of [72,75,91,96]){
      g.strokeStyle=radius===96?'#525970':'#a5b4c3';g.lineWidth=1.8;
      g.beginPath();g.arc(0,0,radius,0,TAU);g.stroke();
    }
    g.font='bold 10px sans-serif';g.fillStyle='#8091a3';g.textAlign='center';
    for(const label of ['TOURING','225/45 R17']){
      g.save();g.rotate(-label.length*.056);
      for(const letter of label){g.fillText(letter,0,-79);g.rotate(.112)}
      g.restore();g.rotate(Math.PI);
    }
    g.restore();
    // The two cars on the viaduct have plain plates. Reuse their
    // registration area for the masonry in the very same material.
    if(bridge){
      g.save();g.beginPath();g.rect(220,224,292,288);g.clip();
      g.fillStyle='#baac9e';g.fillRect(220,224,292,288);
      for(let j=0;j<18;j++)for(let i=0;i<10;i++){
        const x=220+32*i-16*(j%2),y=224+16*j;
        g.fillStyle=r.pick(['#f2ebdd','#f5ece7','#f2e5dd','#fff8ef','#fffaee']);
        g.fillRect(x+1,y+1,31,15);
        g.fillStyle='#ffffff7a';g.fillRect(x+1,y+1,31,1);
        g.fillStyle='#70513336';g.fillRect(x+1,y+15,31,1);
        for(let k=0;k<11;k++)g.fillRect(x+r.range(2,28),y+r.range(3,14),r.range(.5,2.4),.65);
      }
      g.restore();return;
    }
    for(const [i,number] of plates.entries()){
      const [x,y]=origin(i);
      g.fillStyle='#fff7dd';g.fillRect(x,y,134,62);
      g.fillStyle='#256397';g.fillRect(x,y,134,12);
      g.textAlign='center';g.font='bold 10px sans-serif';
      g.fillStyle='white';g.fillText('SUNSHINE',x+67,y+10);
      g.font='bold 29px sans-serif';g.fillStyle='#193454';g.fillText(number,x+67,y+43,125);
      g.font='bold 10px sans-serif';g.fillStyle='#a33b1f';g.fillText('GARDEN COUNTY',x+67,y+56);
    }
  },true);
}
