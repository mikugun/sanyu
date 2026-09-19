// Build a local, immutable publication directory. This does not upload anything.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const hash=s=>createHash('sha256').update(s).digest('hex');
const normalized=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const quotes=await read('content/quotes.json'),music=await read('content/music.json'),articles=await read('content/articles.json');
const sourceBooks=await read('content/review/books.json');
const approvedTitles=new Set(['故鄉','孔乙己','藥','明天','一件小事','風波','社戲','祝福','在酒樓上','春風沉醉的晚上']);
const annotations=/^据《中华人民共和国|^鲁迅《|^《鲁迅全集》由/;
const books=[];const bodies=[];const independent=[];
for(const b of sourceBooks.filter(b=>approvedTitles.has(b.title))){
 if(b.parserVersion!==2)throw new Error(`Source paragraphs need rechecking: ${b.title}`);
 const paragraphs=b.segments.flatMap(s=>s.paragraphs).filter(p=>!annotations.test(p));
 const segments=[];let ps=[],size=0;
 const flush=()=>{if(ps.length){segments.push(ps);ps=[];size=0;}};
 for(const p of paragraphs){if(size>=800&&size+p.length>1600)flush();ps.push(p);size+=p.length;}flush();
 // Do not make a date/signature into an extra day's reading.
 if(segments.length>1&&segments.at(-1).join('').length<300)segments[segments.length-2].push(...segments.pop());
 const bookId=`${b.id}-${hash(JSON.stringify(paragraphs)).slice(0,8)}`;
 const ids=segments.map((_,i)=>`${bookId}-segment-${i}`);
 const items=segments.map((p,i)=>({id:ids[i],title:b.title,author:b.author,year:b.year,paragraphs:p,excerpt:segments.length>1,recommendation:'从这一页，走进一个故事。',source:b.source,bookId,segment:i,chapter:segments.length>1?`${b.title} · 第 ${i+1} 段`:b.title,...(ids[i+1]?{nextId:ids[i+1]}:{})}));
 books.push({id:bookId,title:b.title,author:b.author,segmentIds:ids});bodies.push(...items);independent.push(items[0]);
}
const river=sourceBooks.find(b=>b.title==='槳聲燈影裏的秦淮河'&&b.parserVersion===2);
if(river){const paragraphs=river.segments.flatMap(s=>s.paragraphs).slice(0,2);independent.push({id:`article-qinhuai-${hash(JSON.stringify(paragraphs)).slice(0,8)}`,title:'桨声灯影里的秦淮河',author:river.author,year:river.year,paragraphs,excerpt:true,recommendation:'随一只小船，看一河灯影。',source:river.source});}
const extraQuotes=[
 ['我所知道的康橋','你要发见你自己的真，你得给你自己一个单独的机会。'],
 ['我所知道的康橋','我们都是太匆忙，太没有单独的机会。'],
 ['槳聲燈影裏的秦淮河','只愁梦太多了，这些大小船儿如何载得起呀？'],
 ['荷塘月色','我爱热闹，也爱冷静；爱群居，也爱独处。'],
 ['荷塘月色','像今晚上，一个人在这苍茫的月下，什么都可以想，什么都可以不想，便觉是个自由的人。'],
 ['荷塘月色','月光如流水一般，静静地泻在这一片叶子和花上。'],
 ['荷塘月色','酣眠固不可少，小睡也别有风味的。'],
 ['匆匆','燕子去了，有再来的时候；杨柳枯了，有再青的时候；桃花谢了，有再开的时候。'],
 ['匆匆','过去的日子如轻烟，被微风吹散了，如薄雾，被初阳蒸融了；我留着些什么痕迹呢？'],
 ['匆匆','但不能平的，为什么偏要白白走这一遭啊？'],
 ['春','盼望着，盼望着，东风来了，春天的脚步近了。'],
 ['春','一切都像刚睡醒的样子，欣欣然张开了眼。'],
 ['春','刚起头儿，有的是工夫，有的是希望。'],
 ['好的故事','我真爱这一篇好的故事，趁碎影还在，我要追回他，完成他，留下他。'],
 ['故鄉','希望是本无所谓有，无所谓无的。这正如地上的路，其实地上本没有路；走的人多了，也便成了路。'],
 ['社戲','真的，一直到现在，我实在再没有吃到那夜似的好豆，——也不再看到那夜似的好戏了。'],
 ['一件小事','独有这一件小事，却总是浮在我眼前，有时反更分明，教我惭愧，催我自新，并且增长我的勇气和希望。'],
 ['在酒樓上','我独自向著自己的旅馆走，寒风和雪片扑在脸上，倒觉得很爽快。'],
];
for(const [title,text] of extraQuotes){
 const source=articles.find(a=>a.title===title)??sourceBooks.find(b=>b.title===title);
 const paragraphs=source.paragraphs??source.segments.flatMap(s=>s.paragraphs);
 if(!paragraphs.join('').includes(text))throw new Error(`Quote does not match source: ${title}`);
 // Long quotations wrap naturally; do not manufacture text or insert forced punctuation.
 const lines=text.match(/[^，；。！？]+[，；。！？]?/g)??[text];
 quotes.push({id:`quote-${hash(text).slice(0,14)}`,text,lines,author:source.author,work:title,source:source.source});
}
// This source is incomplete as a book. Only these individually checked poems are used.
try{
 const birds=await read('content/review/stray-birds-source.json');
 const chosen=new Set([1,2,3,4,6,9,10,12,13,16,18,20,21,22,23,24,25]);
 const sections=birds.text['*'].split(/<h2\b[^>]*>/).slice(1);
 for(const section of sections){
  const number=Number(section.slice(0,section.indexOf('</h2>')).replace(/<[^>]*>/g,'').normalize('NFKC'));if(!chosen.has(number))continue;
  const poem=section.match(/<div class="poem">([\s\S]*?)<\/div>/)?.[1]??section.match(/<p>([\s\S]*?)<\/p>/)?.[1];if(!poem)throw new Error('Missing translated poem');
  const lines=poem.split(/<br\s*\/?>/).map(s=>s.replace(/<[^>]*>/g,'').trim()).filter(s=>/[\u4e00-\u9fff]/.test(s));
  quotes.push({id:`quote-stray-birds-${number}`,text:lines.join(''),lines,author:'泰戈尔',translator:'郑振铎',work:`飞鸟集 · ${number}`,source:{label:'维基文库',url:`https://zh.wikisource.org/w/index.php?oldid=${birds.revid}`,work:'飞鸟集'}});
 }
}catch(e){if(e.code!=='ENOENT')throw e;}
// Additional editorial decisions are explicit IDs, separate from technical playback reports.
let decisions={musicIds:[]};try{decisions=await read('content/review/approved.json');}catch{}
const candidates=await read('content/review/music.json');let playback={tracks:[]};try{playback=await read('artifacts/library-music-playback.json');}catch{}
for(const id of decisions.musicIds){const t=candidates.find(t=>t.id===id),verified=playback.tracks.find(t=>t.id===id&&t.start&&t.pause&&t.seek&&!t.error);if(!t||!verified)throw new Error(`Approved track lacks playback evidence: ${id}`);
 const {description,reviewStatus,tags,...clean}=t;
 if(['College Music','Radio Juicy'].includes(t.artist)&&t.title.includes(' - ')){const [artist,...title]=t.title.split(' - ');clean.artist=artist;clean.title=title.join(' - ');}
 clean.recommendation=({Classical:'让琴声把这一刻放慢。',Rock:'给平静的日常，一点自由的回响。',Jazz:'不赶时间，听旋律慢慢展开。',Folk:'一把吉他，也能说很多话。',Electronic:'闭一会儿眼，听声音流动。',Pop:'把今天的一小段时间，交给这首歌。',Soundtrack:'像一幕没有对白的电影。',World:'听见另一种文化里的节奏与呼吸。'})[t.genre];music.push(clean);}
const entries=[];const files=new Map();
function itemEntry(item,kind){
 const text=JSON.stringify(item),sha256=hash(text),url=`objects/${sha256}.json`;files.set(url,text);
 const creator=kind==='music'?item.artist:item.author;
 const work=kind==='quote'?item.work:kind==='music'?item.title:item.source.work??item.title;
 const canonical=kind==='music'?`${item.title.replace(/\([^)]*(?:remaster|radio edit|official)[^)]*\)|\[[^\]]*\]/gi,'')}`:kind==='quote'?item.text:item.paragraphs.join('');
 const genre=kind==='quote'?(item.id.length<10?'古诗词':'现代文学'):kind==='music'?(item.genre??'器乐'):(item.bookId?'小说':'散文');
 return {id:item.id,kind,canonicalId:`${kind}:${hash(normalized(canonical)).slice(0,24)}`,workId:`work:${hash(normalized(creator+'|'+work)).slice(0,20)}`,creator,title:kind==='quote'?item.text:item.title,tags:[genre,creator],genre,url,sha256,bytes:Buffer.byteLength(text),...(item.bookId?{bookId:item.bookId}:{})};
}
const seen=new Set();for(const [kind,items] of [['quote',quotes],['music',music],['article',[...articles,...independent]]])for(const item of items){const e=itemEntry(item,kind);if(seen.has(e.canonicalId))continue;seen.add(e.canonicalId);entries.push(e);}
const bookEntries=books.map(b=>({id:b.id,title:b.title,author:b.author,segments:b.segmentIds.map(id=>itemEntry(bodies.find(a=>a.id===id),'article'))}));
const counts={quote:entries.filter(e=>e.kind==='quote').length,music:entries.filter(e=>e.kind==='music').length,article:entries.filter(e=>e.kind==='article').length,books:books.length};
const version=hash(JSON.stringify({entries,bookEntries})).slice(0,16);
const catalog={schema:2,version,entries,books:bookEntries,qualified:counts.quote>=1000&&counts.music>=400&&counts.article>=1000&&counts.books>=40&&decisions.capacityReviewed===true,counts};
const indexText=JSON.stringify(catalog),index=`indexes/${version}.json`;
await mkdir('public/library/objects',{recursive:true});await mkdir('public/library/indexes',{recursive:true});
for(const [url,text] of files)await writeFile(`public/library/${url}`,text);
await writeFile(`public/library/${index}`,indexText);
await writeFile('public/library/manifest.json',JSON.stringify({schema:2,version,index,sha256:hash(indexText)}));
await writeFile('artifacts/content-quality.json',JSON.stringify({generatedAt:new Date().toISOString(),version,published:counts,targets:{quote:1000,music:400,article:1000,books:40},qualified:catalog.qualified,candidates:{books:sourceBooks.length,music:candidates.length},notes:['Only source-matched, selected quotations and the opening passages of reviewed stories enter the daily pool.','Automatically divided later story segments are for ordered continuation only, not counted as independently reviewed daily excerpts.','Foreign literature, network quotations and broader authorship still need source and editorial review.','Playback checks prove technical availability at test time, not permanent availability.']},null,2));
console.log(JSON.stringify({version,counts,qualified:catalog.qualified}));
