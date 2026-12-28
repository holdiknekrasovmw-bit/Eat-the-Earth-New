// Three keeps a render object per mesh and pass, even after the geometry's
// buffers are gone. Retire both when a cut leaves play. CPU data survives
// for undo. Cloned draws and reused paint keep the original GPU buffers.
export function releaseCut(mesh,shared=false){
  if(!shared)mesh.geometry.dispose();
  mesh.dispose();
}
