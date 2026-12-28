// Both sockets are in the same parent space. Anchor at the nape, behind
// the moving mandible. The narrower throat stays in the collar when the
// head turns or the shoulders fall away. No per-frame mesh rebuild.
import {V,shape} from './figure-mesh.js';
import {fade} from './lib.js';

export function neck(head,color,radius,base,nape,torso){
  const skin=shape(head.parent,color,[
    [0,1.34,1.13],[.09,1.21,1.06],[.2,1.08,.99],[.33,.97,.92],
    [.46,.92,.88],[.58,.93,.86],[.71,.98,.9],[.86,1.08,.96],[1,1.19,1.03]
  ],32,(p,c,x,z)=>{
    const tendon=Math.exp(-(((Math.abs(x)-.44-.35*p.y)/.21)**2))*Math.max(0,z);
    p.z+=.067*tendon-.1*Math.sin(Math.PI*p.y);
    c.multiplyScalar((.72+.14*z+.09*tendon)*(.84+.16*fade(0,.32,p.y))*(1-.48*fade(.34,.85,p.y)));
  });
  skin.name='Neck';
  skin.matrixAutoUpdate=false;
  const from=V(),to=V();
  return ()=>{
    from.copy(base);
    if(torso){torso.updateMatrix();from.applyMatrix4(torso.matrix)}
    head.updateMatrix();
    to.copy(nape).applyMatrix4(head.matrix);
    // Shear the horizontal sections along the two sockets. Unlike a
    // rotated cylinder, both ends retain their full width when leaning.
    skin.matrix.set(radius,to.x-from.x,0,from.x,
                    0,to.y-from.y,0,from.y,
                    0,to.z-from.z,radius,from.z,
                    0,0,0,1);
    skin.matrixWorldNeedsUpdate=true;
  };
}
