// Accessibility-driven test of the actual signed builds on the task emulator.
import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {writeFile} from 'node:fs/promises';
const run=promisify(execFile),adb=process.env.LOCALAPPDATA+'/Android/Sdk/platform-tools/adb.exe';
const command=async(...args)=>(await run(adb,['-s','emulator-5556',...args],{encoding:'utf8'})).stdout;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function nodes(){await command('shell','uiautomator','dump','/sdcard/sanyu-upgrade.xml');const xml=await command('shell','cat','/sdcard/sanyu-upgrade.xml');return [...xml.matchAll(/<node\b[^>]*>/g)].map(m=>Object.fromEntries([...m[0].matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]])));}
const label=n=>n.text||n['content-desc'];
async function tap(text){const all=await nodes(),n=all.find(n=>label(n)===text);if(!n)throw Error('Missing control: '+text);const [x,y,r,b]=n.bounds.match(/\d+/g).map(Number);await command('shell','input','tap',String(Math.round((x+r)/2)),String(Math.round((y+b)/2)));await sleep(350);}
const back=async()=>{await command('shell','input','keyevent','4');await sleep(300);};
const assert=(v,msg)=>{if(!v)throw Error(msg);};
const report={createdAt:new Date().toISOString(),device:'task-owned emulator',originalPackage:'cn.sanyu.app',clearedData:false};
try{
 const version=await command('shell','dumpsys','package','cn.sanyu.app');assert(version.includes('versionCode=2'),'Expected original v020; no downgrade or data reset attempted');
 await command('shell','am','start','-n','cn.sanyu.app/cn.sanyu.app.MainActivity');await sleep(1800);let all=await nodes();const quote=all.map(label).find(t=>t?.length>18&&!t.includes('http'));assert(quote,'Missing original quote');
 if(all.some(n=>label(n)==='收藏'))await tap('收藏');
 await tap('打开菜单');await tap('我的收藏');all=await nodes();assert(all.some(n=>label(n)?.includes(quote.slice(0,12))),'Original favorite missing');await back();await back();
 await command('install','-r','artifacts/android/sanyu-v0.2.1-diagnostic.apk');report.overwriteInstall=true;
 await command('shell','am','start','-n','cn.sanyu.app/cn.sanyu.app.MainActivity');await sleep(2000);all=await nodes();assert(all.some(n=>label(n)===quote),'Today changed on upgrade');assert(all.some(n=>label(n)==='取消收藏'),'Favorite lost on upgrade');report.todayAndFavoriteRetained=true;
 await tap('打开菜单');await tap('关于三余');all=await nodes();assert(all.some(n=>label(n)==='音源检测'),'Diagnostic entry missing');report.diagnosticEntry=true;
 const screenshot=await run(adb,['-s','emulator-5556','exec-out','screencap','-p'],{encoding:'buffer',maxBuffer:8*1024*1024});await writeFile('artifacts/screenshots/v021-signed-about.png',screenshot.stdout);
 await command('install','-r','artifacts/android/sanyu-v0.2.1.apk');await command('shell','am','start','-n','cn.sanyu.app/cn.sanyu.app.MainActivity');await sleep(1600);await tap('打开菜单');await tap('关于三余');all=await nodes();assert(!all.some(n=>label(n)==='音源检测'),'Normal build leaked diagnostic menu');assert(all.some(n=>label(n)==='v0.2.1'),'Wrong version');report.normalMenuClean=true;report.versionCode3=(await command('shell','dumpsys','package','cn.sanyu.app')).includes('versionCode=3');
 console.log(JSON.stringify(report));
}catch(e){report.failed=e.message;console.log(JSON.stringify(report));process.exitCode=1;}
finally{await writeFile('artifacts/v021-signed-upgrade.json',JSON.stringify(report,null,2));await command('shell','am','start','-n','cn.sanyu.app.debug/cn.sanyu.app.MainActivity');}
