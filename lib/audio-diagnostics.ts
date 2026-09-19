import {nativeRequest} from './native';
import type {Track} from './sanyu';
import type {NativeAudioState} from './use-native-player';
export type DiagnosticRow={id:string;provider:string;genre:string;title:string;start:boolean;pause:boolean;seek:boolean;resume:boolean;duration:number;expectedDuration:number;startupMs?:number;resolutionMs?:number;bufferedMs?:number;naturalEnd?:boolean;elapsedSeconds?:number;failureStage?:string};
export type DiagnosticReport={schema:1;version:'0.2.1';createdAt:string;network:string;mainlandDirectDeclared:boolean;mode:string;rows:DiagnosticRow[]};
/** No URLs, credentials or personal library data enter the report. One native player. */
export async function diagnoseTracks(tracks:Track[],report:DiagnosticReport,signal:AbortSignal,progress:(report:DiagnosticReport,label:string)=>void){
 const check=()=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');};
 const wait=async(ms:number)=>{for(let n=0;n<ms;n+=100){check();await new Promise(r=>setTimeout(r,Math.min(100,ms-n)));}};
 const until=async(track:Track,predicate:(s:NativeAudioState)=>boolean,budget=22000)=>{const start=Date.now();while(Date.now()-start<budget){check();const s=await nativeRequest<NativeAudioState>('audioState');if(s.track?.id===track.id){if(s.status==='error')throw new Error(s.metrics?.errorStage||'media');if(predicate(s))return s;}await wait(150);}throw new Error('timeout');};
 const cancel=()=>{void nativeRequest('stop').catch(()=>{});};signal.addEventListener('abort',cancel,{once:true});
 try{await nativeRequest('diagnosticScreenAwake',{enabled:true});await nativeRequest('stop');for(const track of tracks){check();const row:DiagnosticRow={id:track.id,provider:track.provider,genre:track.genre??'',title:track.title,start:false,pause:false,seek:false,resume:false,duration:0,expectedDuration:track.duration};
  progress(report,`${report.rows.length+1} / ${tracks.length} · ${track.title}`);let stage='resolve';
  try{
   const began=Date.now();await nativeRequest('play',{track});const started=await until(track,s=>s.status==='playing'&&s.time>.2);row.start=true;row.startupMs=Date.now()-began;row.duration=started.duration;row.resolutionMs=started.metrics?.resolutionMs;
   stage='pause';await nativeRequest('pause');const paused=await until(track,s=>s.status==='paused',2500);await wait(650);const stable=await nativeRequest<NativeAudioState>('audioState');if(stable.status!=='paused'||Math.abs(stable.time-paused.time)>.3)throw Error('pause');row.pause=true;
   stage='seek';const target=started.duration*.55;await nativeRequest('seek',{time:target});await until(track,s=>Math.abs(s.time-target)<3,6000);row.seek=true;
   stage='resume';await nativeRequest('play',{track});await until(track,s=>s.status==='playing'&&s.time>target+.2);row.resume=true;
   if(report.mode==='natural'){stage='natural-end';await nativeRequest('stop');await wait(200);const zero=Date.now();await nativeRequest('play',{track});const ended=await until(track,s=>s.status==='ended',(track.duration+50)*1000);row.naturalEnd=Date.now()-zero>=Math.max(0,track.duration-3)*1000;row.elapsedSeconds=(Date.now()-zero)/1000;row.bufferedMs=ended.metrics?.bufferedMs;if(!row.naturalEnd)throw Error('early-end');}
   else row.bufferedMs=(await nativeRequest<NativeAudioState>('audioState')).metrics?.bufferedMs;
  }catch(e){if(signal.aborted)throw e;row.failureStage=e instanceof Error&&['resolve','prepare','duration','media','buffer','start','seek'].includes(e.message)?e.message:stage;}
  report={...report,rows:[...report.rows,row]};progress(report,'');await nativeRequest('stop');await wait(200);
 }}finally{signal.removeEventListener('abort',cancel);await nativeRequest('stop').catch(()=>{});await nativeRequest('diagnosticScreenAwake',{enabled:false}).catch(()=>{});}
 return report;
}
