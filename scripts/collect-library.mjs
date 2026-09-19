// Fetch source material into a review inbox. Nothing fetched here is published automatically.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const root='content/review';await mkdir(root,{recursive:true});
const clean=s=>s.replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi,'').replace(/<[^>]*>/g,'').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/[\u200b\uFEFF]/g,'').trim();
async function wiki(title){
 const file=`${root}/wiki-${hash(title).slice(0,16)}.json`;let cached;try{cached=JSON.parse(await readFile(file,'utf8'));if(cached.parserVersion===2)return cached;}catch{}
 const query=new URLSearchParams({action:'parse',...(cached?.revid?{oldid:String(cached.revid)}:{page:title}),prop:'text|revid|links',format:'json',variant:'zh-hans',redirects:'1'});
 const r=await fetch(`https://zh.wikisource.org/w/api.php?${query}`,{signal:AbortSignal.timeout(20000)});
 if(r.status===429){const delay=Math.min(60,Math.max(15,Number(r.headers.get('retry-after'))||30));console.log(`Source rate limit; pausing ${delay}s`);await new Promise(r=>setTimeout(r,delay*1000));throw new Error('HTTP 429; deferred for next collection run');}
 if(!r.ok)throw new Error(`HTTP ${r.status}`);const j=await r.json();if(!j.parse)throw new Error(j.error?.code??'No source');
 const html=j.parse.text['*'].replace(/<table\b[\s\S]*?<\/table>/gi,'').replace(/<style\b[\s\S]*?<\/style>/gi,'');
 const paragraphs=[...html.matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/g)].map(m=>clean(m[1])).filter(s=>s.length>0&&!/版權|版权|本作品|这部作品|這部作品|Public domain|此作品|本页面|維基文庫|维基文库|收录于Unicode/.test(s));
 const ordered=[...j.parse.text['*'].matchAll(/href="\/(?:wiki|zh-hans)\/([^"#]+)"/g)].map(m=>decodeURIComponent(m[1]).replaceAll('_',' '));
 const data={parserVersion:2,title:j.parse.title,revid:j.parse.revid,paragraphs,links:[...new Set(ordered)],source:{label:'维基文库',url:`https://zh.wikisource.org/w/index.php?oldid=${j.parse.revid}`,work:j.parse.title}};
 await writeFile(file,JSON.stringify(data,null,2));return data;
}
const specs=[
 ['故鄉','鲁迅','1921'],['阿Q正傳','鲁迅','1921'],['孔乙己','鲁迅','1919'],['藥','鲁迅','1919'],['明天','鲁迅','1920'],['一件小事','鲁迅','1920'],['風波','鲁迅','1920'],['社戲','鲁迅','1922'],['祝福','鲁迅','1924'],['在酒樓上','鲁迅','1924'],['孤獨者','鲁迅','1925'],['傷逝','鲁迅','1925'],['離婚 (魯迅)','鲁迅','1925'],
 ['沉淪','郁达夫','1921'],['故都的秋','郁达夫','1934'],['春風沉醉的晚上','郁达夫','1923'],['遲桂花','郁达夫','1932'],['薄奠','郁达夫','1924'],['銀灰色的死','郁达夫','1921'],
 ['老張的哲學','老舍','1926'],['趙子曰','老舍','1927'],['二馬','老舍','1929'],['貓城記','老舍','1932'],['離婚 (老舍)','老舍','1933'],['牛天賜傳','老舍','1934'],['駱駝祥子','老舍','1936'],
 ['子夜','茅盾','1933'],['林家鋪子','茅盾','1932'],['春蠶','茅盾','1932'],['秋收','茅盾','1933'],['殘冬','茅盾','1933'],
 ['綴網勞蛛','许地山','1922'],['商人婦','许地山','1921'],['命命鳥','许地山','1921'],['落花生','许地山','1922'],
 ['倪煥之','叶圣陶','1928'],['稻草人','叶圣陶','1922'],['小約翰 (魯迅譯)','弗雷德里克·凡·伊登','1928','鲁迅'],['愛羅先珂童話集','瓦西里·爱罗先珂','1922','鲁迅'],['幸福的王子','奥斯卡·王尔德','',''],
 ['海燕 (鄭振鐸)','郑振铎','1932'],['匆匆','朱自清','1922'],['背影','朱自清','1925'],['春 (朱自清)','朱自清','1933'],['荷塘月色','朱自清','1927'],['槳聲燈影裏的秦淮河','朱自清','1923'],['我所知道的康橋','徐志摩','1926'],['海上','徐志摩','1926'],
];
specs.push(['飛鳥集','拉宾德拉纳特·泰戈尔','1922','郑振铎']);
let books=[];try{books=JSON.parse(await readFile(`${root}/books.json`,'utf8'));}catch{}
const failures=[];
const only=process.argv.find(a=>a.startsWith('--only='))?.slice(7).split(',');
if(process.argv.includes('--text')){
 for(const [title,author,year,translator] of specs.filter(s=>!only||only.includes(s[0]))){try{
  const first=await wiki(title);let chapters=[];
  const links=first.links.filter(l=>l.startsWith(first.title+'/'));
  if(links.length<2&&first.paragraphs.join('').length>=800)chapters=[first];
  else {for(const link of links){const chapter=await wiki(link);if(chapter.paragraphs.join('').length>200)chapters.push(chapter);await new Promise(r=>setTimeout(r,6500));}}
  if(!chapters.length)throw new Error('No continuous text found');
  const segments=[];
  for(const chapter of chapters){let paras=[],length=0;const flush=()=>{if(paras.length){segments.push({chapter:chapter.title,paragraphs:paras,source:chapter.source});paras=[];length=0;}};
   for(const p of chapter.paragraphs){if(length>=800&&length+p.length>1600)flush();paras.push(p);length+=p.length;if(length>=1600)flush();}flush();
  }
  const book={id:`book-${hash(first.title).slice(0,12)}`,title:first.title,author,year,translator,source:first.source,segments,parserVersion:2,reviewStatus:'pending',notes:'Source fetched; authorship, completeness, readability and independent excerpts still require editorial review.'};
  books=books.filter(b=>b.id!==book.id);books.push(book);await writeFile(`${root}/books.json`,JSON.stringify(books,null,2));
  console.log(`${title}: ${chapters.length} chapters, ${segments.length} segments`);
 }catch(e){failures.push({title,error:e.message});console.log(`${title}: ${e.message}`);if(e.message.includes('429'))break;}await new Promise(r=>setTimeout(r,5000));}
 await writeFile(`${root}/books.json`,JSON.stringify(books,null,2));await writeFile(`${root}/text-failures.json`,JSON.stringify(failures,null,2));
}
if(process.argv.includes('--music')){
 const tracks=new Map();
 for(const genre of ['Pop','Classical','Rock','Folk','Jazz','Electronic','Soundtrack','World']){
  for(const offset of [0,100]){try{
   const params=new URLSearchParams({genre,limit:'100',offset:String(offset),app_name:'SanyuPrototype'});
   const response=await fetch(`https://api.audius.co/v1/tracks/search?${params}`,{signal:AbortSignal.timeout(25000)});if(!response.ok)throw new Error(`HTTP ${response.status}`);const {data}=await response.json();
   for(const t of data??[]){if(!t.is_streamable||t.is_stream_gated||t.duration<90||t.duration>900||/preview|snippet|teaser|podcast|episode|mashup|hour|mix\s*\d|dj set|bootleg/i.test(t.title))continue;
    tracks.set(t.id,{id:`audius-${t.id}`,provider:'audius',trackId:t.id,title:t.title.trim(),artist:t.user.name,duration:t.duration,artwork:t.artwork?.['480x480']??'',artworkMirrors:t.artwork?.mirrors??[],recommendation:'留一点时间，听完这一首。',color:'#e3e7e1',source:{label:'Audius',url:`https://audius.co${t.permalink}`},genre:t.genre,reviewStatus:'pending',tags:[t.genre,...(t.tags??'').split(',').filter(Boolean).slice(0,3)],description:t.description??''});
   }
  }catch(e){console.log(genre,e.message);}}
  console.log(`${genre}: ${tracks.size} total candidates`);
 }
 await writeFile(`${root}/music.json`,JSON.stringify([...tracks.values()],null,2));
}
