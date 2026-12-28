// Apply a rigid skinning weight shared by many vertices. The model uses
// nonuniform clothing sections, so interpolate rotations first, not
// positions. Normal vectors follow the same rotation without the offset.
export function spin(q,offset,positions,normals,points,directions,vertices){
  const {x,y,z,w}=q;
  const a=1-2*(y*y+z*z),b=2*(x*y-w*z),c=2*(x*z+w*y);
  const d=2*(x*y+w*z),e=1-2*(x*x+z*z),f=2*(y*z-w*x);
  const g=2*(x*z-w*y),h=2*(y*z+w*x),j=1-2*(x*x+y*y);
  for(let k=0;k<vertices.length;k++){
    const p=vertices[k],X=points[p],Y=points[p+1]+offset,Z=points[p+2];
    const A=directions[p],B=directions[p+1],C=directions[p+2];
    positions[p]=a*X+b*Y+c*Z;
    positions[p+1]=d*X+e*Y+f*Z-offset;
    positions[p+2]=g*X+h*Y+j*Z;
    normals[p]=a*A+b*B+c*C;
    normals[p+1]=d*A+e*B+f*C;
    normals[p+2]=g*A+h*B+j*C;
  }
}

// Area-weighted normals for the small moving lattices. Winding is the
// original mesh winding. No per-vertex vectors are retained between poses.
export function normalsOf(surface){
  const {position,normal}=surface.attributes,points=position.array,directions=normal.array;
  const index=surface.index.array;
  directions.fill(0);
  for(let i=0;i<index.length;i+=3){
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3;
    const x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2];
    const u=points[c]-points[a],v=points[c+1]-points[a+1],w=points[c+2]-points[a+2];
    const l=y*w-z*v,m=z*u-x*w,n=x*v-y*u;
    directions[a]+=l;directions[a+1]+=m;directions[a+2]+=n;
    directions[b]+=l;directions[b+1]+=m;directions[b+2]+=n;
    directions[c]+=l;directions[c+1]+=m;directions[c+2]+=n;
  }
  for(let i=0;i<directions.length;i+=3){
    const x=directions[i],y=directions[i+1],z=directions[i+2];
    const double=x*x+y*y+z*z,inv=double>0?1/Math.sqrt(double):0;
    directions[i]=x*inv;directions[i+1]=y*inv;directions[i+2]=z*inv;
  }
  normal.needsUpdate=true;
}
