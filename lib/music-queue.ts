import type {LibraryState} from './library-types';
import type {Track} from './sanyu';
import {selectContent} from './recommendation';
/** Pure staged migration: active snapshots, quote/article bodies and counters are untouched. */
export async function replaceQueuedMusic(state:LibraryState,date:string,load:(entry:NonNullable<LibraryState['catalog']>['entries'][number])=>Promise<Track>){
 const catalog=state.catalog;if(!catalog?.entries.some(e=>e.kind==='music'&&['candidate','verified'].includes(e.musicStatus??'')))return state;
 const queue=[...state.queue];
 for(let i=0;i<queue.length;i++){
  const old=catalog.entries.find(e=>e.id===queue[i].music.id);
  if(old?.musicStatus==='candidate'||old?.musicStatus==='verified')continue;
  const next=selectContent({...state,queue},'music',date);if(!next)continue;
  const music=await load(next);queue[i]={...queue[i],music,identities:{...queue[i].identities,music:{canonicalId:next.canonicalId,workId:next.workId,creator:next.creator}} as typeof queue[number]['identities']};
 }
 return queue.some((e,i)=>e!==state.queue[i])?{...state,queue}:state;
}
