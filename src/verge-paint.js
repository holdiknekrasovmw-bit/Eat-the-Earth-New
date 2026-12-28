import {rng,TAU,tex} from './lib.js';

// One opaque atlas for the entire verge, including the apiary fence.
// Only the paint is shared. The gaps between petals and leaves are real.
export function vergePaint(){
  if(typeof document==='undefined'&&typeof OffscreenCanvas==='undefined')return null;
  return tex(512,512,g=>{
    const r=rng(60942);
    g.fillStyle='#fffdf4';g.fillRect(0,0,512,512);
    function stroke(x,y,u,v,width,paint){
      g.beginPath();g.moveTo(x,y);g.lineTo(u,v);
      g.strokeStyle=paint;g.lineWidth=width;g.stroke();
    }
    function panel(x,y,w,h,paint){
      g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
      g.translate(x+w/2,y+h/2);g.fillStyle=paint;g.fillRect(-w/2,-h/2,w,h);
    }
    // Small overlapping leaves inside the plant, beneath its larger shoots.
    panel(0,0,256,256,'#859865');
    for(let i=0;i<690;i++){
      const x=r.range(-133,133),y=r.range(-133,133),a=r()*TAU;
      const w=r.range(5,19),u=Math.cos(a)*w,v=Math.sin(a)*w;
      g.fillStyle=r.pick(['#fcffdd','#aabd99','#cddda9','#98b182','#e5f6ca','#799e74']);
      g.beginPath();g.ellipse(x,y,w,w*.413,a,0,TAU);g.fill();
      stroke(x-u,y-v,x+u*.7,y+v*.7,1.5,'#38553e58');
    }
    g.restore();
    // One folding leaf, broad at the base with branching lateral veins.
    panel(0,256,256,256,'#f2f8d9');
    g.fillStyle='#c5d9b6';g.fillRect(-128,-128,128,256);
    for(const side of [-1,1]){
      for(let j=0;j<13;j++){
        const y=122-j*18;
        stroke(0,y,side*133,y-84,10,'#426c4213');
        stroke(0,y,side*133,y-84,2,'#fffffdb8');
        for(let i=0;i<4;i++){
          const x=i*29+16;
          stroke(side*x,y-x*.62,side*(x+22),y-x*.62-27,1.3,'#5878444b');
        }
      }
    }
    stroke(0,128,0,-128,8,'#59863849');
    stroke(1,128,1,-128,3,'#ffffe9');
    g.restore();
    // Rays run continuously out from the pollen, so the same paint fits
    // a five-petalled wildflower and a much larger sunflower.
    panel(256,0,256,256,'#fff7e9');
    for(let i=0;i<406;i++){
      const a=TAU*r(),u=Math.cos(a),v=Math.sin(a),k=r.range(56,138);
      stroke(u*24,v*24,u*k,v*k,r.range(.64,4.2),i%3?'#bc55271c':'#fffffff3');
    }
    function pollen(n,radius,base,light,shadow){
      g.fillStyle=base;g.beginPath();g.arc(0,0,radius,0,TAU);g.fill();
      const w=radius/Math.sqrt(n);
      for(let j=0;j<n;j++){
        const d=w*Math.sqrt(j),a=j*2.399963;
        const x=Math.cos(a)*d,y=Math.sin(a)*d;
        g.fillStyle=shadow;g.beginPath();g.arc(x,y,w*.92,0,TAU);g.fill();
        g.fillStyle=r.pick(light);g.beginPath();g.ellipse(x,y-w*.23,w*.83,w*.59,a,0,TAU);g.fill();
      }
    }
    pollen(88,31,'#ffc039',['#ffe984','#ffd34c','#fff18b','#ffb12b'],'#da6c0e');
    g.restore();
    panel(256,256,256,128,'#f9f1e3');
    for(let j=0;j<460;j++){
      const x=r.range(-215,118),y=r.range(-63,63);
      stroke(x,y,x+r.range(4,124),y+r.range(-3,3),r.range(.5,2.8),j%3?'#9e745622':'#ffffffcb');
    }
    for(let i=0;i<6;i++){
      const x=r.range(-108,108),y=r.range(-58,58);
      for(let j=1;j<=4;j++){
        g.beginPath();g.ellipse(x,y,j*5,j*1.61,.025,0,TAU);
        g.strokeStyle='#a2724a50';g.stroke();
      }
    }
    g.restore();
    panel(384,384,128,128,'#d38119');
    pollen(491,56,'#7c3f16',['#532615','#603114','#84451d','#985928','#b57525'],'#401d13');
    g.restore();
  },true);
}
