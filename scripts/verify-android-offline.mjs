// Destructive setup applies ONLY to the task-owned emulator's debug application.
import {_android as android,expect} from 'playwright/test';
import {writeFile} from 'node:fs/promises';
const device=(await android.devices()).find(d=>d.serial()==='emulator-5556');
if(!device)throw new Error('Task emulator required');
const shell=s=>device.shell(s).then(b=>b.toString());
const state=page=>page.evaluate(()=>new Promise(resolve=>{const r=indexedDB.open('sanyu-library',1);r.onsuccess=()=>{const db=r.result,q=db.transaction('state').objectStore('state').get('current');q.onsuccess=()=>{db.close();resolve(q.result);};};}));
try{
 await shell('am force-stop cn.sanyu.app.debug');await shell('pm clear cn.sanyu.app.debug');
 await shell('svc wifi disable');await shell('svc data disable');
 await shell('am start -n cn.sanyu.app.debug/cn.sanyu.app.MainActivity');
 let page=await(await device.webView({pkg:'cn.sanyu.app.debug'})).page();
 await expect.poll(async()=>(await state(page))?.queue.length,{timeout:20000}).toBe(6);
 const first=await state(page);await page.getByRole('button',{name:'收藏',exact:true}).click();
 await page.getByRole('button',{name:'一文',exact:true}).click();await page.getByRole('button',{name:'展开阅读'}).click();
 await expect(page.locator('.reading-body')).toBeVisible();await page.screenshot({path:'artifacts/screenshots/android-offline-reader.png'});
 await shell('am force-stop cn.sanyu.app.debug');await shell('am start -n cn.sanyu.app.debug/cn.sanyu.app.MainActivity');
 page=await(await device.webView({pkg:'cn.sanyu.app.debug'})).page();await page.getByRole('button',{name:'打开菜单'}).waitFor();
 const reopened=await state(page);if(reopened.saved.favorites.length!==1)throw new Error('Offline favorite lost');
 if(JSON.stringify(Object.keys(first.snapshots))!==JSON.stringify(Object.keys(reopened.snapshots)))throw new Error('Offline snapshot changed');
 await writeFile('artifacts/android-offline-verification.json',JSON.stringify({verifiedAt:new Date().toISOString(),firstLaunchWithoutNetwork:true,todayPlusSixCached:true,articleReadable:true,offlineRestart:true,favoriteRetained:true,dateSnapshotRetained:true},null,2));
 console.log('Android first launch and restart offline passed.');
}finally{await shell('svc wifi enable');await shell('svc data enable');await device.close();}
