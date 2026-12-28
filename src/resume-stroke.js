// A pinhead-sized crater doesn't need the 15,680 triangles that it
// needed when the player was tiny. Only change the interior tessellation.
// The saved radius, overlap links, contact surface, rewards and collision
// tests keep using the original analytical tool, even on a second reload.
export function resumeStroke({stroke,vol},size,compact=false){
  const result={...stroke,unit:stroke.body||1,restoring:vol};
  if(!size||!stroke.body||!stroke.links||size<4)return result;
  const ratio=size/Math.max(stroke.biteScale||1,stroke.body);
  // A long mobile save can contain millions of interior vertices.
  // Use a smaller sphere only for the exposed filling of restored cuts.
  // The surface masks and every new scoop retain the original resolution.
  const detail=compact?(ratio>=3?6:9):
    ratio>=16?6:ratio>=6?9:ratio>=3?12:ratio>=1.8?16:27;
  if(detail<(stroke.detail??27))result.detail=detail;
  return result;
}
