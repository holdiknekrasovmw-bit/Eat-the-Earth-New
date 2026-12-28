// A forkful carries five landscape maps in addition to the six shadow
// samplers. The sponge, filtered sponge and pore normals can all share
// one 3D texture. Each slab has a copy of the opposite face in its two
// guard slices, so trilinear filtering across a repeat never reads an
// adjacent slab. Smaller layers tile in X and Y at their native pitch.
export function packGrain(n,sources){
  let depth=0;
  const layers=sources.map(({size})=>{
    if(!(size>0)||n%size)throw Error('Incompatible grain tile');
    const start=depth+1;depth+=size+2;
    return {size,start,scale:size/n};
  });
  const bytes=new Uint8Array(4*n*n*depth);
  for(let k=0;k<sources.length;k++){
    const {size,start}=layers[k],data=sources[k].data;
    if(data.length!==4*size**3)throw Error('Invalid grain tile');
    for(let z=-1;z<=size;z++)for(let y=0;y<n;y++){
      const from=4*(((z+size)%size)*size+y%size)*size;
      const row=data.subarray(from,from+4*size);
      const target=4*((z+start)*n+y)*n;
      for(let x=0;x<n;x+=size)bytes.set(row,target+4*x);
    }
  }
  return {bytes,depth,layers};
}
