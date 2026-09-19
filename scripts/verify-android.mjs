// Runs against the task-owned emulator and debug variant; never a user's phone.
import {_android as android,expect} from 'playwright/test';
import {writeFile,mkdir} from 'node:fs/promises';
const device=(await android.devices()).find(d=>d.serial()==='emulator-5556');if(!device)throw new Error('Task emulator is not running');
const page=await (await device.webView({pkg:'cn.sanyu.app.debug'})).page(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const shell=s=>device.shell(s).then(b=>b.toString());
const native=method=>page.evaluate(method=>new Promise((resolve,reject)=>{const id='qa-'+Math.random(),old=window.__sanyuNativeResult;window.__sanyuNativeResult=(key,raw)=>{if(key!==id){old?.(key,raw);return;}window.__sanyuNativeResult=old;const result=JSON.parse(raw);result.error?reject(new Error(result.error)):resolve(result.data);};window.SanyuAndroid.request(id,method,'{}');}),method);
const menu=async name=>{await page.getByRole('button',{name:'打开菜单'}).click();await page.getByRole('button',{name,exact:true}).click();};
try{
 await page.reload();await native('stop');await page.getByRole('button',{name:'打开菜单'}).waitFor();
 await menu('关于三余');await expect(page.getByRole('dialog')).not.toContainText('预览版');await expect(page.getByRole('dialog')).not.toContainText('精选库');await expect(page.getByRole('button',{name:'内容更新',exact:true})).toBeVisible();
 await page.screenshot({path:'artifacts/screenshots/android-about.png'});
 await shell('input keyevent 4');await expect(page.getByRole('dialog',{name:'三余',exact:true})).toBeVisible();await shell('input keyevent 4');await expect(page.getByRole('dialog')).toHaveCount(0);
 // Use the same verified, 116-second track for a reproducible normal-speed run.
 await page.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('sanyu-library',1);r.onsuccess=()=>resolve(r.result);});const s=await new Promise(resolve=>{const r=db.transaction('state').objectStore('state').get('current');r.onsuccess=()=>resolve(r.result);});const entry=s.catalog.entries.find(e=>e.id==='audius-jZXZa');const music=await(await fetch('/library/'+entry.url)).json();const date=Object.keys(s.snapshots).sort().at(-1);s.snapshots[date].music=music;await new Promise(resolve=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').put(s,'current');tx.oncomplete=resolve;});db.close();});
 await page.reload();await page.getByRole('button',{name:'一曲',exact:true}).click();await page.getByRole('button',{name:'播放音乐',exact:true}).click();
 await expect.poll(async()=>(await native('audioState')).time,{timeout:45000}).toBeGreaterThan(1);
 const started=await native('audioState');console.log('Native audio started:',started.duration);
 await page.getByRole('button',{name:'暂停音乐',exact:true}).click();await expect.poll(async()=>(await native('audioState')).status).toBe('paused');
 const range=page.getByRole('slider',{name:'播放进度'}),box=await range.boundingBox();await page.mouse.click(box.x+box.width*.55,box.y+box.height/2);await expect.poll(async()=>(await native('audioState')).time).toBeGreaterThan(50);
 await page.getByRole('button',{name:'播放音乐',exact:true}).click();await expect.poll(async()=>(await native('audioState')).status).toBe('playing');
 await page.getByRole('button',{name:'一文',exact:true}).click();await page.getByRole('button',{name:'展开阅读'}).click();const before=(await native('audioState')).time;
 await shell('input keyevent 3');await new Promise(r=>setTimeout(r,3500));const media=await shell('dumpsys media_session');if(!media.includes('cn.sanyu.app.debug'))throw new Error('Missing native media session');
 await shell('am start -n cn.sanyu.app.debug/cn.sanyu.app.MainActivity');await expect.poll(async()=>(await native('audioState')).time).toBeGreaterThan(before+2);
 await page.locator('.reader-audio').getByRole('button',{name:'暂停正在播放的音乐'}).click();await shell('input keyevent 4');await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:'一曲',exact:true}).click();const freshRange=await page.getByRole('slider',{name:'播放进度'}).boundingBox();await page.mouse.click(freshRange.x,freshRange.y+freshRange.height/2);await expect.poll(async()=>(await native('audioState')).time).toBeLessThan(1);
 await page.getByRole('button',{name:'播放音乐',exact:true}).click();const began=Date.now();
 console.log('Playing complete native track from zero...');
 await expect.poll(async()=>(await native('audioState')).status,{timeout:160000,intervals:[1000]}).toBe('ended');
 const ended=await native('audioState');await expect(page.locator('.play-hint')).toContainText('这一曲，听完了');if(Date.now()-began<110000)throw new Error('Natural completion was too fast');
 const report={verifiedAt:new Date().toISOString(),device:'Android 14 AOSP emulator / WebView 113',variant:'debug; same source as signed release',aboutSimplified:true,hardwareBack:true,nativeStart:true,nativePause:true,nativeSeek:true,backgroundContinues:true,mediaSession:true,naturalEnd:true,elapsedSeconds:(Date.now()-began)/1000,duration:ended.duration,errors};
 await writeFile('artifacts/android-runtime-verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(errors.length)throw new Error('WebView errors');
}finally{await device.close();}
