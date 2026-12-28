// A row of the valley crosses a whole camera view. Keep nearby faces
// together in the fixed-size bounds shared by drawing, cutting and picking.
// Interleave tile coordinates so consecutive tiles stay close at all scales.
function spread(x){
  x=(x|x<<4)&0x0f0f;
  x=(x|x<<2)&0x3333;
  return (x|x<<1)&0x5555;
}
export function terrainOrder(){
  const starts=[],tiles=[];
  function mark(column,row,start){
    if(column%16)return;
    const key=spread(column>>4)|(spread(row>>4)<<1);
    (tiles[key]??=[]).push(starts.length);
    starts.push(start);
  }

  // Only rearrange complete spans of indices. The original vertex order,
  // normals and winding stay intact. Keep any trailing riverbed as authored.
  function arrange(index,end=index.length,moved){
    if(!starts.length||!end)return index;
    starts.push(end);
    const sorted=new index.constructor(index.length);
    let offset=0;
    for(const tile of tiles)if(tile)for(const i of tile){
      const first=starts[i],last=starts[i+1];
      if(first===last)continue;
      moved?.(first,last,offset);
      sorted.set(index.subarray(first,last),offset);
      offset+=last-first;
    }
    sorted.set(index.subarray(end),end);
    return sorted;
  }
  return {mark,arrange};
}
