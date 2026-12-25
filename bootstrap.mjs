import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const archive=path.join(root,'Twiggy-Genie.zip');
const buildRoot=path.join(root,'.twiggy-runtime');
const app=path.join(buildRoot,'twiggy-genie');
const lock=path.join(buildRoot,'.archive-sha');
const goal=process.argv[2]||'start';
const run=(command,args,cwd=root)=>{
 const r=spawnSync(command,args,{cwd,stdio:'inherit',shell:process.platform==='win32'&&command==='npm',env:process.env});
 if(r.error)throw r.error;
 if(r.status!==0)process.exit(r.status??1);
};
if(!fs.existsSync(archive))throw new Error('Twiggy-Genie.zip is missing. Clone the complete repository.');
const buffer=fs.readFileSync(archive);
const sha=crypto.createHash('sha256').update(buffer).digest('hex');
function extract(){
 // Read the central directory of the trusted project ZIP (stored/deflated entries).
 let end=-1;for(let i=buffer.length-22;i>=Math.max(0,buffer.length-65557);i--){
  if(buffer.readUInt32LE(i)===0x06054b50){end=i;break}
 }
 if(end<0)throw new Error('Invalid ZIP archive');
 let off=buffer.readUInt32LE(end+16),entries=buffer.readUInt16LE(end+10);
 for(let i=0;i<entries;i++){
  if(buffer.readUInt32LE(off)!==0x02014b50)throw new Error('Invalid ZIP directory');
  const method=buffer.readUInt16LE(off+10),size=buffer.readUInt32LE(off+20),plain=buffer.readUInt32LE(off+24),nl=buffer.readUInt16LE(off+28),xl=buffer.readUInt16LE(off+30),cl=buffer.readUInt16LE(off+32),local=buffer.readUInt32LE(off+42);
  const name=buffer.toString('utf8',off+46,off+46+nl);
  if(!name.startsWith('twiggy-genie/')||name.includes('\\')||name.split('/').includes('..'))throw new Error('Unsafe archive entry');
  const dest=path.resolve(buildRoot,name);
  if(!dest.startsWith(app+path.sep)&&dest!==app)throw new Error('Unsafe archive path');
  if(name.endsWith('/'))fs.mkdirSync(dest,{recursive:true});
  else {
   const start=local+30+buffer.readUInt16LE(local+26)+buffer.readUInt16LE(local+28);
   const data=buffer.subarray(start,start+size),contents=method===0?data:method===8?inflateRawSync(data):null;
   if(!contents||contents.length!==plain)throw new Error('Invalid ZIP entry '+name);
   fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,contents);
  }
  off+=46+nl+xl+cl;
 }
}
if(!fs.existsSync(lock)||fs.readFileSync(lock,'utf8')!==sha){
 fs.mkdirSync(buildRoot,{recursive:true});
 extract();
 fs.writeFileSync(lock,sha);
}
if(!fs.existsSync(path.join(app,'node_modules','@modelcontextprotocol','sdk'))){
 run('npm',['ci','--no-audit','--no-fund'],app);
}
if(goal!=='build'&&!fs.existsSync(path.join(app,'dist','server','index.js')))run('npm',['run','build'],app);
run('npm',['run',goal,...(process.argv.length>3?['--',...process.argv.slice(3)]:[])],app);
