import {search,resolve} from './domestic-sources.mjs';
import {writeFile} from 'node:fs/promises';
const queries=[['Classical','Bach Cello Suite Yo-Yo Ma'],['Rock','Beyond 海阔天空'],['Jazz','Take Five Dave Brubeck'],['Folk','陈鸿宇 理想三旬'],['Electronic','Water Dungeon RAC'],['Pop','孙燕姿 遇见'],['Soundtrack','坂本龙一 Merry Christmas Mr Lawrence'],['World','阿里郎 民歌']];
const rows=[];
for(const provider of ['netease','tencent','kuwo']){
 for(const [genre,query] of queries){const t=Date.now(),row={provider,genre,query};try{const found=await search(provider,query);row.matches=found;for(const track of found.slice(0,3)){try{const audio=await resolve(provider,track.id);const r=await fetch(audio.url,{headers:{Range:'bytes=0-65535'},signal:AbortSignal.timeout(12000)});row.probe={id:track.id,status:r.status,mime:r.headers.get('content-type'),host:new URL(r.url).host,range:r.headers.get('content-range')};await r.body?.cancel();if((r.status===200||r.status===206)&&row.probe.mime?.startsWith('audio/'))break;}catch(e){row.resolveError=e.message;}}}catch(e){row.error=e.message;}row.elapsedMs=Date.now()-t;rows.push(row);console.log(JSON.stringify({...row,matches:row.matches?.length}));await writeFile('artifacts/domestic-source-probes.json',JSON.stringify({checkedAt:new Date().toISOString(),environment:'Developer computer with proxy; NOT mainland acceptance',rows},null,2));}
}
