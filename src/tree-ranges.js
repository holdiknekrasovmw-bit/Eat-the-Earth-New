import {BufferAttribute} from 'three/webgpu';

// Triples of first index, exclusive end and tree id. Zero means unrelated
// scenery, e.g. the crops between orchard rows.
export function treeAt(ranges,i){
  let a=0,b=ranges.length/3;
  while(a<b){
    const j=(a+b)>>>1;
    if(ranges[j*3+1]<=i)a=j+1;
    else b=j;
  }
  return ranges[a*3]<=i?ranges[a*3+2]:0;
}

// Cavity vertices use the same projection as their original cake. Assign
// only raised filling to the tree. The ground stays behind when it falls.
export function markTreeLining(g,profile,tool,geo,surface){
  const p=g.attributes.position.array;
  let labels;
  for(let q=profile;q;q=q.ground){
    if(!q.owners)continue;
    const {x:X,y:Y,z:Z,n,scale,owners,low,data}=q;
    const pad=1.6/scale;
    for(let k=0,j=0;k<p.length;k+=3,j++){
      if(labels?.[j])continue;
      const a=p[k]-tool.o.x,b=p[k+1]-tool.o.y,c=p[k+2]-tool.o.z;
      const u=Math.round((a*X[0]+b*X[1]+c*X[2])*scale+n/2);
      const v=Math.round((a*Z[0]+b*Z[1]+c*Z[2])*scale+n/2);
      if(u<0||u>n||v<0||v>n)continue;
      const i=u+v*(n+1),id=owners[i];
      if(!id)continue;
      const at=a*Y[0]+b*Y[1]+c*Y[2];
      if(at>data[i]+pad||low&&at<low[i]-pad)continue;
      const x=p[k],y=p[k+1],z=p[k+2];
      if(Math.abs(x)<=60&&Math.abs(z)<=90?y<=surface(x,z)+.04:geo.depth(x,y,z)>=-.04)continue;
      (labels??=new Float32Array(p.length/3))[j]=-id;
    }
  }
  if(labels)g.setAttribute('twig',new BufferAttribute(labels,1));
}
