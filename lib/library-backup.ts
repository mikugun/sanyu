import {isNativeApp,nativeRequest} from './native';
import { z } from 'zod';
import { articleSchema, catalogSchema, quoteSchema, trackSchema } from './content-client';
import { mutateLibrary } from './library';
import { readState } from './library-db';
import type { LibraryState } from './library-types';

const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(`${s}T12:00:00Z`);return Number.isFinite(+d)&&d.toISOString().startsWith(s);});
const kind=z.enum(['quote','music','article']);
const edition=z.object({date:z.union([day,z.literal('')]),quote:quoteSchema,music:trackSchema,article:articleSchema,catalogVersion:z.string().optional(),sample:z.boolean().optional(),serial:z.boolean().optional(),serialEpoch:z.number().optional(),baseArticle:articleSchema.optional(),identities:z.object({quote:z.object({canonicalId:z.string(),workId:z.string(),creator:z.string()}).optional(),music:z.object({canonicalId:z.string(),workId:z.string(),creator:z.string()}).optional(),article:z.object({canonicalId:z.string(),workId:z.string(),creator:z.string()}).optional()}).optional()});
const saved=z.object({version:z.literal(1),favorites:z.array(z.object({id:z.string(),kind,date:day,savedAt:z.number().finite()})),visited:z.record(day,z.array(kind)),completed:z.record(day,z.boolean()),positions:z.record(z.number().finite().nonnegative()),preferences:z.object({theme:z.enum(['system','light','dark']),fontSize:z.enum(['small','medium','large']),reminder:z.boolean(),reminderTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),personalized:z.boolean().optional()})});
const stateSchema=z.object({schema:z.literal(2),revision:z.number().int().nonnegative(),saved,catalog:catalogSchema.nullable(),queue:z.array(edition).max(7),snapshots:z.record(day,edition),exposures:z.array(z.object({date:day,kind,canonicalId:z.string(),workId:z.string(),creator:z.string(),serial:z.boolean().optional()})),subscription:z.object({bookId:z.string(),nextId:z.string(),epoch:z.number(),enabledOn:day}).nullable(),bookPositions:z.record(z.string()),serialCache:z.record(articleSchema),finishedArticles:z.record(z.boolean()),counter:z.number().int().nonnegative(),articleCounter:z.number().int().nonnegative(),seed:z.number().int().nonnegative(),lastCheck:z.number().finite(),status:z.string(),migrated:z.boolean()});
export function parseBackup(text:string):LibraryState {
  if(new TextEncoder().encode(text).length>32*1024*1024)throw new Error('备份文件过大');
  const parsed=stateSchema.parse(JSON.parse(text));
  for(const [date,e] of Object.entries(parsed.snapshots))if(e.date!==date)throw new Error('备份日期不一致');
  for(const f of parsed.saved.favorites)if(parsed.snapshots[f.date]?.[f.kind].id!==f.id)throw new Error('备份收藏缺少对应内容');
  if(parsed.queue.some(e=>e.date!==''))throw new Error('备份队列日期无效');
  if(parsed.subscription&&!parsed.catalog?.books.some(b=>b.id===parsed.subscription!.bookId&&b.segments.some(e=>e.id===parsed.subscription!.nextId)))throw new Error('备份续读位置无效');
  return parsed;
}
export async function exportBackup(){
  const state=await readState();if(!state)throw new Error('暂无可导出的记录');
  if(isNativeApp()){await nativeRequest('exportBackup',{text:JSON.stringify(state),name:`三余备份-${new Date().toISOString().slice(0,10)}.json`});return;}
  const blob=new Blob([JSON.stringify(state)],{type:'application/json'}),url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=`三余备份-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export async function restoreBackup(text:string){const state=parseBackup(text);await mutateLibrary(()=>({...state,lastCheck:0,status:''}));}
