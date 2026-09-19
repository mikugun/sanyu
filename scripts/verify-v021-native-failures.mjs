// Only the task-owned emulator. Never runs against a user's phone.
import {_android as android} from 'playwright/test';import {readFile,writeFile} from 'node:fs/promises';
const d=(await android.devices()).find(d=>d.serial()==='emulator-5556');if(!d)throw Error('Task emulator unavailable');
await d.shell('am start -n cn.sanyu.app.debug/cn.sanyu.app.MainActivity');
const p=await(await d.webView({pkg:'cn.sanyu.app.debug'})).page();
const call=(method,payload={})=>p.evaluate(({method,payload})=>new Promise((resolve,reject)=>{const id='fault-'+Math.random(),old=window.__sanyuNativeResult;window.__sanyuNativeResult=(key,raw)=>{if(key!==id){old?.(key,raw);return;}window.__sanyuNativeResult=old;const r=JSON.parse(raw);r.error?reject(Error('bridge')):resolve(r.data);};window.SanyuAndroid.request(id,method,JSON.stringify(payload));}),{method,payload});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const assert=(v,msg)=>{if(!v)throw Error(msg);};
const until=async(predicate,ms=22000)=>{const start=Date.now();while(Date.now()-start<ms){const s=await call('audioState');if(predicate(s))return s;await sleep(250);}throw Error('State deadline');};
const tracks=JSON.parse(await readFile('content/diagnostic-tracks.json','utf8')),a=tracks[0],b=tracks[1],long=tracks.find(t=>t.trackId==='1486507');
const report={createdAt:new Date().toISOString(),environment:'Task emulator / development network; not mainland acceptance',checks:{},physicalHeadphoneUnplug:'pending phone',physicalWifiMobileSwitch:'pending phone'};
try{
 await call('stop');await sleep(200);await call('play',{track:a});await call('pause');await sleep(1500);let s=await call('audioState');assert(['paused','idle'].includes(s.status),'Late play after pause');report.checks.pauseDuringResolve=true;
 await call('play',{track:a});await call('play',{track:b});s=await until(s=>s.track?.id===b.id&&s.status==='playing'&&s.time>.2);await sleep(800);assert((await call('audioState')).track.id===b.id,'Stale track overwrote new command');report.checks.rapidTrackSwitch=true;
 const before=s.time;await d.shell('input keyevent 3');await sleep(3500);await d.shell('am start -n cn.sanyu.app.debug/cn.sanyu.app.MainActivity');s=await call('audioState');assert(s.time>before+2,'Background stopped');report.checks.backgroundContinues=true;
 await d.shell('cmd media_session dispatch pause');await until(s=>s.status==='paused',4000);report.checks.systemMediaPause=true;
 await call('stop');await sleep(200);await d.shell('svc wifi disable');await d.shell('svc data disable');const failedAt=Date.now();await call('play',{track:a});s=await until(s=>s.status==='error',22000);report.checks.offlineConnectionEndsMs=Date.now()-failedAt;assert(s.track.id===a.id,'Failure replaced song');
 await call('pause');await d.shell('svc wifi enable');await d.shell('svc data enable');await sleep(5000);s=await call('audioState');assert(['paused','error'].includes(s.status),'Network resumed after pause');report.checks.networkDoesNotUndoPause=true;
 await call('play',{track:a});await until(s=>s.status==='playing'&&s.time>.2);report.checks.manualRetry=true;
 await call('stop');await sleep(200);await call('play',{track:long});await until(s=>s.status==='playing'&&s.time>1);
 await d.shell('svc wifi disable');await d.shell('svc data disable');const stalledAt=Date.now();await call('seek',{time:long.duration*.8});s=await until(s=>s.status==='error',38000);report.checks.interruptedSeekEndsMs=Date.now()-stalledAt;const position=s.time;assert(s.track.id===long.id,'Recovery replaced recording');
 await d.shell('svc wifi enable');await d.shell('svc data enable');await sleep(4000);await call('play',{track:long});s=await until(s=>s.status==='playing'&&s.time>=position,22000);assert(Math.abs(s.time-position)<5,'Retry lost position');report.checks.retryRetainsSeconds=position;
 const invalid={...a,provider:'unimplemented'};await call('stop');await sleep(200);await call('play',{track:invalid});await until(s=>s.status==='error',22000);report.checks.unimplementedProviderRejected=true;
 console.log(JSON.stringify(report));
}catch(e){report.failed=e.message;console.log(JSON.stringify(report));process.exitCode=1;}
finally{await d.shell('svc wifi enable');await d.shell('svc data enable');await call('stop').catch(()=>{});await writeFile('artifacts/v021-native-failures.json',JSON.stringify(report,null,2));await d.close();}
