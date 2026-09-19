import {test,expect} from '@playwright/test';
import {mock} from 'node:test';
import {BrowserAudio} from '../lib/browser-audio';
import {contentRepository,type AudioResolver,type ResolvedAudio} from '../lib/sanyu';
test.describe.configure({timeout:180000});
class FakeAudio {
 preload='';src='';currentTime=0;duration=200;readyState=1;ended=false;paused=true;
 onplaying:any;onpause:any;onended:any;onwaiting:any;onstalled:any;ontimeupdate:any;onloadedmetadata:any;onerror:any;
 play=async()=>{this.paused=false;this.onplaying?.();};pause=()=>{this.paused=true;this.onpause?.();};load(){}removeAttribute(){this.src='';}
}
const track={...contentRepository.getEdition('2026-09-11').music,duration:200};
const resolved:ResolvedAudio={url:'https://example.test/audio.mp3',provider:track.provider,headers:{},recordingId:track.id};
let engine:BrowserAudio;
test.beforeEach(()=>{mock.timers.enable({apis:['setTimeout','setInterval','Date'],now:100000});(globalThis as any).Audio=FakeAudio;});
test.afterEach(()=>{engine?.destroy();mock.timers.reset();delete (globalThis as any).Audio;});
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
test('initial connection is bounded at 20 seconds even without media error events',async()=>{
 engine=new BrowserAudio(()=>{},{resolve:()=>new Promise(()=>{})});void engine.toggle(track);mock.timers.tick(19999);expect(engine.state.status).toBe('connecting');mock.timers.tick(1);expect(engine.state.status).toBe('error');expect(engine.state.track?.id).toBe(track.id);
});
test('pause invalidates late resolution and it never starts on reconnection',async()=>{
 let finish!:(r:ResolvedAudio)=>void;engine=new BrowserAudio(()=>{},{resolve:()=>new Promise(r=>finish=r)});void engine.toggle(track);engine.pause();finish(resolved);await flush();mock.timers.tick(60000);expect(engine.state.status).toBe('paused');expect(engine.audio.src).toBe('');expect(engine.audio.paused).toBe(true);
});
test('12-second stalled progress triggers one 20-second recovery preserving position',async()=>{
 let calls=0;engine=new BrowserAudio(()=>{},{resolve:async()=>{if(++calls===1)return resolved;return new Promise(()=>{});}});await engine.toggle(track);const a=engine.audio as any;a.currentTime=8;a.ontimeupdate();a.onwaiting();mock.timers.tick(12000);await flush();expect(calls).toBe(2);expect(engine.state.status).toBe('reconnecting');expect(engine.state.time).toBe(8);mock.timers.tick(20000);expect(engine.state.status).toBe('error');expect(engine.state.time).toBe(8);
});
test('second stall ends waiting, manual retry still resolves the same recording',async()=>{
 let calls=0;engine=new BrowserAudio(()=>{},{resolve:async()=>{calls++;return resolved;}});await engine.toggle(track);const a=engine.audio as any;a.currentTime=8;a.ontimeupdate();mock.timers.tick(12000);await flush();a.onloadedmetadata();a.currentTime=9;a.ontimeupdate();mock.timers.tick(12000);expect(engine.state.status).toBe('error');expect(calls).toBe(2);await engine.toggle(track);expect(calls).toBe(3);expect(engine.state.track?.id).toBe(track.id);
});
test('late rejection from paused resume cannot overwrite a newly selected song',async()=>{
 engine=new BrowserAudio(()=>{},{resolve:async()=>resolved});await engine.toggle(track);const a=engine.audio as any;a.currentTime=1;a.ontimeupdate();engine.pause();let reject!:(e:Error)=>void;a.play=()=>new Promise((_r:any,j:any)=>reject=j);void engine.toggle(track);a.play=async()=>{};await engine.toggle({...track,id:'next',trackId:'next'});reject(Error('old'));await flush();expect(engine.state.track?.id).toBe('next');expect(engine.state.status).not.toBe('error');
});
test('wrong full duration is rejected; natural end never starts another track',async()=>{
 engine=new BrowserAudio(()=>{},{resolve:async()=>resolved});await engine.toggle(track);const a=engine.audio as any;a.duration=30;a.onloadedmetadata();expect(engine.state.status).toBe('error');expect(a.paused).toBe(true);a.duration=200;await engine.toggle(track);a.onloadedmetadata();a.currentTime=200;a.ended=true;a.onended();mock.timers.tick(60000);expect(engine.state.status).toBe('ended');expect(engine.state.track?.id).toBe(track.id);
});
