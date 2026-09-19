// Real browser audio checks. Reports technical playback, never claims editorial approval.
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const candidates=JSON.parse(await readFile('content/review/music.json','utf8'));
const rejected=/preview|snippet|teaser|podcast|episode|mashup|remix contest|topline contest|\bdemo\b|work in progress|wukileak|\bstem\b|bootleg|256k|%[A-F0-9]{2}|Surah_|quran|\bnoodles\b/i;
const list=[];const identities=new Set();
for(const genre of ['Classical','Rock','Jazz','Folk','Electronic','Pop','Soundtrack','World']){
 let count=0;for(const t of candidates.filter(t=>t.genre===genre)){
  if(rejected.test(t.title+' '+t.artist)||['trillsammy','MdArif','ICT - DJ Lexo','ChiefDijon'].includes(t.artist))continue;
  const identity=(t.artist+'|'+t.title).toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]|[^\p{L}\p{N}]/gu,'');if(identities.has(identity))continue;identities.add(identity);
  list.push(t);if(++count>=55)break;
 }
}
await mkdir('artifacts',{recursive:true});
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
let report=[];try{report=JSON.parse(await readFile('artifacts/library-music-playback.json','utf8')).tracks;}catch{}
const completed=new Set(report.filter(r=>!r.error).map(r=>r.id));
const pending=list.filter(t=>!completed.has(t.id));report=report.filter(r=>!r.error);let index=0;
try{
 await Promise.all(Array.from({length:4},async()=>{
  const page=await browser.newPage();await page.goto('http://localhost:5173/');
  while(index<pending.length){const t=pending[index++];let result;
   try{result=await page.evaluate(async track=>{
    const a=new Audio();a.preload='none';
    const wait=(condition,ms=18000)=>new Promise((resolve,reject)=>{const start=performance.now();const timer=setInterval(()=>{if(a.error){clearInterval(timer);reject(new Error(a.error.message));}else if(condition()){clearInterval(timer);resolve();}else if(performance.now()-start>ms){clearInterval(timer);reject(new Error('Timed out'));}},120);});
    try{a.src=`https://api.audius.co/v1/tracks/${track.trackId}/stream?app_name=SanyuPrototype`;await Promise.race([a.play(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Start timeout')),20000))]);await wait(()=>a.currentTime>.6);const duration=a.duration;if(!Number.isFinite(duration)||Math.abs(duration-track.duration)>3)throw new Error('Duration mismatch');a.pause();const paused=a.paused;a.currentTime=duration*.55;await Promise.race([a.play(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Seek timeout')),20000))]);await wait(()=>!a.seeking&&a.currentTime>duration*.55+.3);a.pause();return {start:true,pause:paused,seek:true,duration};}catch(e){return {error:e.message};}finally{a.pause();a.removeAttribute('src');a.load();}
   },t);}catch(e){result={error:e.message};}
   report.push({id:t.id,trackId:t.trackId,genre:t.genre,title:t.title,artist:t.artist,...result});
   await writeFile('artifacts/library-music-playback.json',JSON.stringify({checkedAt:new Date().toISOString(),tracks:report},null,2));
   if(report.length%20===0)console.log(`${report.length}/${list.length} checked, ${report.filter(r=>r.start&&r.seek&&r.pause).length} passed`);
  }await page.close();
 }));
}finally{await browser.close();}
console.log(`Finished: ${report.length} checked; ${report.filter(r=>!r.error).length} passed.`);
