// A spoke or brace can span many cells without covering any cell centres.
// Trace its actual mesh edges once, when preparing the first bite. The
// normal support solver can then sever these links just like solid ones.
export function traceEdges(geometry,flags,nearest,nx,ny){
  const pos=geometry.attributes.position.array,ix=geometry.index.array;
  const cells=new Uint32Array(pos.length/3);
  for(let j=0;j<pos.length;j+=3){
    const id=nearest(pos[j],pos[j+1],pos[j+2]);
    cells[j/3]=id;
    flags[id]=1;
  }
  const stride=nx*ny;
  function span(i,k){
    if(i===k)return;
    const dx=k%nx-i%nx;
    const dy=Math.floor(k/nx)%ny-Math.floor(i/nx)%ny;
    const dz=Math.floor(k/stride)-Math.floor(i/stride);
    const count=Math.abs(dx)+Math.abs(dy)+Math.abs(dz);
    // March between the two cell centres, stepping one axis at a time.
    // An axis with no travel gets Infinity and never wins a step.
    const sx=1/Math.abs(dx),sy=1/Math.abs(dy),sz=1/Math.abs(dz);
    let x=sx*.5,y=sy*.5,z=sz*.5;
    for(let j=0;j<count;j++){
      if(x<=y&&x<=z){i+=Math.sign(dx);x+=sx}
      else if(y<=z){i+=Math.sign(dy)*nx;y+=sy}
      else{i+=Math.sign(dz)*stride;z+=sz}
      flags[i]=1;
    }
  }
  for(let j=0;j<ix.length;j+=3){
    const a=cells[ix[j]],b=cells[ix[j+1]],c=cells[ix[j+2]];
    span(a,b);span(b,c);span(c,a);
  }
}
