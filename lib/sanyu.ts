import {isNativeApp,nativeRequest} from './native';
import articlesData from '../content/articles.json' with { type: 'json' };
import musicData from '../content/music.json' with { type: 'json' };
import quotesData from '../content/quotes.json' with { type: 'json' };

export type ContentKind = 'quote' | 'music' | 'article';
export type Source = { label: string; url: string; work?: string };
export interface Quote { id: string; text: string; lines: string[]; author: string; work: string; source: Source; translator?: string }
export type AudioProvider = 'audius'|'netease'|'tencent'|'kuwo';
export interface Track { id: string; provider: AudioProvider; trackId: string; title: string; artist: string; duration: number; artwork: string; artworkMirrors: string[]; recommendation: string; color: string; source: Source; recordingId?:string; genre?:string }
export interface Article { id: string; title: string; author: string; year: string; paragraphs: string[]; excerpt: boolean; recommendation: string; source: Source; translator?: string; bookId?: string; segment?: number; chapter?: string; nextId?: string }
export interface DailyEdition { date: string; quote: Quote; music: Track; article: Article; catalogVersion?: string; sample?: boolean; serial?: boolean; serialEpoch?: number; baseArticle?: Article; identities?: Partial<Record<ContentKind,{canonicalId:string;workId:string;creator:string}>> }
export interface ContentRepository { getEdition(date: string): DailyEdition; getHistory(today: string): DailyEdition[] }
export const kinds: ContentKind[] = ['quote', 'music', 'article'];
export const labels = ['一句', '一曲', '一文'];

export function dateKey(date = new Date()): string { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
export function parseDate(key: string): Date { const [y,m,d] = key.split('-').map(Number); return new Date(y,m-1,d,12); }
export function shiftDate(key: string, days: number): string { const d = parseDate(key); d.setDate(d.getDate()+days); return dateKey(d); }
export function editionIndex(key: string): number { const [y,m,d] = key.split('-').map(Number); return ((Math.floor((Date.UTC(y,m-1,d)-Date.UTC(2026,8,11))/86400000)%7)+7)%7; }
export const contentRepository: ContentRepository = {
  getEdition(date) { const i=editionIndex(date); return { date, quote: quotesData[i] as Quote, music: musicData[i] as Track, article: articlesData[i] as Article }; },
  getHistory(today) { return Array.from({length:7},(_,i)=>this.getEdition(shiftDate(today,-i))); },
};
export const formatDate = (key: string) => new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric'}).format(parseDate(key));
export const readingMinutes = (article: Article) => Math.max(1,Math.ceil(article.paragraphs.join('').length/300));
export function previewText(article: Article): string { const text = article.paragraphs.join('\n\n'); if(text.length<=260)return text; const end=text.slice(210,300).search(/[。！？]/); return text.slice(0,end>=0?211+end:260); }
export function formatTime(seconds: number) { const safe=Number.isFinite(seconds)?Math.max(0,Math.floor(seconds)):0; return `${Math.floor(safe/60)}:${String(safe%60).padStart(2,'0')}`; }

export interface Favorite { id: string; kind: ContentKind; date: string; savedAt: number }
export interface Preferences { theme: 'system'|'light'|'dark'; fontSize: 'small'|'medium'|'large'; reminder: boolean; reminderTime: string; personalized?: boolean }
export interface SavedState { version: 1; favorites: Favorite[]; visited: Record<string, ContentKind[]>; completed: Record<string,boolean>; positions: Record<string,number>; preferences: Preferences }
export const emptyState = (): SavedState => ({version:1,favorites:[],visited:{},completed:{},positions:{},preferences:{theme:'system',fontSize:'medium',reminder:false,reminderTime:'21:30'}});
export function restoreState(raw: string|null): SavedState {
  const initial=emptyState(); if(!raw)return initial;
  try {
    const s=JSON.parse(raw); if(s.version!==1)return initial;
    const validDate=(v: unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&dateKey(parseDate(v))===v;
    const entries=(v: unknown)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.entries(v):[];
    initial.favorites=Array.isArray(s.favorites)?s.favorites.filter((f: Favorite)=>f&&kinds.includes(f.kind)&&validDate(f.date)&&typeof f.id==='string'&&Number.isFinite(f.savedAt)&&contentRepository.getEdition(f.date)[f.kind].id===f.id):[];
    initial.visited=Object.fromEntries(entries(s.visited).filter(([k,v])=>validDate(k)&&Array.isArray(v)&&v.every(x=>kinds.includes(x))));
    initial.completed=Object.fromEntries(entries(s.completed).filter(([k,v])=>validDate(k)&&typeof v==='boolean'));
    initial.positions=Object.fromEntries(entries(s.positions).filter(([,v])=>typeof v==='number'&&Number.isFinite(v)&&v>=0));
    const p=s.preferences||{};
    initial.preferences={theme:['system','light','dark'].includes(p.theme)?p.theme:'system',fontSize:['small','medium','large'].includes(p.fontSize)?p.fontSize:'medium',reminder:p.reminder===true,reminderTime:typeof p.reminderTime==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(p.reminderTime)?p.reminderTime:'21:30'};
    return initial;
  }catch{return initial;}
}
export function markVisited(state: SavedState,date: string,kind: ContentKind): SavedState { const seen=state.visited[date]||[]; return seen.includes(kind)?state:{...state,visited:{...state.visited,[date]:[...seen,kind]}}; }
export function canComplete(state: SavedState,date: string): boolean { return kinds.every(k=>state.visited[date]?.includes(k)); }

export interface ResolvedAudio {url:string;headers:Record<string,string>;expiresAt?:number;provider:AudioProvider;recordingId:string}
export interface AudioResolver { resolve(track: Track, signal?: AbortSignal): Promise<ResolvedAudio> }
export const audioResolver: AudioResolver = {
  async resolve(track,signal) {
    if(track.provider!=='audius'){
      if(isNativeApp())return nativeRequest<ResolvedAudio>('resolveAudio',{track});
      if(track.provider==='netease')return {url:`https://music.163.com/song/media/outer/url?id=${encodeURIComponent(track.trackId)}.mp3`,headers:{},provider:track.provider,recordingId:track.recordingId??`${track.provider}:${track.trackId}`};
      throw new Error('此音源请在安卓版中播放。');
    }
    const response=await fetch(`https://api.audius.co/v1/tracks/${encodeURIComponent(track.trackId)}?app_name=SanyuPrototype`,{signal:signal || AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('暂时连接不到音源，请稍后重试。');
    const {data}=await response.json() as {data?: {is_streamable?:boolean;is_stream_gated?:boolean}};
    if(!data?.is_streamable||data.is_stream_gated)throw new Error('这首歌的音源暂时不可用，请稍后重试。');
    return {url:`https://api.audius.co/v1/tracks/${encodeURIComponent(track.trackId)}/stream?app_name=SanyuPrototype`,headers:{},provider:track.provider,recordingId:track.recordingId??`audius:${track.trackId}`};
  },
};
