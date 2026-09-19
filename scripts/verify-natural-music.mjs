// Eight independent audio elements play from zero to ended at normal speed.
import {chromium} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const decisions=await read('content/review/approved.json'),candidates=await read('content/review/music.json');
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
const tracks=[];
try{await Promise.all(decisions.naturalCheckIds.map(async id=>{
 const t=candidates.find(t=>t.trackId===id),page=await browser.newPage();
 await page.goto('http://localhost:5173/');
 const result=await page.evaluate(async t=>{
  const a=new Audio(),start=performance.now();a.src=`https://api.audius.co/v1/tracks/${t.trackId}/stream?app_name=SanyuPrototype`;
  try{await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Natural completion timeout')),(t.duration+60)*1000);a.onended=()=>{clearTimeout(timer);resolve();};a.onerror=()=>{clearTimeout(timer);reject(new Error(a.error?.message??'Audio error'));};a.play().catch(reject);});
   return {duration:a.duration,time:a.currentTime,rate:a.playbackRate,ended:a.ended,paused:a.paused,elapsedSeconds:(performance.now()-start)/1000,passed:a.ended&&a.paused&&a.playbackRate===1&&Math.abs(a.duration-t.duration)<3&&(performance.now()-start)/1000>=t.duration-2};
  }catch(e){return {passed:false,error:e.message};}finally{a.pause();a.removeAttribute('src');a.load();}
 },t);
 tracks.push({id:t.id,genre:t.genre,title:t.title,artist:t.artist,...result});
 console.log(`${t.genre}: ${result.passed?'ended naturally':'FAILED'} — ${t.title}`);
 await page.close();
}));}finally{await browser.close();}
await writeFile('artifacts/natural-playback-genres.json',JSON.stringify({verifiedAt:new Date().toISOString(),tracks},null,2));
if(tracks.some(t=>!t.passed))process.exitCode=1;
