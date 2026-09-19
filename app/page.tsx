"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowUpRight, BookOpen, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Disc3, Feather, Heart, Info, Loader2, Menu, Moon, Pause, Play, RotateCcw, Settings, Share2, Sun, Volume2, X } from 'lucide-react';
import { canComplete, contentRepository, dateKey, emptyState, formatDate, formatTime, kinds, labels, markVisited, parseDate, previewText, readingMinutes, restoreState, type Article, type ContentKind, type Preferences, type SavedState, type Track } from '../lib/sanyu';
import { isPlayingIntent,isWaiting,playbackHint } from '../lib/playback-state';
import { usePlayer } from '../lib/use-player';
import { useModelContext } from '../lib/use-model-context';
import { AmbientSky } from '../components/ambient-sky';
import { Artwork } from '../components/artwork';
import { WhiteVinyl } from '../components/white-vinyl';
import { version as appVersion } from '../package.json';
import { useLibrary } from '../lib/use-library';
import { finishArticle, toggleSubscription } from '../lib/library';
import { exportBackup, parseBackup, restoreBackup } from '../lib/library-backup';
import { isNativeApp, nativeRequest } from '../lib/native';
import { AudioDiagnostics } from '../components/audio-diagnostics';
import { ContinuationRow } from '../components/continuation-row';

type Overlay = 'menu'|'history'|'favorites'|'settings'|'about'|'reader'|'end'|'share'|'restore'|null;
type Route = {date: string; tab: number; overlay: Overlay};
const EMPTY_SAVED = emptyState();
const icons=[Feather,Disc3,BookOpen];

function Modal({title,children,onClose,wide=false,reader=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean;reader?:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;const active=document.activeElement as HTMLElement|null;d?.showModal();const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{d?.close();document.body.style.overflow=previous;active?.focus();};},[]);
 return <dialog ref={ref} className={`sheet ${wide?'wide-sheet':''} ${reader?'reader-sheet':''}`} aria-label={title} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="sheet-inner">{reader&&<AmbientSky compact/>}<header className="sheet-header"><h2>{title}</h2><button className="icon-button" aria-label="关闭" onClick={onClose} autoFocus><X size={20}/></button></header>{children}</div></dialog>;
}
function FavoriteButton({id,isSaved,onToggle,compact=false}:{id:string;isSaved:boolean;onToggle:()=>void;compact?:boolean}){
 return <button data-content-id={id} className={`quiet-action ${isSaved?'saved':''} ${compact?'compact-action':''}`} aria-label={isSaved?'取消收藏':'收藏'} aria-pressed={isSaved} onClick={onToggle}><Heart size={20} fill={isSaved?'currentColor':'none'}/>{!compact&&(isSaved?'已收藏':'收藏')}</button>;
}
function Reader({article,fontSize,position,onPosition,onFontSize,onFavorite,isSaved,onFinish,finished,finishLabel}:{article:Article;fontSize:Preferences['fontSize'];position:number;onPosition:(value:number)=>void;onFontSize:(value:Preferences['fontSize'])=>void;onFavorite:()=>void;isSaved:boolean;onFinish?:()=>void;finished:boolean;finishLabel?:string}){
 const scrollRef=useRef<HTMLDivElement>(null);
 const initialPosition=useRef(position);
 useEffect(()=>{const scroll=scrollRef.current;if(scroll)requestAnimationFrame(()=>{scroll.scrollTop=initialPosition.current;});},[]);
 return <><div className="reader-tools"><div className="font-controls" aria-label="阅读字号">{(['small','medium','large'] as const).map((size,i)=><button key={size} onClick={()=>onFontSize(size)} className={fontSize===size?'active':''} aria-label={['小号字','标准字','大号字'][i]} aria-pressed={fontSize===size}><span style={{fontSize:[14,18,22][i]}}>字</span></button>)}</div><FavoriteButton id={article.id} isSaved={isSaved} onToggle={onFavorite} compact/></div><div ref={scrollRef} className={`reader-scroll font-${fontSize}`} onScroll={e=>onPosition(e.currentTarget.scrollTop)}><article className="reading-body"><p className="section-caption">{article.chapter??(article.excerpt?'作品节选':'全文')}<span className="caption-dot"/>{readingMinutes(article)} 分钟</p><h1>{article.title}</h1><p className="byline">{article.author}{article.translator&&<span>{article.translator} 译</span>}{article.year&&<span>{article.year} 年</span>}</p>{article.paragraphs.map((p,i)=><p className="prose" key={i}>{p}</p>)}<div className="article-end-mark">❧</div><p className="source-note">{article.excerpt?'节选自':'选自'}《{article.source.work||article.title}》，保留原文用字，简体显示。<a href={article.source.url} target="_blank" rel="noreferrer">查看原文 <ArrowUpRight size={13}/></a></p>{onFinish&&<button className="finish-button" onClick={onFinish}>{finished?<Check size={17}/>:<BookOpen size={17}/>} {finishLabel??(finished?'今日已阅，明天再见':'合上今天')}</button>}</article></div></>;
}

export default function Home(){
 const [today,setToday]=useState(dateKey());
 const [route,setRoute]=useState<Route>({date:dateKey(),tab:0,overlay:null});
 const library=useLibrary(today);
 const saved=library.state?.saved??EMPTY_SAVED;
 const setSaved=library.updateSaved;
 const ready=!!library.state&&!library.loading;
 const [backupText,setBackupText]=useState('');
 const backupInput=useRef<HTMLInputElement>(null);
 const [toast,setToast]=useState('');
 const [filter,setFilter]=useState<ContentKind|'all'>('all');
 const [calendarMonth,setCalendarMonth]=useState(dateKey().slice(0,7));
 const [systemDark,setSystemDark]=useState(false);
 const [online,setOnline]=useState(true);
  const routeRef=useRef(route);
 const todayRef=useRef(today);
 const touch=useRef<{x:number;y:number}|null>(null);
 const player=usePlayer();
 routeRef.current=route;
 useEffect(()=>{
  const now=dateKey();setToday(now);const r={date:now,tab:0,overlay:null};setRoute(r);window.history.replaceState({sanyu:true,...r},'');
  setOnline(navigator.onLine);
  const onPop=(e:PopStateEvent)=>{if(e.state?.sanyu)setRoute({date:e.state.date,tab:e.state.tab,overlay:e.state.overlay});};
  const network=()=>setOnline(navigator.onLine);
  const rollover=()=>{const next=dateKey(),previous=todayRef.current;if(previous===next)return;todayRef.current=next;setToday(next);if(routeRef.current.date===previous){const r={date:next,tab:0,overlay:null};routeRef.current=r;setRoute(r);window.history.replaceState({sanyu:true,...r},'');}};
  const timer=setInterval(rollover,30000);
  addEventListener('popstate',onPop);addEventListener('online',network);addEventListener('offline',network);addEventListener('focus',rollover);
  return()=>{clearInterval(timer);removeEventListener('popstate',onPop);removeEventListener('online',network);removeEventListener('offline',network);removeEventListener('focus',rollover);};
 },[]);

 useEffect(()=>{const m=matchMedia('(prefers-color-scheme: dark)');setSystemDark(m.matches);const f=()=>setSystemDark(m.matches);m.addEventListener('change',f);return()=>m.removeEventListener('change',f);},[]);
 const dark=saved.preferences.theme==='dark'||(saved.preferences.theme==='system'&&systemDark);
 useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';if(isNativeApp())void nativeRequest('appearance',{dark}).catch(()=>{});},[dark]);
 useEffect(()=>{if(!ready||!isNativeApp())return;void nativeRequest<{enabled:boolean}>('setReminder',{enabled:saved.preferences.reminder,time:saved.preferences.reminderTime}).then(result=>{if(result.enabled!==saved.preferences.reminder){setSaved(s=>({...s,preferences:{...s.preferences,reminder:result.enabled}}));setToast('未开启通知权限，提醒暂未启用。');}}).catch(e=>setToast(String(e)));},[ready,saved.preferences.reminder,saved.preferences.reminderTime]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(t);},[toast]);
 useEffect(()=>{if(ready&&!route.overlay&&library.state?.snapshots[route.date])setSaved(s=>markVisited(s,route.date,kinds[route.tab]));},[route.date,route.tab,route.overlay,ready]);
 const navigate=useCallback((patch:Partial<Route>,replace=false)=>{const next={...routeRef.current,...patch};window.history[replace?'replaceState':'pushState']({sanyu:true,...next},'');routeRef.current=next;setRoute(next);},[]);
 const open=(overlay:Overlay)=>{if(overlay==='history')setCalendarMonth(route.date.slice(0,7));navigate({overlay});};
 const close=()=>window.history.back();
 const switchTab=(tab:number)=>{if(tab>=0&&tab<3){navigate({tab,overlay:null},true);window.scrollTo({top:0});}};
 const selectEdition=(date:string,tab=0)=>{navigate({date,tab,overlay:null});window.scrollTo({top:0});};
 const setPreference=<K extends keyof Preferences>(key:K,value:Preferences[K])=>setSaved(s=>({...s,preferences:{...s.preferences,[key]:value}}));
 const history=Object.values(library.state?.snapshots??{}).sort((a,b)=>b.date.localeCompare(a.date));
 const edition=library.state?.snapshots[route.date]??history[0]??contentRepository.getEdition(route.date);
 const hasEdition=!!library.state?.snapshots[route.date];
 useEffect(()=>{if(ready&&!hasEdition&&history.length&&route.date!==history[0].date)navigate({date:history[0].date},true);},[ready,hasEdition,route.date,history[0]?.date,navigate]);
 const isSaved=(id:string)=>saved.favorites.some(f=>f.id===id);
 const setFavorite=(kind:ContentKind,wanted:boolean)=>{const id=edition[kind].id;setSaved(s=>({...s,favorites:wanted?(s.favorites.some(f=>f.id===id)?s.favorites:[{id,kind,date:route.date,savedAt:Date.now()},...s.favorites]):s.favorites.filter(f=>f.id!==id)}));setToast(wanted?'已收藏':'已取消收藏');};
 const toggleFavorite=(kind:ContentKind)=>setFavorite(kind,!isSaved(edition[kind].id));
 useModelContext(edition,saved,setFavorite,ready);
 const complete=()=>{if(!canComplete(saved,route.date))return;setSaved(s=>({...s,completed:{...s.completed,[route.date]:true}}));open('end');};
 const shareText=`${edition.quote.text}\n—— ${edition.quote.author}《${edition.quote.work}》${edition.quote.translator?` · ${edition.quote.translator}译`:""}\n\n三余 · 每天一句、一曲、一文`;
 const copyShare=async()=>{try{await navigator.clipboard.writeText(shareText);setToast('句子与出处已复制。');return true;}catch{return false;}};
 const share=async()=>{if(isNativeApp()){try{await nativeRequest('share',{text:shareText});return;}catch{}}if(navigator.share){try{await navigator.share({title:'三余 · 今日一句',text:shareText});return;}catch(e){if(e instanceof Error&&e.name==='AbortError')return;}}if(!await copyShare())open('share');};
 const currentMusic=player.track?.id===edition.music.id;
 const active=currentMusic&&isPlayingIntent(player.status);
 const currentTime=currentMusic?player.time:0;
 const duration=currentMusic&&player.duration?player.duration:edition.music.duration;
 const done=!!saved.completed[route.date];
 const allSeen=canComplete(saved,route.date);
 const playingElsewhere=player.track&&isPlayingIntent(player.status)&&(!currentMusic||route.tab!==1);

 const [year,month]=calendarMonth.split('-').map(Number);
 const monthStart=new Date(year,month-1,1);
 const monthDays=new Date(year,month,0).getDate();
 const monthOptions=[...new Set(history.map(e=>e.date.slice(0,7)))].sort();
 const currentMonthIndex=monthOptions.indexOf(calendarMonth);
 const monthLabel=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long'}).format(monthStart);
 const weekday=new Intl.DateTimeFormat('zh-CN',{weekday:'long'}).format(parseDate(route.date));
 if(!ready||!history.length)return <main className="loading-screen"><span className="wordmark">三余</span><p>{library.loading?'正在准备今天的三样。':library.error||library.state?.status||'请联网，下载第一期内容。'}</p>{!library.loading&&<button className="primary-button" onClick={()=>void library.refresh(true)}>重新连接</button>}</main>;
 return <div className={`app-background mood-${route.tab}`} style={{'--music-color':edition.music.color} as CSSProperties}>
  {route.overlay!=='reader'&&<AmbientSky/>}
  <main className="app-surface">
   <header className="topbar"><button className="date-button" onClick={()=>open('history')} aria-label="查看往期"><span>{formatDate(route.date)}</span><ChevronDown size={14}/></button><span className="wordmark" aria-label="三余">三余</span><button className="icon-button" aria-label="打开菜单" onClick={()=>open('menu')}><Menu size={21}/></button></header>
   <div className="edition-subline"><span>{weekday}</span>{edition.sample?<span>样刊</span>:route.date!==today&&<span>往期</span>}</div>
   {!library.state?.snapshots[today]&&<p className="network-note" role="status">{library.state?.status||'今天的内容尚未缓存，联网后继续。'}<button className="inline-retry" onClick={()=>void library.refresh(true)}>重试</button></p>}
   {library.error&&<p className="network-note" role="alert">{library.error}</p>}
   {!online&&<p className="network-note" role="status">当前离线，文字仍可阅读；音乐需要联网。</p>}
   <div className="page-stage" onTouchStart={e=>{const el=e.target as HTMLElement;if(el.closest('button,input,a,textarea,[data-no-swipe]'))return;touch.current={x:e.touches[0].clientX,y:e.touches[0].clientY};}} onTouchEnd={e=>{if(!touch.current)return;const dx=e.changedTouches[0].clientX-touch.current.x,dy=e.changedTouches[0].clientY-touch.current.y;touch.current=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.5)switchTab(route.tab+(dx<0?1:-1));}} onTouchCancel={()=>{touch.current=null;}}>
   {route.tab===0&&<section className="quote-page page-enter" aria-label="今日一句" key={`q-${route.date}`}><div className={`quote-block ${edition.quote.lines.length>2?'long-quote':''}`}><span className="quote-glyph" aria-hidden="true">“</span><h1>{edition.quote.lines.map((line,i)=><span key={i}>{line}</span>)}</h1><p className="quote-author">{edition.quote.author}</p><a className="quote-source" href={edition.quote.source.url} target="_blank" rel="noreferrer">《{edition.quote.work}》{edition.quote.translator&&` · ${edition.quote.translator}译`}</a></div><div className="quote-actions"><FavoriteButton id={edition.quote.id} isSaved={isSaved(edition.quote.id)} onToggle={()=>toggleFavorite('quote')}/><button className="quiet-action" onClick={share}><Share2 size={19}/>分享</button></div></section>}
   {route.tab===1&&<section className="music-page page-enter" aria-label="今日一曲" key={`m-${route.date}`}><div className="music-composition"><WhiteVinyl playing={currentMusic&&player.status==='playing'}><Artwork track={edition.music}/></WhiteVinyl><div className="music-details"><div className="music-title-row"><div><h1>{edition.music.title}</h1><a href={edition.music.source.url} target="_blank" rel="noreferrer" className="artist">{edition.music.artist}<ArrowUpRight size={12}/></a></div><FavoriteButton id={edition.music.id} isSaved={isSaved(edition.music.id)} onToggle={()=>toggleFavorite('music')} compact/></div><p className="recommendation">{edition.music.recommendation}</p><div className="player-controls" data-no-swipe><input aria-label="播放进度" type="range" min={0} max={duration} step={0.1} value={Math.min(currentTime,duration)} disabled={!currentMusic||!player.duration||player.status==='error'} onChange={e=>player.seek(+e.target.value)} style={{'--progress':`${duration?currentTime/duration*100:0}%`} as CSSProperties}/><div className="time-row"><span>{formatTime(currentTime)}</span><span>{formatTime(duration)}</span></div><div className="play-row"><span className="play-spacer"/><button className="play-button" aria-label={active?'暂停音乐':currentMusic&&player.status==='error'?'重试播放':'播放音乐'} onClick={()=>player.toggle(edition.music)}>{currentMusic&&isWaiting(player.status)?<Loader2 size={25} className="spin"/>:active?<Pause size={25} fill="currentColor"/>:<Play size={25} fill="currentColor"/>}</button><span className="play-spacer">{currentMusic&&player.status==='playing'&&<Volume2 size={18}/>}</span></div><p className="play-hint" role="status">{currentMusic?playbackHint(player.status,player.error):''}</p></div></div></div></section>}
   {route.tab===2&&<section className="article-page page-enter" aria-label="今日一文" key={`a-${route.date}`}><div className="article-preview"><div className="article-meta"><span>{edition.serial?'续读':edition.article.bookId?'小说节选':edition.article.excerpt?'作品节选':'散文'}</span><span>约 {readingMinutes(edition.article)} 分钟</span></div><h1>{edition.article.title}</h1><p className="article-author">{edition.article.author}</p><div className="article-rule"/><div className="preview-prose">{previewText(edition.article).split('\n\n').map((p,i)=><p key={i}>{p}</p>)}</div><div className="article-actions"><button className="read-more" onClick={()=>open('reader')}>展开阅读 <BookOpen size={17}/></button><FavoriteButton id={edition.article.id} isSaved={isSaved(edition.article.id)} onToggle={()=>toggleFavorite('article')} compact/></div><p className="article-attribution">选自《{edition.article.source.work}》</p></div><div className="edition-ending">{allSeen?<><span className="small-line"/><button className="finish-button" onClick={complete}>{done?<Check size={17}/>:<BookOpen size={17}/>} {done?'今日已阅，明天再见':'合上今天'}</button></>:null}</div></section>}
   </div>
   {playingElsewhere&&<div className="mini-player"><button className="mini-track" onClick={()=>{const found=history.find(e=>e.music.id===player.track?.id);if(found)selectEdition(found.date,1);}}><Disc3 size={17}/><span>{player.track?.title}</span></button><button className="icon-button" aria-label="暂停正在播放的音乐" onClick={player.pause}><Pause size={17}/></button></div>}
   <nav className="bottom-nav" aria-label="每日三样">{icons.map((Icon,i)=><button key={i} className={route.tab===i?'selected':''} aria-current={route.tab===i?'page':undefined} onClick={()=>switchTab(i)}><Icon size={19} strokeWidth={1.6}/><span>{labels[i]}</span><i/></button>)}</nav>
  </main>
  {route.overlay==='menu'&&<Modal title="三余" onClose={close}><div className="menu-links"><button onClick={()=>open('history')}><span><BookOpen size={20}/>往期内容</span><ChevronRight size={17}/></button><button aria-label="我的收藏" onClick={()=>{setFilter('all');open('favorites');}}><span><Bookmark size={20}/>我的收藏</span><span className="menu-count">{saved.favorites.length||''}<ChevronRight size={17}/></span></button><button onClick={()=>open('settings')}><span><Settings size={20}/>阅读与提醒</span><ChevronRight size={17}/></button><button onClick={()=>open('about')}><span><Info size={20}/>关于三余</span><ChevronRight size={17}/></button></div><div className="about-note"><span className="mini-brand">三余</span><p>东北林业大学</p></div></Modal>}
  {route.overlay==='about'&&<Modal title="关于三余" onClose={close}><dl className="app-info"><div><dt>版本</dt><dd>v{appVersion}</dd></div><div><dt>软件作者</dt><dd>某科学不科学</dd></div></dl><div className="menu-links about-update"><button onClick={()=>void library.refresh(true).then(result=>setToast(result?.status||(isNativeApp()?'当前内容已检查；新版内容随应用更新。':'已检查内容更新')))}><span>内容更新</span><ChevronRight size={17}/></button>{isNativeApp()&&<AudioDiagnostics track={edition.music} onResult={setToast}/>}</div></Modal>}
  {route.overlay==='history'&&<Modal title="往期" onClose={close}><div className="calendar-header"><button className="icon-button" aria-label="上个月" disabled={currentMonthIndex<=0} onClick={()=>setCalendarMonth(monthOptions[currentMonthIndex-1])}><ChevronLeft size={19}/></button><h3>{monthLabel}</h3><button className="icon-button" aria-label="下个月" disabled={currentMonthIndex>=monthOptions.length-1} onClick={()=>setCalendarMonth(monthOptions[currentMonthIndex+1])}><ChevronRight size={19}/></button></div><div className="calendar-grid"><div className="weekdays">{['一','二','三','四','五','六','日'].map(d=><span key={d}>{d}</span>)}</div><div className="calendar-days">{Array.from({length:(monthStart.getDay()+6)%7},(_,i)=><span key={`blank${i}`}/>)}{Array.from({length:monthDays},(_,i)=>{const key=`${calendarMonth}-${String(i+1).padStart(2,'0')}`;const available=history.some(e=>e.date===key);return <button key={key} disabled={!available} aria-label={`${key}${key===today?' 今天':''}`} aria-current={key===route.date?'date':undefined} className={`${key===route.date?'current':''} ${key===today?'today':''}`} onClick={()=>selectEdition(key)}><span>{i+1}</span>{available&&<i className={saved.completed[key]?'read-dot':''}/>}</button>;})}</div></div><p className="calendar-note">只记录实际打开的日子；旧版记录标为样刊。</p><button className="primary-button full" onClick={()=>selectEdition(today)}>回到今天</button></Modal>}
  {route.overlay==='favorites'&&<Modal title="我的收藏" onClose={close} wide><div className="filter-tabs" aria-label="收藏类型">{(['all',...kinds] as const).map((kind,i)=><button key={kind} className={filter===kind?'active':''} aria-pressed={filter===kind} onClick={()=>setFilter(kind)}>{['全部',...labels][i]}</button>)}</div><div className="favorites-list">{saved.favorites.filter(f=>filter==='all'||f.kind===filter).map(f=>{const e=library.state!.snapshots[f.date];if(!e)return null;const item=e[f.kind];const Icon=icons[kinds.indexOf(f.kind)];const row=<><button className="favorite-open" onClick={()=>{selectEdition(f.date,kinds.indexOf(f.kind));}}><span className="favorite-symbol">{f.kind==='music'?<Artwork track={e.music}/>:<Icon size={20}/>}</span><span className="favorite-copy"><strong>{f.kind==='quote'?e.quote.text:f.kind==='music'?e.music.title:e.article.title}</strong><span>{'author' in item?item.author:e.music.artist} <small>{formatDate(f.date)}</small></span></span></button><button className="icon-button saved" aria-label={`取消收藏${f.kind==='quote'?e.quote.text:f.kind==='music'?e.music.title:e.article.title}`} onClick={()=>setSaved(s=>({...s,favorites:s.favorites.filter(x=>x.id!==f.id)}))}><Heart size={17} fill="currentColor"/></button></>;const article=f.kind==='article'?e.article:null;const book=article?.bookId?library.state?.catalog?.books.find(b=>b.id===article.bookId):null;return book&&article?<ContinuationRow key={f.id} active={library.state?.subscription?.bookId===book.id} onToggle={async()=>{try{const enabled=await toggleSubscription(article);setToast(enabled?'已加入续读，下次使用日接着读。':'已取消续读，收藏仍保留。');}catch(error){setToast(error instanceof Error?error.message:'续读暂不可用');}}}>{row}</ContinuationRow>:<div className="favorite-row" key={f.id}>{row}</div>;})}{saved.favorites.filter(f=>filter==='all'||f.kind===filter).length===0&&<div className="empty-state"><Bookmark size={30} strokeWidth={1}/><h3>暂无收藏</h3><p>喜欢的内容，点心形收藏。</p></div>}</div><p className="local-note">{isNativeApp()?'收藏保存在这台设备。':'收藏保存在当前浏览器。'}</p></Modal>}
  {route.overlay==='settings'&&<Modal title="阅读与提醒" onClose={close}><section className="settings-section"><h3>页面外观</h3><div className="segmented">{(['system','light','dark'] as const).map((theme,i)=><button key={theme} className={saved.preferences.theme===theme?'active':''} aria-pressed={saved.preferences.theme===theme} onClick={()=>setPreference('theme',theme)}>{i===1?<Sun size={16}/>:i===2?<Moon size={16}/>:null}{['跟随系统','浅色','深色'][i]}</button>)}</div></section><section className="settings-section"><div className="setting-row"><div><h3>个性化推荐</h3><p>收藏渐多后，每七期最多三期更合心意。</p></div><button className={`switch ${saved.preferences.personalized!==false?'on':''}`} role="switch" aria-checked={saved.preferences.personalized!==false} aria-label="个性化推荐" onClick={()=>setPreference('personalized',saved.preferences.personalized===false)}><i/></button></div></section><section className="settings-section"><h3>阅读字号</h3><div className="segmented">{(['small','medium','large'] as const).map((size,i)=><button key={size} className={saved.preferences.fontSize===size?'active':''} aria-pressed={saved.preferences.fontSize===size} onClick={()=>setPreference('fontSize',size)}>{['小号','标准','大号'][i]}</button>)}</div></section><section className="settings-section"><div className="setting-row"><div><h3>每日提醒</h3><p>一天一次，在你喜欢的时间。</p></div><button className={`switch ${saved.preferences.reminder?'on':''}`} role="switch" aria-checked={saved.preferences.reminder} aria-label="每日提醒" onClick={()=>setPreference('reminder',!saved.preferences.reminder)}><i/></button></div><label className="time-setting">提醒时间<input aria-label="提醒时间" type="time" disabled={!saved.preferences.reminder} value={saved.preferences.reminderTime} onChange={e=>{if(e.target.value)setPreference('reminderTime',e.target.value);}}/></label><p className="prototype-note">{isNativeApp()?'需允许通知；系统省电策略可能使提醒稍晚送达。':'这里仅保存提醒偏好，原型不会发送系统通知。'}</p></section><section className="settings-section"><h3>记录备份</h3><div className="backup-actions"><button className="quiet-action" onClick={()=>void exportBackup().catch(e=>setToast(String(e)))}>导出备份</button><button className="quiet-action" onClick={()=>backupInput.current?.click()}>恢复备份</button></div><input ref={backupInput} type="file" accept="application/json,.json" hidden onChange={async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;try{if(f.size>32*1024*1024)throw new Error('备份文件过大');const text=await f.text();parseBackup(text);setBackupText(text);open('restore');}catch{setToast('备份格式不正确，现有记录未改变。');}}}/></section><p className="local-note">{isNativeApp()?'记录保存在这台设备，卸载或清除应用数据会删除记录。':'设置与阅读记录保存在当前浏览器，清除站点数据会删除记录。'}</p></Modal>}
  {route.overlay==='reader'&&<Modal title="一文" onClose={close} reader><Reader article={edition.article} fontSize={saved.preferences.fontSize} position={saved.positions[edition.article.id]||0} onPosition={value=>setSaved(s=>({...s,positions:{...s.positions,[edition.article.id]:value}}))} onFontSize={size=>setPreference('fontSize',size)} onFavorite={()=>toggleFavorite('article')} isSaved={isSaved(edition.article.id)} onFinish={edition.article.bookId?()=>{void finishArticle(route.date).then(()=>{if(allSeen)complete();else setToast('这一段读完了，下次接着读。');}).catch(e=>setToast(String(e)));}:allSeen?complete:undefined} finishLabel={edition.article.bookId&&!allSeen?(library.state?.finishedArticles[edition.article.id]?'这一段已读完':'读完这一段'):undefined} finished={done}/>{player.track&&isPlayingIntent(player.status)&&<div className="reader-audio"><Volume2 size={15}/><span>{player.track.title}</span><button className="icon-button" aria-label="暂停正在播放的音乐" onClick={player.pause}><Pause size={17}/></button></div>}</Modal>}
  {route.overlay==='end'&&<Modal title={route.date===today?'今日已阅':'这一期，已阅'} onClose={close}><div className="end-page"><div className="end-emblem"><Feather size={38} strokeWidth={1}/></div><p className="end-date">{formatDate(route.date)}</p><h1>今天就到这里。<br/>明天，再见。</h1><div className="end-icons"><Feather size={17}/><Disc3 size={17}/><BookOpen size={17}/></div><button className="quiet-action" onClick={close}><RotateCcw size={15}/>返回重读</button></div></Modal>}
  {route.overlay==='restore'&&<Modal title="恢复备份" onClose={close}><p className="sheet-subtitle">这将替换本机的收藏、往期和阅读进度。请先导出当前记录以便恢复。</p><button className="quiet-action" onClick={()=>void exportBackup().catch(e=>setToast(String(e)))}>导出当前记录</button><button className="primary-button full" onClick={()=>void restoreBackup(backupText).then(()=>{setBackupText('');close();setToast('备份已恢复');}).catch(()=>setToast('恢复失败，现有记录未改变。'))}>确认恢复</button></Modal>}
  {route.overlay==='share'&&<Modal title="分享一句" onClose={close}><p className="sheet-subtitle">长按下方文字，即可选择并复制。</p><textarea className="share-text" readOnly value={shareText} onFocus={e=>e.target.select()} aria-label="分享文字"/><button className="primary-button full" onClick={async()=>{if(!await copyShare())setToast('请长按文字，使用系统的复制操作。');}}>复制文字</button></Modal>}
  {toast&&<div className="toast" role="status"><Check size={16}/>{toast}</div>}
 </div>;
}
