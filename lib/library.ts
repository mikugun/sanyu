import {artworkURLs} from './artwork';
import {replaceQueuedMusic} from './music-queue';
import {contentAvailable} from './native';
import { contentRepository as legacyRepository, emptyState, restoreState, dateKey, kinds, type SavedState, type DailyEdition, type Article, type Quote, type Track } from './sanyu';
import { changeState, readState } from './library-db';
import { fetchCatalog, fetchItem } from './content-client';
import { selectContent } from './recommendation';
import type { LibraryState, ContentEntry } from './library-types';

const listeners=new Set<()=>void>();
let broadcast: BroadcastChannel | undefined;
function emit(){listeners.forEach(f=>f());broadcast?.postMessage('changed');}
export function listenLibrary(listener:()=>void){if(!broadcast&&typeof BroadcastChannel!=='undefined'){broadcast=new BroadcastChannel('sanyu-library');broadcast.onmessage=()=>listeners.forEach(f=>f());}listeners.add(listener);return()=>{listeners.delete(listener);};}
export async function mutateLibrary(updater:(s:LibraryState)=>LibraryState){const s=await changeState(current=>{if(!current)throw new Error('记录尚未加载');return updater(current);});emit();return s;}
export async function savePreferences(updater:(s:SavedState)=>SavedState){return mutateLibrary(s=>({...s,saved:updater(s.saved)}));}

export function initialLibrary(raw:string|null):LibraryState {
  const saved=raw?restoreState(raw):emptyState();saved.preferences.personalized=true;
  const snapshots:Record<string,DailyEdition>={};
  if(raw){const dates=new Set([...Object.keys(saved.visited),...Object.keys(saved.completed),...saved.favorites.map(f=>f.date)]);for(const d of dates)snapshots[d]={...legacyRepository.getEdition(d),sample:true};}
  return {schema:2,revision:0,saved,catalog:null,queue:[],snapshots,exposures:[],subscription:null,bookPositions:{},serialCache:{},finishedArticles:{},counter:0,articleCounter:0,seed:crypto.getRandomValues(new Uint32Array(1))[0],lastCheck:0,status:'',migrated:!!raw};
}
export async function initializeLibrary(){let raw:string|null=null;try{raw=localStorage.getItem('sanyu:v1');}catch{/* IDB is the primary storage. */}const state=await changeState(s=>s?undefined:initialLibrary(raw));return state;}
function entryFor(s:LibraryState,id:string){return s.catalog?.entries.find(e=>e.id===id)??s.catalog?.books.flatMap(b=>b.segments).find(e=>e.id===id);}
function recordExposure(s:LibraryState,edition:DailyEdition){
  for(const kind of kinds){const item=edition[kind],e=entryFor(s,item.id)??(kind==='article'&&edition.serial?undefined:edition.identities?.[kind]);s.exposures.push({date:edition.date,kind,canonicalId:e?.canonicalId??item.id,workId:e?.workId??item.id,creator:e?.creator??('author' in item?item.author:item.artist),serial:kind==='article'&&edition.serial});}
}
async function updateCatalog(force:boolean){
  const state=await readState();if(!state)return;
  if(!force&&state.catalog&&Date.now()-state.lastCheck<6*60*60*1000)return;
  if(!contentAvailable())return;
  try{
    const catalog=await fetchCatalog();
    // Stage representative bodies before accepting a new index. Queued bodies and
    // snapshots are already hydrated and remain pinned to their original edition.
    if(catalog.version!==state.catalog?.version){
      const probes=kinds.map(kind=>catalog.entries.find(e=>e.kind===kind));
      if(probes.some(e=>!e))throw new Error('内容包缺少每日内容，已保留原版本');
      await Promise.all((probes as ContentEntry[]).map(fetchItem));
    }
    await mutateLibrary(s=>{
      // Retain immutable directories needed by saved stories and paused books.
      const pinned=new Set([...Object.keys(s.bookPositions),...s.saved.favorites.filter(f=>f.kind==='article').map(f=>s.snapshots[f.date]?.article.bookId).filter((id):id is string=>!!id)]);
      if(s.subscription)pinned.add(s.subscription.bookId);
      const oldBooks=s.catalog?.books.filter(b=>pinned.has(b.id))??[];
      const merged={...catalog,books:[...catalog.books.filter(b=>!oldBooks.some(old=>old.id===b.id)),...oldBooks]};
      const aliases=new Map<string,ContentEntry>();
      for(const old of s.catalog?.entries??[]){const current=catalog.entries.find(e=>e.kind===old.kind&&e.id===old.id);if(current)aliases.set(old.canonicalId,current);}
      const exposures=s.exposures.map(e=>{const current=aliases.get(e.canonicalId);return current?{...e,canonicalId:current.canonicalId,workId:current.workId}:e;});
      const next={...s,catalog:merged,exposures,lastCheck:Date.now(),status:''};
      if(!next.exposures.length){for(const edition of Object.values(next.snapshots).sort((a,b)=>a.date.localeCompare(b.date)))recordExposure(next,edition);}
      return next;});
  }catch(e){await mutateLibrary(s=>({...s,lastCheck:Date.now(),status:e instanceof Error?e.message:'内容更新失败'}));}
}
async function replenish(date:string){
  for(let attempt=0;attempt<16;attempt++){
    const state=await readState();if(!state?.catalog||!contentAvailable())return;
    const target=state.snapshots[date]?6:7;if(state.queue.length>=target)return;
    const chosen=kinds.map(kind=>selectContent(state,kind,date));
    if(chosen.some(e=>!e)){
      await mutateLibrary(s=>({...s,status:'精选库仍在扩充，现有内容已保留。暂无符合去重规则的新一期。'}));return;
    }
    try{
      const items=await Promise.all((chosen as ContentEntry[]).map(fetchItem));
      const identities=Object.fromEntries((chosen as ContentEntry[]).map(e=>[e.kind,{canonicalId:e.canonicalId,workId:e.workId,creator:e.creator}]));
      const edition:DailyEdition={date:'',quote:items[0] as Quote,music:items[1] as Track,article:items[2] as Article,catalogVersion:state.catalog.version,identities};
      await changeState(s=>{if(!s||s.revision!==state.revision)return;return {...s,queue:[...s.queue,edition],counter:s.counter+1,articleCounter:s.articleCounter+(s.subscription?0:1)};});emit();
    }catch(e){await mutateLibrary(s=>({...s,status:e instanceof Error?e.message:'内容预加载失败'}));return;}
  }
}
async function upgradeQueuedMusic(date:string){
  for(let attempt=0;attempt<3;attempt++){
    const state=await readState();if(!state)return;
    try{const next=await replaceQueuedMusic(state,date,e=>fetchItem(e) as Promise<Track>);if(next===state)return;
      let committed=false;await changeState(s=>{if(s?.revision!==state.revision)return;committed=true;return next;});emit();if(committed)return;
    }catch{await mutateLibrary(s=>({...s,status:'音乐储备更新未完成，现有内容已保留。'}));return;}
  }
}
export async function preloadSerial(){
  const state=await readState(),sub=state?.subscription;if(!state||!sub)return;
  const book=state.catalog?.books.find(b=>b.id===sub.bookId);if(!book)return;
  const start=book.segments.findIndex(e=>e.id===sub.nextId);if(start<0)return;
  const cache:Record<string,Article>={};
  for(const entry of book.segments.slice(start,start+7)){
    if(state.serialCache[entry.id])continue;
    try{cache[entry.id]=await fetchItem(entry) as Article;}catch{break;}
  }
  const keep=new Set(book.segments.slice(start,start+7).map(e=>e.id));
  if(Object.keys(cache).length||Object.keys(state.serialCache).some(id=>!keep.has(id)))await mutateLibrary(s=>s.subscription?.epoch===sub.epoch?{...s,serialCache:Object.fromEntries(Object.entries({...s.serialCache,...cache}).filter(([id])=>keep.has(id)))}:s);
}
export async function activateDay(date:string){
  return mutateLibrary(s=>{
    if(s.snapshots[date]||!s.queue.length)return s;
    const edition={...s.queue[0],date};
    const sub=s.subscription;
    if(sub&&date>sub.enabledOn){
      const article=s.serialCache[sub.nextId];
      if(!article)return {...s,status:'续读正文还未缓存，请联网后重试；进度已保留。'};
      edition.baseArticle=edition.article;edition.article=article;edition.serial=true;edition.serialEpoch=sub.epoch;
    }
    const next={...s,queue:s.queue.slice(1),snapshots:{...s.snapshots,[date]:edition},exposures:[...s.exposures]};recordExposure(next,edition);return next;
  });
}
let running:Promise<LibraryState|undefined>|undefined;
let runningDate='';
export function ensureLibrary(date=dateKey(),force=false):Promise<LibraryState|undefined>{
  if(running)return runningDate===date?running:running.then(()=>ensureLibrary(date,force));
  runningDate=date;
  running=(async()=>{
    await initializeLibrary();await updateCatalog(force);await upgradeQueuedMusic(date);
    await preloadSerial();
    // Activate cached content before doing slower top-up work.
    await activateDay(date);await replenish(date);await activateDay(date);
    const state=await readState();
    if(state?.snapshots[date])preloadCovers(state);
    return state;
  })().finally(()=>{running=undefined;});return running;
}
function preloadCovers(state:LibraryState){
  const today=state.snapshots[dateKey()];
  const tracks=[today,...state.queue.slice(0,2)].filter((e):e is DailyEdition=>!!e).map(e=>e.music);
  for(const track of tracks){const url=artworkURLs(track)[0];if(url){const img=new Image();img.referrerPolicy='no-referrer';img.src=url;}}
}
export async function toggleSubscription(article:Article){
  const state=await readState();if(!state||!article.bookId)throw new Error('这篇文章暂无可用后文');
  if(state.subscription?.bookId===article.bookId){await mutateLibrary(s=>s.subscription?.bookId===article.bookId?{...s,subscription:null,serialCache:{}}:s);return false;}
  const book=state.catalog?.books.find(b=>b.id===article.bookId);if(!book)throw new Error('这本书尚未下载目录');
  const nextId=state.bookPositions[book.id]??(state.finishedArticles[article.id]?article.nextId:article.id);
  const entry=book.segments.find(e=>e.id===nextId);if(!entry)throw new Error('这本书已经读完了');
  const next=await fetchItem(entry) as Article;
  await mutateLibrary(s=>({...s,subscription:{bookId:book.id,nextId:entry.id,enabledOn:dateKey(),epoch:(s.subscription?.epoch??Date.now())+1},bookPositions:{...s.bookPositions,[book.id]:entry.id},serialCache:{[next.id]:next}}));
  await preloadSerial();return true;
}
export async function finishArticle(date:string){
  await mutateLibrary(s=>{
    const edition=s.snapshots[date];if(!edition)return s;const article=edition.article;if(s.finishedArticles[article.id])return s;
    const next={...s,finishedArticles:{...s.finishedArticles,[article.id]:true},bookPositions:{...s.bookPositions}};
    if(article.bookId){
      const sub=s.subscription;
      const segments=s.catalog?.books.find(b=>b.id===article.bookId)?.segments??[];
      const position=s.bookPositions[article.bookId];const currentIndex=segments.findIndex(e=>e.id===position);
      const articleIndex=segments.findIndex(e=>e.id===article.id);
      if(position!=='finished'&&articleIndex>=currentIndex){next.bookPositions[article.bookId]=article.nextId??'finished';}
      if(sub?.bookId===article.bookId&&sub.nextId===article.id&&(!edition.serial||sub.epoch===edition.serialEpoch))next.subscription=article.nextId?{...sub,nextId:article.nextId}:null;
    }
    return next;
  });await preloadSerial();
}
