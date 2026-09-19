import { z } from 'zod';
import type { Article, Quote, Track } from './sanyu';
import type { Catalog, ContentEntry } from './library-types';
import { cachedText, cacheText } from './library-db';

const source=z.object({label:z.string(),url:z.string().url().refine(s=>/^https?:\/\//.test(s)),work:z.string().optional()});
const base=z.object({id:z.string().min(1),source});
export const articleSchema=base.extend({title:z.string(),author:z.string(),year:z.string(),paragraphs:z.array(z.string()).min(1),excerpt:z.boolean(),recommendation:z.string(),translator:z.string().optional(),bookId:z.string().optional(),segment:z.number().int().nonnegative().optional(),chapter:z.string().optional(),nextId:z.string().optional()});
export const quoteSchema=base.extend({text:z.string(),lines:z.array(z.string()).min(1),author:z.string(),work:z.string(),translator:z.string().optional()});
export const trackSchema=base.extend({provider:z.enum(['audius','netease','tencent','kuwo']),trackId:z.string().regex(/^[a-zA-Z0-9]+$/),title:z.string(),artist:z.string(),duration:z.number().positive(),artwork:z.string(),artworkMirrors:z.array(z.string()),recommendation:z.string(),color:z.string(),recordingId:z.string().optional(),genre:z.string().optional()});
const entrySchema=z.object({id:z.string(),kind:z.enum(['quote','music','article']),canonicalId:z.string(),workId:z.string(),creator:z.string(),title:z.string(),tags:z.array(z.string()),genre:z.string(),url:z.string(),sha256:z.string().regex(/^[a-f0-9]{64}$/),bytes:z.number().int().positive().max(2_000_000),bookId:z.string().optional(),musicStatus:z.enum(['legacy','candidate','verified']).optional()});
export const catalogSchema=z.object({schema:z.literal(2),version:z.string(),entries:z.array(entrySchema).max(30000),books:z.array(z.object({id:z.string(),title:z.string(),author:z.string(),translator:z.string().optional(),segments:z.array(entrySchema).min(1)})),qualified:z.boolean(),counts:z.object({quote:z.number(),music:z.number(),article:z.number(),books:z.number()})});
const manifestSchema=z.object({schema:z.literal(2),version:z.string(),index:z.string(),sha256:z.string().regex(/^[a-f0-9]{64}$/)});
export const CONTENT_BASE='/library/';
export async function digest(text: string) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(n=>n.toString(16).padStart(2,'0')).join(''); }
function resourceURL(path: string) {
  const base=new URL(CONTENT_BASE,location.origin), url=new URL(path,base);
  if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname)||url.search||url.hash)throw new Error('内容地址无效');
  return url.href;
}
async function fetchText(url: string, max: number) {
  const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error('暂时无法更新内容，请联网后重试');
  const reader=response.body?.getReader();if(!reader)throw new Error('内容为空');
  const chunks:Uint8Array[]=[];let length=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>max)throw new Error('内容包超出限制');chunks.push(value);}}finally{await reader.cancel();}
  const all=new Uint8Array(length);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}return new TextDecoder().decode(all);
}
export async function verifiedText(path: string, hash: string, bytes=8_000_000) {
  const key=`${path}:${hash}`;
  const cached=await cachedText(key);
  if(cached!==undefined&&await digest(cached)===hash)return cached;
  const text=await fetchText(resourceURL(path),bytes+1024);
  if(await digest(text)!==hash)throw new Error('内容校验未通过，已保留原有记录');
  // The cache is disposable; a full cache must not discard the verified download.
  await cacheText(key,text).catch(()=>{});return text;
}
export async function fetchCatalog():Promise<Catalog> {
  const manifest=manifestSchema.parse(JSON.parse(await fetchText(resourceURL('manifest.json'),65536)));
  const catalog=catalogSchema.parse(JSON.parse(await verifiedText(manifest.index,manifest.sha256)));
  if(catalog.version!==manifest.version||new Set(catalog.entries.map(e=>e.id)).size!==catalog.entries.length)throw new Error('内容包版本不一致');
  for(const e of [...catalog.entries,...catalog.books.flatMap(b=>b.segments)])resourceURL(e.url);
  return catalog;
}
export async function fetchItem(entry:ContentEntry):Promise<Quote|Track|Article> {
  const data=JSON.parse(await verifiedText(entry.url,entry.sha256,entry.bytes));
  const item=(entry.kind==='quote'?quoteSchema:entry.kind==='music'?trackSchema:articleSchema).parse(data);
  if(item.id!==entry.id)throw new Error('内容身份校验失败');return item;
}
