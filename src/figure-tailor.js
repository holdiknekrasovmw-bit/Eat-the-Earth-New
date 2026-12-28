import {CatmullRomCurve3} from 'three/webgpu';
import {Surface,mat,V,mix,fade,clamp} from './lib.js';
import {color,dark,lit,seam,shape,oval,group} from './figure-mesh.js';

// Read the front of a tailored loft in the bind pose. Use the generated
// vertices, including ridges and the curved waistline, for all trim.
export function seamGuide(obj,n){
  const points=obj.geometry.attributes.position;
  const rows=points.count/n;
  function slice(x,r){
    let index=r*n;
    const sign=x<0?-1:1;
    const stop=Math.floor(n/4);
    x=Math.abs(x);
    let a=0,b=stop;
    const slot=k=>index+(sign>0?k:(n-k)%n);
    while(b-a>1){
      const k=(a+b)>>1;
      if(sign*points.getX(slot(k))<x)a=k;else b=k;
    }
    const i=slot(a),j=slot(b);
    const t=clamp((x-sign*points.getX(i))/((points.getX(j)-points.getX(i))*sign||1),0,1);
    return [mix(points.getY(i),points.getY(j),t),mix(points.getZ(i),points.getZ(j),t)];
  }
  return (x,y)=>{
    let a=0,b=rows-1;
    while(b-a>1){
      const k=(a+b)>>1;
      if(slice(x,k)[0]<y)a=k;else b=k;
    }
    const [y0,z0]=slice(x,a),[y1,z1]=slice(x,b);
    return mix(z0,z1,clamp((y-y0)/(y1-y0||1),0,1));
  };
}

const painted=mat(0xffffff,.82,0,{vertexColors:true});
// A curved panel with separately shaded edges and rolled corners.
// The surface sampler is shared by the fabric and its line of stitching.
export function panel(g,dye,sample,{nu=16,nv=14,depth=5,turn=false,bevel=1.39}={}){
  const s=new Surface(),base=color(dye),paint=base.clone();
  const count=(nu+1)*(nv+1);
  const quad=(a,b,c,d)=>turn?s.quad(a,d,c,b):s.quad(a,b,c,d);
  for(let back=0;back<2;back++){
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      const u=i/nu,v=j/nv;
      paint.copy(base);
      let [x,y,z]=sample(u,v,paint);
      const edge=1-fade(0,1.47,Math.min(i,j,nu-i,nv-j));
      const light=back?.494:1-edge*.125;
      const k=s.vert(x,y,z-(back?depth:bevel*edge),u,v,paint.multiplyScalar(light));
      if(i&&j){
        if(back)quad(k-nu-2,k-1,k,k-nu-1);else quad(k-nu-2,k-nu-1,k,k-1);
      }
    }
  }
  const edge=(a,b)=>quad(a,a+count,b+count,b);
  for(let j=0;j<nv;j++){
    const start=j*(nu+1);
    edge(start+nu,start+2*nu+1);
    edge(start+nu+1,start);
  }
  for(let i=0;i<nu;i++){
    edge(i,i+1);
    edge(count-1-i,count-2-i);
  }
  return s.finish(g,painted);
}

export function lay(g,c,guide,coords,w=1.7,dz=2,n=26){
  const path=new CatmullRomCurve3(coords.map(([x,y,h=0])=>V(x,y,h)));
  const points=path.getPoints(n).map(p=>[p.x,p.y,guide(p.x,p.y)+p.z+dz]);
  return seam(g,c,points,w,n+3);
}
export function fasten(g,dye,x,y,z,r=10,thread=true){
  const b=group(g,x,y,z);
  oval(b,dark(dye,.41),0,-1.12,-.7,r*1.073,r*1.073,4);
  oval(b,dye,0,0,2.39,r,r,5,0,0,0,24);
  if(thread){
    oval(b,dark(dye,.892),0,0,5,r*.721,r*.721,2.71,0,0,0,20);
    for(const s of [-1,1])oval(b,0x865641,s*r*.272,0,7.49,r*.113,r*.136,.74);
    seam(b,0xba7850,[[-r*.253,0,7.91],[0,r*.033,8.36],[r*.253,0,7.86]],.85,6);
  }else{
    oval(b,lit(dye,.19),-r*.218,r*.239,6.89,r*.213,r*.141,1.53,0,0,.46,12);
  }
  return b;
}
export function buttonAt(g,c,guide,x,y,r=10,dz=2,thread=true){
  const b=fasten(g,c,x,y,guide(x,y)+dz,r,thread);
  b.rotation.y=-Math.atan((guide(x+7,y)-guide(x-7,y))/14);
  b.rotation.x=Math.atan((guide(x,y+7)-guide(x,y-7))/14);
  return b;
}

const styles={
  hal: {bottom:411,top:484,width:79,point:126,offset:41,end:203,facing:38},
  nia: {bottom:255,top:333,width:47,point:109,offset:-34,end:107,facing:12},
  mack:{bottom:391,top:498,width:58,point:116,offset:-1,end:117,facing:16},
  dot: {bottom:323,top:391,width:67,point:102,offset:-33,end:101,facing:21}
};
export function collar(g,c,zAt){
  const {id}=c;
  const polo=id==='hal',tennis=id==='nia',knit=id==='dot',bib=id==='mack';
  const {bottom,top,width,point,offset,end,facing}=styles[id];
  const folds=polo?0x206968:bib?0xc5422d:c.trim;
  const trim=tennis?0xf3dcb6:knit?0xe3cea9:dark(folds,.83);
  const height=top-bottom;
  // A shaped insert, tapering into an actual V. Its top turns into
  // the base of the neck. No floating triangle across the clavicle.
  panel(g,bib?c.trim:c.skin,(u,v,t)=>{
    const y=bottom+v*(height+1),x=(2*u-1)*(width*.963*v+.22);
    t.multiplyScalar(.921+.079*Math.sin(u*Math.PI)-.153*fade(.63,1,v));
    const shoulder=fade(.917,1,v);
    return [x,y+shoulder*(bib?0:12),zAt(x,y)+2.05-(bib?0:12)*shoulder];
  },{depth:4,bevel:.16,nu:26,nv:18});
  // A band around the rear of the neck with a cloth roll at both ends.
  const radius=polo?170:knit?96:bib?71:66;
  const depth=polo?146:knit?88:bib?71:62;
  shape(g,folds,[[top-26,radius+20,depth+17,7],[top-12,radius+19,depth+16,7],
    [top+12,radius+7,depth+6,7],[top+16,radius+1,depth+1,7],[top+11,radius-6,depth-6,7]],52,
    (p,t,x,z)=>{
      p.y-=(polo?51:28)*fade(-.35,.94,z);
      if(z>0)p.z-=z*z*depth*.471;
      t.multiplyScalar(.848-.13*z);
    });
  for(const side of [-1,1]){
    // Two nested folded leaves, higher at the rear and turned down
    // onto the chest. Fit the points to the curved front surface.
    const lapel=(u,v,t)=>{
      const skew=polo?(side<0?2:-4):side*1.9;
      const inner=width*v+.71;
      const outer=mix(point,end,v)+Math.sin(v*Math.PI)*(bib?6:tennis?8:13);
      const x=mix(inner,outer,u);
      const lower=mix(bottom,bottom-offset+skew,u)+Math.sin(Math.PI*u)*(polo?17:tennis?10:knit?4:14);
      const upper=top+(polo?18:knit?17:21)-u*u*(polo?63:bib?59:tennis?48:36);
      const y=mix(lower,upper,v);
      let z=zAt(side*x,y)+facing*.462+6.75*v+4.5*Math.sin(Math.PI*u);
      // The crease meets the front seam below, while the free corner
      // stays clear of the shirt even when the shoulder rotates.
      z+=Math.sin(Math.PI*v)*(polo?14:7)-7.98*u*v+u*u*(1-v)*6;
      if(t)t.multiplyScalar(1-.223*v**4+.081*Math.sin(u*Math.PI)-.136*(1-u)**4);
      return [side*x,y,z];
    };
    panel(g,folds,lapel,{depth:10,bevel:1.1,turn:side<0,nu:21,nv:17});
    const line=(u,v)=>{const a=lapel(u,v);a[2]+=1.18;return a};
    seam(g,trim,Array.from({length:18},(_,i)=>line(.03+.927*i/17,.072)),polo?1.63:1.124,23);
    const path=Array.from({length:16},(_,i)=>line(.018,i/15));
    seam(g,folds,path,tennis?3.09:knit?4.5:polo?6.25:4.09,18);
  }
  if(polo||bib){
    const dy=polo?119:189,w=polo?18:13,base=bottom-dy;
    panel(g,folds,(u,v,t)=>{
      const x=(u*2-1)*w+(polo?5:1),y=base+v*(dy+4);
      t.multiplyScalar(.944+.056*v);
      return [x,y,zAt(x,y)+4];
    },{depth:6,nu:6,nv:21});
    lay(g,dark(folds,.74),zAt,[[-w+3,base+1],[-w+3,bottom-2]],1.48,5,25);
    const buttons=polo?[381,335]:[362,302,242];
    for(const y of buttons)buttonAt(g,polo?c.trim:0xe67c3c,zAt,polo?4:1,y,polo?11.2:7.1,7,polo);
  }
}
