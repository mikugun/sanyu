// Fetch only build-time artwork. Audio is never downloaded into the application.
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const manifest=await read('public/library/manifest.json'),catalog=await read('public/library/'+manifest.index);
const published=await Promise.all(catalog.entries.filter(e=>e.kind==='music').map(e=>read('public/library/'+e.url)));
const tracks=[...new Map([...published,...await read('content/diagnostic-tracks.json')].map(t=>[t.id,t])).values()],map={},results=[];
let existing={};try{existing=await read('content/artwork-map.json');}catch{}
await mkdir('public/covers',{recursive:true});await mkdir('artifacts/cover-work',{recursive:true});
let cursor=0;
await Promise.all(Array.from({length:4},async()=>{while(cursor<tracks.length){const t=tracks[cursor++];try{
 if(existing[t.id]){try{await access('public'+existing[t.id]);map[t.id]=existing[t.id];results.push({id:t.id,ok:true});continue;}catch{}}
 const urls=[t.artwork,...(t.artworkMirrors??[]).slice(0,2).map(h=>h+new URL(t.artwork).pathname)];let data;
 for(const url of urls){try{const r=await fetch(url,{signal:AbortSignal.timeout(8000)});if(!r.ok||!r.headers.get('content-type')?.startsWith('image/'))throw Error('image');data=Buffer.from(await r.arrayBuffer());if(data.length>8*1024*1024)throw Error('oversize');break;}catch{}}
 if(!data)throw Error('unavailable');const hash=createHash('sha256').update(data).digest('hex').slice(0,24),input='artifacts/cover-work/'+hash,output='public/covers/'+hash+'.webp';await writeFile(input,data);
 const conversion=spawnSync('python',['-c','from PIL import Image; import sys; im=Image.open(sys.argv[1]); im.thumbnail((256,256)); im.convert("RGB").save(sys.argv[2],"WEBP",quality=75)',input,output]);if(conversion.status!==0)throw Error('conversion');map[t.id]='/covers/'+hash+'.webp';results.push({id:t.id,ok:true});
 }catch{results.push({id:t.id,ok:false});}}}));
await writeFile('content/artwork-map.json',JSON.stringify(map,null,2));
await writeFile('artifacts/local-covers.json',JSON.stringify({createdAt:new Date().toISOString(),results},null,2));console.log(JSON.stringify({local:Object.keys(map).length,total:tracks.length}));
