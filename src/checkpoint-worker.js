import {checkpoint} from './prop-checkpoint.js';
import {restoreCheckpoint,finishReplayWrites} from './replay-cache.js';

// No GPU resources or replies containing geometry. One idle job at a time.
self.onmessage=async({data})=>{
  try{
    await restoreCheckpoint(data,checkpoint);
    await finishReplayWrites();
    self.postMessage(true);
  }catch{self.postMessage(false)}
};
