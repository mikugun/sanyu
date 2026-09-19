// Read user-exported local reports; never upload them or print their arbitrary fields.
import {readFile,writeFile} from 'node:fs/promises';
const tracks=JSON.parse(await readFile('content/diagnostic-tracks.json','utf8'));
const known=new Map(tracks.map(t=>[t.id,t]));const reports=[];
for(const file of process.argv.slice(2)){
 const text=await readFile(file,'utf8');if(Buffer.byteLength(text)>2*1024*1024)throw Error('Report too large');const r=JSON.parse(text);
 if(r.schema!==1||r.version!=='0.2.1'||r.mainlandDirectDeclared!==true||!['Wi-Fi','移动数据'].includes(r.network)||!Array.isArray(r.rows)||r.rows.length>1000)throw Error('Unrecognized phone report');
 const rows=r.rows.filter(row=>known.has(row.id)).map(row=>({id:row.id,start:row.start===true,pause:row.pause===true,seek:row.seek===true,resume:row.resume===true,failed:!!row.failureStage,duration:Number(row.duration),startupMs:Number(row.startupMs),naturalEnd:row.naturalEnd===true,elapsedSeconds:Number(row.elapsedSeconds)}));
 reports.push({network:r.network,mode:r.mode,rows});
}
const networks=['Wi-Fi','移动数据'].map(network=>{
 const rows=reports.filter(r=>r.network===network&&r.mode!=='natural').flatMap(r=>r.rows),ids=new Set(rows.map(r=>r.id));
 const durations=rows.filter(r=>r.start&&Number.isFinite(r.startupMs)&&r.startupMs>0).map(r=>r.startupMs).sort((a,b)=>a-b);
 const good=r=>r.start&&r.pause&&r.seek&&r.resume&&!r.failed&&Number.isFinite(r.duration)&&Math.abs(r.duration-known.get(r.id).duration)<Math.max(5,known.get(r.id).duration*.03);
 const qualified=tracks.filter(t=>{const attempts=rows.filter(r=>r.id===t.id);return attempts.length>0&&attempts.every(good);}).map(t=>t.id);
 return {network,attempts:rows.length,tested:ids.size,startSuccessRate:rows.length?rows.filter(r=>r.start).length/rows.length:null,p95StartupMs:durations.length?durations[Math.ceil(durations.length*.95)-1]:null,qualifiedIds:qualified};
});
const qualified=tracks.filter(t=>networks.every(n=>n.qualifiedIds.includes(t.id)));
const naturalGenres=new Set(reports.filter(r=>r.mode==='natural').flatMap(r=>r.rows).filter(r=>r.naturalEnd&&!r.failed&&Number.isFinite(r.elapsedSeconds)&&r.elapsedSeconds>=known.get(r.id).duration-3).map(r=>known.get(r.id).genre));
const genres=Object.fromEntries([...new Set(tracks.map(t=>t.genre))].map(g=>[g,qualified.filter(t=>t.genre===g).length]));
const metricsPassed=networks.every(n=>n.startSuccessRate>=.95&&n.p95StartupMs!==null&&n.p95StartupMs<=5000);
const result={createdAt:new Date().toISOString(),evidence:'User-declared mainland direct networks; no location or proxy interception verification',networks,qualifiedTracks:qualified.length,genres,naturalGenres:[...naturalGenres],readyForEditorialReleaseReview:qualified.length>=54&&Object.values(genres).every(n=>n>=3)&&naturalGenres.size===8&&metricsPassed,publicationModified:false};
await writeFile('artifacts/mainland-audio-summary.json',JSON.stringify(result,null,2));console.log(JSON.stringify({reports:reports.length,qualifiedTracks:qualified.length,naturalGenres:naturalGenres.size,readyForEditorialReleaseReview:result.readyForEditorialReleaseReview}));
