import {seedLegacy} from './helpers';
import {test,expect,type Page} from '@playwright/test';
import {contentRepository} from '../lib/sanyu';
import {mkdir,writeFile} from 'node:fs/promises';

declare global {interface Window {__sanyuAudio: HTMLAudioElement[]}}
async function setup(page:Page){
 await seedLegacy(page);
 await page.addInitScript(()=>{const NativeAudio=window.Audio;window.__sanyuAudio=[];window.Audio=class extends NativeAudio {constructor(src?:string){super(src);window.__sanyuAudio.push(this);}};});
 await page.clock.setFixedTime(new Date('2026-09-11T12:00:00+08:00'));await page.goto('/');await expect(page.getByRole('button',{name:'打开菜单'})).toBeVisible();
}
async function openMusic(page:Page,date:string){await page.getByRole('button',{name:'查看往期'}).click();await page.getByRole('button',{name:new RegExp(`^${date}`)}).click();await page.getByRole('button',{name:'一曲',exact:true}).click();}
const audioState=(page:Page)=>page.evaluate(()=>{const a=window.__sanyuAudio.find(a=>a.currentSrc);return a?{time:a.currentTime,duration:a.duration,paused:a.paused,ended:a.ended,rate:a.playbackRate,src:a.currentSrc,error:a.error?.message}:null;});

test('all seven full tracks start, seek, pause and continue across pages',async({page})=>{
 test.setTimeout(200000);await setup(page);const report=[];
 for(const edition of contentRepository.getHistory('2026-09-11')){
  await openMusic(page,edition.date);
  await expect.poll(()=>page.locator('.vinyl-label img').evaluateAll(imgs=>imgs.some(img=>(img as HTMLImageElement).naturalWidth>0)),{timeout:25000}).toBe(true);
  await page.getByRole('button',{name:'播放音乐',exact:true}).click();
  await expect.poll(async()=>(await audioState(page))?.time||0,{timeout:30000}).toBeGreaterThan(1);
  const playing=await audioState(page);expect(playing?.error).toBeUndefined();expect(Math.abs(playing!.duration-edition.music.duration)).toBeLessThan(3);
  await expect(page.locator('.vinyl-rotation')).toHaveCSS('animation-play-state','running');
  await page.getByRole('button',{name:'暂停音乐',exact:true}).click();await expect.poll(async()=>(await audioState(page))?.paused).toBe(true);
  await expect(page.locator('.vinyl-rotation')).toHaveCSS('animation-play-state','paused');
  const range=page.getByRole('slider',{name:'播放进度'});const box=(await range.boundingBox())!;await page.mouse.click(box.x+box.width*.55,box.y+box.height/2);
  await expect.poll(async()=>(await audioState(page))?.time||0).toBeGreaterThan(edition.music.duration*.45);
  await page.getByRole('button',{name:'播放音乐',exact:true}).click();await expect.poll(async()=>(await audioState(page))?.paused).toBe(false);
  await page.getByRole('button',{name:'一文',exact:true}).click();await expect(page.locator('.mini-player')).toBeVisible();
  const before=(await audioState(page))!.time;await expect.poll(async()=>(await audioState(page))?.time||0,{timeout:25000}).toBeGreaterThan(before+.5);
  expect(await page.evaluate(()=>window.__sanyuAudio.filter(a=>!a.paused).length)).toBe(1);
  await page.getByRole('button',{name:'暂停正在播放的音乐',exact:true}).click();await expect.poll(async()=>(await audioState(page))?.paused).toBe(true);
  report.push({date:edition.date,trackId:edition.music.trackId,title:edition.music.title,duration:playing!.duration,start:true,seek:true,pause:true,continuesOnReadingPage:true,artwork:true});
 }
 await mkdir('artifacts',{recursive:true});await writeFile('artifacts/music-verification.json',JSON.stringify({verifiedAt:new Date().toISOString(),tracks:report},null,2));
});

test('source failure stays on the same track and retry recovers',async({page})=>{
 await setup(page);await page.route('**/v1/tracks/LRR1R?*',route=>route.fulfill({status:503,contentType:'application/json',body:'{}'}));
 await page.getByRole('button',{name:'一曲',exact:true}).click();await page.getByRole('button',{name:'播放音乐',exact:true}).click();
 await expect(page.locator('.play-hint')).toContainText('暂时连接不到音源');await expect(page.getByRole('heading',{name:'Ambulo - Overseas and Alone'})).toBeVisible();
 await page.unroute('**/v1/tracks/LRR1R?*');await page.getByRole('button',{name:'重试播放',exact:true}).click();await expect.poll(async()=>(await audioState(page))?.time||0,{timeout:30000}).toBeGreaterThan(1);
});

test('one whole track plays at normal speed and stops naturally',async({page})=>{
 test.setTimeout(165000);await setup(page);await openMusic(page,'2026-09-10');
 await page.getByRole('button',{name:'播放音乐',exact:true}).click();await expect.poll(async()=>(await audioState(page))?.time||0,{timeout:25000}).toBeGreaterThan(0);
 const start=Date.now();expect((await audioState(page))?.rate).toBe(1);
 await page.waitForFunction(()=>window.__sanyuAudio.some(a=>a.ended),undefined,{timeout:140000});
 const ended=await audioState(page);expect(ended?.paused).toBe(true);expect(ended?.ended).toBe(true);expect(ended?.time).toBeCloseTo(ended!.duration,0);
 await expect(page.locator('.play-hint')).toContainText('这一曲，听完了');expect(Date.now()-start).toBeGreaterThan(110000);
 await page.waitForTimeout(1500);expect(await page.evaluate(()=>window.__sanyuAudio.filter(a=>!a.paused).length)).toBe(0);
 await mkdir('artifacts',{recursive:true});await writeFile('artifacts/natural-playback.json',JSON.stringify({trackId:'jZXZa',...ended,elapsedMilliseconds:Date.now()-start,naturalCompletion:true,automaticNextTrack:false},null,2));
});
