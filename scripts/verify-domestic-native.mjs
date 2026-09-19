// Task-owned emulator only. Its host network is NOT mainland-phone evidence.
import {_android as android} from 'playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
const tracks=JSON.parse(await readFile('content/diagnostic-tracks.json','utf8'));
const device=(await android.devices()).find(d=>d.serial()==='emulator-5556');if(!device)throw Error('Task emulator unavailable');
const page=await(await device.webView({pkg:'cn.sanyu.app.debug'})).page();
const call=(method,payload={})=>page.evaluate(({method,payload})=>new Promise((resolve,reject)=>{const id='probe-'+Math.random(),old=window.__sanyuNativeResult;const timer=setTimeout(()=>reject(Error('bridge timeout')),24000);window.__sanyuNativeResult=(key,raw)=>{if(key!==id){old?.(key,raw);return;}clearTimeout(timer);window.__sanyuNativeResult=old;const r=JSON.parse(raw);r.error?reject(Error('bridge error')):resolve(r.data);};window.SanyuAndroid.request(id,method,JSON.stringify(payload));}),{method,payload});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(id,predicate,budget=22000)=>{const start=Date.now();while(Date.now()-start<budget){const s=await call('audioState');if(s.track?.id===id){if(s.status==='error')throw Error(s.metrics?.errorStage??'media');if(predicate(s))return s;}await sleep(200);}throw Error('timeout');};
const natural=process.argv.includes('--natural');
let selected=natural?[...new Set(tracks.map(t=>t.genre))].map(g=>tracks.filter(t=>t.genre===g).sort((a,b)=>a.duration-b.duration)[0]):tracks;
const report={createdAt:new Date().toISOString(),environment:'Task Android emulator; proxy-capable development computer; NOT mainland acceptance',mode:natural?'natural':'all',rows:[]};
const output='artifacts/domestic-native-'+(natural?'natural':'playback')+'.json';
if(natural&&process.argv.includes('--resume')){const previous=JSON.parse(await readFile(output,'utf8'));report.priorAttempts=[...(previous.priorAttempts??[]),...previous.rows.filter(r=>!r.naturalEnd)];report.rows=previous.rows.filter(r=>r.naturalEnd);report.resumedFrom=previous.resumedFrom??previous.createdAt;selected=selected.filter(t=>!report.rows.some(r=>r.id===t.id));}
try{for(const t of selected){await device.shell('am start -n cn.sanyu.app.debug/cn.sanyu.app.MainActivity');await call('stop');await sleep(200);const row={id:t.id,genre:t.genre,start:false,pause:false,seek:false,resume:false,expectedDuration:t.duration};let stage='start';try{
 const began=Date.now();await call('play',{track:t});const started=await until(t.id,s=>s.status==='playing'&&s.time>.2);row.start=true;row.startupMs=Date.now()-began;row.duration=started.duration;row.resolutionMs=started.metrics?.resolutionMs;
 if(natural){stage='natural';await until(t.id,s=>s.status==='ended',(t.duration+45)*1000);row.elapsedSeconds=(Date.now()-began)/1000;row.naturalEnd=row.elapsedSeconds>=t.duration-3;}
 else{stage='pause';await call('pause');const paused=await until(t.id,s=>s.status==='paused',2000);await sleep(700);const stable=await call('audioState');if(stable.status!=='paused'||Math.abs(stable.time-paused.time)>.3)throw Error('pause');row.pause=true;
 stage='seek';await call('seek',{time:row.duration*.55});await until(t.id,s=>Math.abs(s.time-row.duration*.55)<3,7000);row.seek=true;
 stage='resume';await call('play',{track:t});const resumed=await until(t.id,s=>s.status==='playing'&&s.time>row.duration*.55+.2);row.resume=true;row.bufferedMs=resumed.metrics?.bufferedMs;}
 }catch(e){row.error=e.message;row.stage=stage;}report.rows.push(row);await writeFile(output,JSON.stringify(report,null,2));console.log(JSON.stringify(row));}}
finally{await call('stop').catch(()=>{});await device.close();}
