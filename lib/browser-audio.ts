import {audioResolver,type Track} from './sanyu';
import {isPlayingIntent,type PlaybackStatus} from './playback-state';
type State={track:Track|null;status:PlaybackStatus;time:number;duration:number;error:string};
/** One HTML audio element, cancellable resolution and a bounded recovery per user intent. */
export class BrowserAudio {
 readonly audio=new Audio();
 state:State={track:null,status:'idle',time:0,duration:0,error:''};
 private generation=0;private wants=false;private recovery=0;private source='';private resumeAt=0;
 private abort?:AbortController;private deadline?:ReturnType<typeof setTimeout>;private buffering?:ReturnType<typeof setTimeout>;
 private started=false;private lastAdvance=0;private watchdog?:ReturnType<typeof setInterval>;
 constructor(private changed:(state:State)=>void,private resolver=audioResolver){
  this.audio.preload='metadata';
  this.audio.onplaying=()=>{if(!this.wants)return;clearTimeout(this.buffering);this.buffering=undefined;this.lastAdvance=Date.now();if(this.started)this.emit({status:'playing',error:''});};
  this.audio.onpause=()=>{if(this.wants&&this.audio.ended)return;if(!this.wants&&this.state.status!=='error'&&this.state.status!=='ended')this.emit({status:'paused'});};
  this.audio.onended=()=>{if(!this.audio.ended)return;this.wants=false;this.clearTimers();this.emit({status:'ended',time:this.audio.duration});};
  this.audio.onwaiting=()=>{if(!this.wants||!this.source||!this.started)return;this.emit({status:'buffering'});this.armBuffer();};
  this.audio.onstalled=()=>{if(this.wants&&this.source&&this.started)this.armBuffer();};
  this.audio.ontimeupdate=()=>{if(!this.source)return;if(this.wants&&this.audio.currentTime>this.state.time+.02){this.started=true;this.lastAdvance=Date.now();clearTimeout(this.deadline);clearTimeout(this.buffering);this.buffering=undefined;this.emit({status:'playing',error:''});}this.emit({time:this.audio.currentTime});};
  this.audio.onloadedmetadata=()=>{
   if(!this.source||!Number.isFinite(this.audio.duration))return;
   if(this.state.track&&Math.abs(this.audio.duration-this.state.track.duration)>Math.max(5,this.state.track.duration*.03)){this.fail('音频时长与原曲不符，已停止播放。');return;}
   this.emit({duration:this.audio.duration});if(this.resumeAt>0&&this.resumeAt<this.audio.duration)this.audio.currentTime=this.resumeAt;this.resumeAt=0;
  };
  this.audio.onerror=()=>{if(!this.wants||!this.source)return;if(this.state.time>0)this.recover();else this.fail('音频暂时无法播放，请检查网络后重试。');};
  this.watchdog=setInterval(()=>{if(this.wants&&this.started&&Date.now()-this.lastAdvance>=12000)this.recover();},500);
 }
 private emit(p:Partial<State>){this.state={...this.state,...p};this.changed(this.state);}
 private clearTimers(){clearTimeout(this.deadline);clearTimeout(this.buffering);this.deadline=undefined;this.buffering=undefined;}
 private armBuffer(){if(this.buffering)return;const id=this.generation;this.buffering=setTimeout(()=>{this.buffering=undefined;if(id===this.generation&&this.wants)this.recover();},12000);}
 private fail(error:string){this.wants=false;this.generation++;this.abort?.abort();this.clearTimers();this.audio.pause();this.emit({status:'error',error});}
 private recover(){if(!this.wants)return;if(this.recovery++>=1){this.fail('网络缓冲超时，点按从这里重试。');return;}void this.begin(true);}
 private async begin(recovery:boolean){
  const track=this.state.track;if(!track)return;const id=++this.generation;this.abort?.abort();this.clearTimers();this.abort=new AbortController();this.wants=true;
  this.resumeAt=this.state.status==='ended'?0:this.state.time;this.started=false;this.audio.pause();this.source='';this.audio.removeAttribute('src');this.audio.load();this.emit({status:recovery?'reconnecting':'connecting',error:''});
  this.deadline=setTimeout(()=>{if(id===this.generation)this.fail(recovery?'暂时无法恢复播放，点按重试。':'音源连接超时，点按重试。');},20000);
  try{const resolved=await this.resolver.resolve(track,this.abort.signal);if(id!==this.generation||!this.wants)return;this.source=resolved.url;this.audio.src=resolved.url;this.audio.load();await this.audio.play();}
  catch(e){if(id===this.generation&&this.wants)this.fail(e instanceof Error&&e.name!=='AbortError'?e.message:'连接超时，请重试。');}
 }
 toggle=async(track:Track)=>{
  const same=this.state.track?.id===track.id;if(same&&isPlayingIntent(this.state.status)){this.pause();return;}
  this.recovery=0;
  if(same&&this.state.status==='paused'&&this.source&&this.audio.readyState>=1){const id=++this.generation;this.wants=true;this.started=false;this.lastAdvance=Date.now();this.emit({status:'connecting'});this.deadline=setTimeout(()=>{if(id===this.generation)this.fail('恢复播放超时，请重试。');},20000);try{await this.audio.play();}catch{if(id===this.generation&&this.wants)this.fail('播放未能继续，请重试。');}return;}
  if(!same)this.emit({track,time:0,duration:track.duration});await this.begin(false);
 };
 pause=()=>{this.wants=false;this.generation++;this.abort?.abort();this.clearTimers();this.audio.pause();this.emit({status:this.state.status==='error'?'error':'paused'});};
 seek=(time:number)=>{const value=Math.max(0,Math.min(this.state.duration,time));this.emit({time:value});this.lastAdvance=Date.now();if(this.source&&Number.isFinite(this.audio.duration))this.audio.currentTime=value;else this.resumeAt=value;};
 stop=async()=>{this.pause();this.source='';this.audio.removeAttribute('src');this.audio.load();this.emit({track:null,status:'idle',time:0,duration:0,error:''});};
 destroy(){this.pause();clearInterval(this.watchdog);this.audio.onplaying=this.audio.onpause=this.audio.onended=this.audio.onwaiting=this.audio.onstalled=this.audio.ontimeupdate=this.audio.onloadedmetadata=this.audio.onerror=null;this.audio.removeAttribute('src');this.audio.load();}
}
