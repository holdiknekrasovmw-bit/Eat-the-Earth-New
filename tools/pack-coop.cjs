// node tools/pack-coop.cjs <destination>
// Package the exact play build. Keep local saves, art and QA files out,
// and preserve the Finder launcher's execute bit when unzipped on Mac.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

if(process.argv.length!==3||!process.argv[2].trim()){
  console.error('Run node tools/pack-coop.cjs <destination>');
  process.exit(1);
}
const base=path.resolve(__dirname,'..');
const destination=path.resolve(process.argv[2]);
const name='Eat the Earth - Play Together';
const archive=name+'.zip';
const entries=['HOW TO PLAY TOGETHER.md','Start Co-op.command','Start Co-op.cmd',
  'server.cjs','The Earth Is Cake - True Scale.html'];
for(const entry of entries){
  const source=fs.statSync(path.join(base,entry),{throwIfNoEntry:false});
  if(!source?.isFile()||!source.size)throw Error('Missing or empty file '+entry);
}

fs.mkdirSync(destination,{recursive:true});
const folder=path.join(destination,name);
const current=fs.lstatSync(folder,{throwIfNoEntry:false});
if(current&&!current.isDirectory())throw Error('Expected a folder at '+folder);
const stage=fs.mkdtempSync(path.join(destination,'.play-together-'));
try{
  const staging=path.join(stage,name);
  fs.mkdirSync(staging);
  for(const file of entries){
    const source=path.join(base,file),copy=path.join(staging,file);
    fs.copyFileSync(source,copy);
    fs.chmodSync(copy,file.endsWith('.command')?0o755:0o644);
    const {mtime}=fs.statSync(source);
    fs.utimesSync(copy,mtime,mtime);
  }
  // Always create a new archive. Updating a previous zip can retain
  // abandoned entries even with an explicit input list.
  const run=(tool,args)=>execFileSync(tool,args,{cwd:stage,stdio:'pipe'});
  run('zip',['-q','-X',archive,...entries.map(file=>name+'/'+file)]);
  run('unzip',['-tq',archive]);
  if(!current)fs.renameSync(staging,folder);
  else for(const file of entries)fs.renameSync(path.join(staging,file),path.join(folder,file));
  fs.renameSync(path.join(stage,archive),path.join(destination,archive));
  console.log(folder);
  console.log(path.join(destination,archive));
}finally{
  fs.rmSync(stage,{recursive:true,force:true});
}
