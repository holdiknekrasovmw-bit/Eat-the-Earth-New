// Four hand-shaped sprigs share one atlas. Each blade has two painted planes
// that catch the sun differently along its fold, with an unbroken central
// stalk so sprigs stay rooted in the branch volume.
import * as T from 'three/webgpu';
import { tex, rng, readPixels } from './lib.js';
// Each vertex is copied immediately into a PlantBuffer. Reuse the
// working vectors for the tens of thousands of sprigs on the street.
const end=new T.Vector3(),rootN=new T.Vector3(),tipN=new T.Vector3();
const point=new T.Vector3(),edgeN=new T.Vector3(),paint=new T.Color();

let leafMaterial;
export function leafy(){
  if(leafMaterial)return leafMaterial;
  const atlas=tex(768,768,(g,w,h)=>{
    const r=rng(713);
    function leaf(x,y,angle,len,width,power,shape){
      g.save();g.translate(x,y);g.rotate(angle);g.scale(width,len);
      const bent=(r()-.5)*.17;
      const edge=shape===0 ? [[0,0],[.29,-.09],[.48,-.32],[.45,-.59],[.29,-.78],[0,-1]]
        :shape===1 ? [[0,0],[.33,-.12],[.48,-.37],[.37,-.66],[.26,-.73],[0,-1]]
        :[[0,0],[.36,-.09],[.49,-.33],[.43,-.64],[.23,-.78],[0,-1]];
      for(let side of [-1,1]){
        const shade=power*(side===1 ? 1 : .89);
        const ink=g.createLinearGradient(0,0,0,-1);
        const stop=v=>'rgb('+Math.round(v*shade*.96)+','+Math.round(v*shade)+','+Math.round(v*shade*.94)+')';
        ink.addColorStop(0,stop(186));
        ink.addColorStop(.5,stop(245));
        ink.addColorStop(1,stop(278));
        g.beginPath();g.moveTo(0,0);
        for(let j=1;j<edge.length;j++){
          const [a,b]=edge[j], [c,d]=edge[Math.min(j+1,edge.length-1)];
          g.quadraticCurveTo(side*a+b*b*bent,b,side*(a+c)*.5+(b*b+d*d)*.5*bent,(b+d)*.5);
        }
        g.lineTo(-side*.019,-.47);g.closePath();
        g.fillStyle=ink;g.fill();
      }
      g.restore();
    }
    for(let tile=0;tile<4;tile++){
      g.save();g.translate((tile%2)*w*.5,(tile>>1)*h*.5);g.scale(w*.5,h*.5);
      g.beginPath();g.rect(.015,.015,.97,.97);g.clip();
      const shift=(r()-.5)*.12;
      g.beginPath();g.moveTo(.5,.983);g.lineTo(.5+shift,.196);
      g.strokeStyle='#d9cead';g.lineWidth=.014;g.stroke();
      const pairs=tile===3 ? 6 : 4;
      const list=[];
      for(let i=0;i<pairs;i++)for(let side of [-1,1]){
        const t=(i+r()*.5)/pairs;
        const x=.5+shift*t, y=.86-.51*t;
        const angle=side*(1.29-.65*t+r()*.22);
        const len=(.199+.064*r())*(1-.13*t);
        const d=.196-.070*t;
        const tx=x+Math.sin(angle)*d,ty=y-Math.cos(angle)*d;
        g.beginPath();g.moveTo(x,y);g.lineTo(tx,ty);g.lineWidth=.013;
        g.strokeStyle='#c3c588';g.stroke();
        list.push([tx,ty,angle-side*.18,len,len*(.66+.13*r()),.91+.11*r(),tile]);
        list.push([(x+tx)*.5,(y+ty)*.5,angle-side*.66,len*.96,len*.69,.88+.08*r(),tile]);
        if(i%2===0)list.push([x,y,angle+side*.26,len,len*.64,1,tile]);
      }
      list.push([.5+shift,.319,.11*r()-.05,.264,.184,1.03,tile]);
      for(const args of list)leaf(...args);
      g.restore();
    }
  },false,readPixels);
  atlas.anisotropy=4;
  // spray() writes both triangle windings, including for distant quads.
  // Draw each physical face only once in the shadow map as in the color pass.
  leafMaterial=new T.MeshLambertMaterial({name:'Folded leaves',map:atlas,vertexColors:true,
    alphaTest:.37,emissive:0x112319,shadowSide:T.FrontSide});
  return leafMaterial;
}

export function spray(batch,origin,axis,across,len,normal,color,tile,far=false){
  const x0=(tile%2)*.5+.005,y0=.505-(tile>>1)*.5;
  const i=batch.length;
  end.copy(origin).addScaledVector(axis,len);
  rootN.copy(normal).addScaledVector(axis,-.24).normalize();
  tipN.copy(normal).addScaledVector(axis,.31).normalize();
  function edge(p,n,t,k,side){
    point.copy(p).addScaledVector(across,side*len*.55);
    edgeN.copy(n).addScaledVector(across,side*.25).normalize();
    batch.vertex(point,edgeN,paint.copy(color).multiplyScalar(k),x0+(side+1)*.245,y0+t*.49);
  }
  edge(origin,rootN,0,.73,-1);edge(origin,rootN,0,.8,1);
  edge(end,tipN,1,1.22,1);edge(end,tipN,1,1.17,-1);
  if(far)batch.quad(i,i+1,i+2,i+3,true);
  else{
    point.copy(origin).lerp(end,.48).addScaledVector(normal,len*.107);
    batch.vertex(point,normal,color,x0+.245,y0+.245);
    for(let j=0;j<4;j++)batch.tri(i+j,i+(j+1)%4,i+4,true);
  }
}
