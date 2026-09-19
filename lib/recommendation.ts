import type { ContentKind } from './sanyu';
import type { ContentEntry, LibraryState } from './library-types';

export function subtractCalendar(date: string, months: number) {
  const [y,m,d]=date.split('-').map(Number);
  const first=new Date(Date.UTC(y,m-1-months,1));
  const last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  first.setUTCDate(Math.min(d,last));return first.toISOString().slice(0,10);
}
function random(seed: number) { let value=seed>>>0;return ()=>{value+=0x6D2B79F5;let t=value;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}; }
export function preferenceSlot(seed: number, counter: number) {
  const rng=random(seed+Math.floor(counter/7)*7919);
  const slots=[0,1,2,3,4,5,6];for(let i=6;i>0;i--){const j=Math.floor(rng()*(i+1));[slots[i],slots[j]]=[slots[j],slots[i]];}
  return slots.slice(0,3).includes(counter%7);
}
export function selectContent(state: LibraryState, kind: ContentKind, date: string): ContentEntry | undefined {
  const catalog=state.catalog;if(!catalog)return;
  const threshold=subtractCalendar(date,kind==='music'?6:24);
  const recent=state.exposures.filter(e=>e.kind===kind&&!e.serial&&e.date>threshold);
  const excluded=new Set(recent.map(e=>e.canonicalId));
  for(const edition of state.queue){const item=kind==='article'?(edition.baseArticle??edition.article):edition[kind];const entry=catalog.entries.find(e=>e.id===item.id);excluded.add(entry?.canonicalId??edition.identities?.[kind]?.canonicalId??item.id);}
  // Candidate here means editorial + local native playback passed, mainland phone pending.
  // Raw search results never reach a published catalog. Legacy sources are compatibility only.
  const hasReplacement=kind==='music'&&catalog.entries.some(e=>e.kind==='music'&&['candidate','verified'].includes(e.musicStatus??''));
  let candidates=catalog.entries.filter(e=>e.kind===kind&&!excluded.has(e.canonicalId)&&(!hasReplacement||e.musicStatus==='candidate'||e.musicStatus==='verified'));
  const queued=state.queue.map(edition=>edition.identities?.[kind]??catalog.entries.find(e=>e.id===edition[kind].id)).filter((e):e is NonNullable<typeof e>=>!!e);
  const workHistory=[...state.exposures.filter(e=>e.kind===kind),...queued].slice(-30);
  if(kind==='article')candidates=candidates.filter(e=>!e.bookId||!workHistory.some(h=>h.workId===e.workId));
  if(!candidates.length)return;
  const favorites=state.saved.favorites.filter(f=>f.kind===kind).map(f=>catalog.entries.find(e=>e.id===f.id)).filter((e):e is ContentEntry=>!!e);
  const counter=kind==='article'?state.articleCounter:state.counter;
  const personal=state.saved.preferences.personalized!==false&&favorites.length>=10&&preferenceSlot(state.seed,counter)&&!(kind==='article'&&state.subscription);
  const tags=new Map<string,number>();if(personal)for(const e of favorites)for(const tag of e.tags)tags.set(tag,(tags.get(tag)??0)+1);
  const lastCreators=new Set(workHistory.slice(-3).map(e=>e.creator));
  const weights=candidates.map(e=>(1+(personal?e.tags.reduce((n,t)=>n+(tags.get(t)??0)/favorites.length,0)*3:0))*(lastCreators.has(e.creator)?.25:1));
  const rng=random(state.seed+counter*104729+['quote','music','article'].indexOf(kind)*1009);
  let draw=rng()*weights.reduce((a,b)=>a+b,0);
  return candidates.find((_,i)=>(draw-=weights[i])<0)??candidates.at(-1);
}
