import {test,expect} from '@playwright/test';
import {replaceQueuedMusic} from '../lib/music-queue';
import {contentRepository,emptyState} from '../lib/sanyu';
import type {LibraryState,ContentEntry} from '../lib/library-types';
function fixture(){
 const old=contentRepository.getEdition('2026-09-13');const entry=(id:string,status:ContentEntry['musicStatus']):ContentEntry=>({id,kind:'music',canonicalId:id,workId:id,creator:id,title:id,tags:[],genre:'Pop',url:id,sha256:'0'.repeat(64),bytes:100,musicStatus:status});
 const s:LibraryState={schema:2,revision:1,saved:emptyState(),catalog:{schema:2,version:'test',entries:[entry(old.music.id,'legacy'),...Array.from({length:8},(_,i)=>entry('new-'+i,'candidate'))],books:[],qualified:false,counts:{quote:0,music:9,article:0,books:0}},queue:Array.from({length:6},()=>({...old,date:''})),snapshots:{[old.date]:old},exposures:[{date:old.date,kind:'music',canonicalId:'new-0',workId:'new-0',creator:'new-0'}],subscription:null,bookPositions:{a:'b'},serialCache:{},finishedArticles:{},counter:7,articleCounter:7,seed:2,lastCheck:0,status:'',migrated:true};return s;
}
test('replacement affects only queued music; hard dedup and immutable snapshots survive',async()=>{
 const s=fixture(),before=structuredClone(s);const next=await replaceQueuedMusic(s,'2026-09-13',async e=>({...s.queue[0].music,id:e.id}));expect(s).toEqual(before);expect(next.snapshots).toEqual(before.snapshots);expect(new Set(next.queue.map(e=>e.music.id)).size).toBe(6);expect(next.queue.every(e=>e.music.id!=='new-0')).toBe(true);expect(next.queue.map(e=>[e.quote,e.article])).toEqual(before.queue.map(e=>[e.quote,e.article]));expect(next.counter).toBe(before.counter);expect(next.bookPositions).toEqual(before.bookPositions);
});
test('partial download failure never mutates the live queue',async()=>{
 const s=fixture(),before=structuredClone(s);let count=0;await expect(replaceQueuedMusic(s,'2026-09-13',async e=>{if(++count===3)throw Error('offline');return {...s.queue[0].music,id:e.id};})).rejects.toThrow('offline');expect(s).toEqual(before);
});
test('exhausted replacement pool cannot break the six-month exclusion',async()=>{
 const s=fixture();s.exposures.push(...s.catalog!.entries.filter(e=>e.musicStatus==='candidate').map(e=>({date:'2026-09-12',kind:'music' as const,canonicalId:e.id,workId:e.id,creator:e.id})));const next=await replaceQueuedMusic(s,'2026-09-13',async()=>{throw Error('must not fetch');});expect(next).toBe(s);
});
