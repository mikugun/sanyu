import {_android as android,expect} from 'playwright/test';
import {writeFile} from 'node:fs/promises';
const device=(await android.devices()).find(d=>d.serial()==='emulator-5556');if(!device)throw new Error('Task emulator required');
const shell=s=>device.shell(s).then(b=>b.toString());
const page=await(await device.webView({pkg:'cn.sanyu.app.debug'})).page();
const ui=async()=>{await shell('uiautomator dump /sdcard/sanyu-ui.xml');return shell('cat /sdcard/sanyu-ui.xml');};
async function tapNative(pattern){
 for(let attempt=0;attempt<8;attempt++){
  const xml=await ui(),node=(xml.match(/<node\b[^>]*>/g)??[]).find(n=>pattern.test(n));
  const match=node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);if(match){await shell(`input tap ${Math.round((+match[1]+ +match[3])/2)} ${Math.round((+match[2]+ +match[4])/2)}`);return;}
  await new Promise(r=>setTimeout(r,350));
 }throw new Error('Native control not found: '+pattern);
}
try{
 await page.reload();await page.getByRole('button',{name:'打开菜单'}).click();await page.getByRole('button',{name:'阅读与提醒',exact:true}).click();
 const reminder=page.getByRole('switch',{name:'每日提醒'});if(await reminder.getAttribute('aria-checked')==='true')await reminder.click();
 await shell('pm revoke cn.sanyu.app.debug android.permission.POST_NOTIFICATIONS');
 await reminder.click();await tapNative(/resource-id="[^\"]*permission_deny_button"/);await expect(reminder).toHaveAttribute('aria-checked','false');
 await reminder.click();await tapNative(/resource-id="[^\"]*permission_allow_button"/);await expect(reminder).toHaveAttribute('aria-checked','true');
 await page.getByRole('textbox',{name:'提醒时间'}).fill('21:30');
 const alarm=await shell('dumpsys alarm');if(!alarm.includes('cn.sanyu.app.debug'))throw new Error('Native reminder not scheduled');
 await page.screenshot({path:'artifacts/screenshots/android-settings.png'});
 await reminder.click();
 await page.getByRole('button',{name:'导出备份',exact:true}).click();await tapNative(/text="SAVE"|text="Save"|text="保存"/);
 await expect(page.getByRole('dialog',{name:'阅读与提醒',exact:true})).toBeVisible();
 const files=await shell('ls /sdcard/Download');if(!files.includes('.json'))throw new Error('Backup file was not saved');
 await page.getByRole('button',{name:'恢复备份',exact:true}).click();await tapNative(/text="三余备份[^\"]*\.json"/);await page.getByRole('button',{name:'确认恢复',exact:true}).click();await expect(page.locator('.toast')).toContainText('已恢复');
 await shell('input keyevent 4');await shell('input keyevent 4');await page.getByRole('button',{name:'一句',exact:true}).click();await page.getByRole('button',{name:'分享',exact:true}).click();
 const sharing=await ui();if(!/android.intent|Chooser|Copy|Nearby|Bluetooth|分享|复制/.test(sharing))throw new Error('Share chooser did not open');await shell('input keyevent 4');
 await writeFile('artifacts/android-system-verification.json',JSON.stringify({verifiedAt:new Date().toISOString(),notificationDeniedKeepsOff:true,notificationPermissionAccepted:true,reminderAlarmRegistered:true,reminderDeliveryTiming:'Not measured; Android inexact alarm',nativeBackupExport:true,nativeBackupRestore:true,shareChooserOpened:true,noMessageSent:true},null,2));console.log('Android system interactions passed.');
}finally{await device.close();}
