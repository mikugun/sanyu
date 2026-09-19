import {readFile,writeFile} from 'node:fs/promises';
const read=async p=>JSON.parse(await readFile(p,'utf8')),m=await read('public/library/manifest.json'),catalog=await read('public/library/'+m.index);
const entries=catalog.entries.filter(e=>e.kind==='music'&&!e.id.startsWith('netease-'));
const hosts=new Set(['api.audius.co']),rows=[];let cursor=0;
await Promise.all(Array.from({length:3},async()=>{while(cursor<entries.length){const e=entries[cursor++],track=await read('public/library/'+e.url);let url=`https://api.audius.co/v1/tracks/${track.trackId}/stream?app_name=SanyuAndroid`;
 try{for(let i=0;i<6;i++){const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw Error('unsafe');const r=await fetch(url,{headers:{Range:'bytes=0-0'},redirect:'manual',signal:AbortSignal.timeout(8000)});await r.body?.cancel();if([301,302,303,307,308].includes(r.status)){url=new URL(r.headers.get('location'),url).href;continue;}if(![200,206].includes(r.status)||!r.headers.get('content-type')?.startsWith('audio/'))throw Error('not audio');hosts.add(parsed.hostname);rows.push({id:track.id,host:parsed.hostname,ok:true});break;}}
 catch{rows.push({id:track.id,ok:false});}}}));
// Retain previously reviewed source-node hosts for immutable historical editions.
const previous=await read('public/media-policy.json');for(const h of previous.audiusHosts??[])hosts.add(h);
await writeFile('public/media-policy.json',JSON.stringify({audiusHosts:[...hosts].sort()}));await writeFile('artifacts/audius-policy-audit.json',JSON.stringify({createdAt:new Date().toISOString(),rule:'Exact HTTPS hostnames observed from official Audius stream API; no signed URLs retained',rows},null,2));console.log(JSON.stringify({verified:rows.filter(r=>r.ok).length,total:entries.length,hosts:hosts.size}));
