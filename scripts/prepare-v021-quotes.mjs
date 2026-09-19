import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const out=[],audit=[],hash=s=>createHash('sha256').update(s).digest('hex');
function add(text,author,work,source,genre,translator){const item={id:'quote-'+hash(text).slice(0,14),text,lines:text.match(/[^，；。！？]+[，；。！？]?/g)??[text],author,work,source,...(translator?{translator}:{})};out.push({...item,genre});audit.push({id:item.id,work,author,genre,source:source.url,sourceMatched:true});}
const birds=await read('content/review/stray-birds-source.json');
const chosen=new Set([5,7,8,14,15,19,26,27,28,29,30,31,32,33,34,35,36,37,39,40,41,42,43,44,45,47,48,50,53,54]);
for(const section of birds.text['*'].split(/<h2\b[^>]*>/).slice(1)){
 const number=Number(section.slice(0,section.indexOf('</h2>')).replace(/<[^>]*>/g,'').normalize('NFKC'));if(!chosen.has(number))continue;
 const poem=section.match(/<div class="poem">([\s\S]*?)<\/div>/)?.[1]??section.match(/<p>([\s\S]*?)<\/p>/)?.[1];if(!poem)throw Error('Missing poem');
 const lines=poem.split(/<br\s*\/?>/).map(s=>s.replace(/<[^>]*>/g,'').trim()).filter(s=>/[\u4e00-\u9fff]/.test(s));
 add(lines.join(''),'泰戈尔',`飞鸟集 · ${number}`,{label:'维基文库',url:`https://zh.wikisource.org/w/index.php?oldid=${birds.revid}`,work:'飞鸟集'},'外国文学','郑振铎');
}
const books=await read('content/review/books.json'),articles=await read('content/articles.json');
const prose=[
 ['我所知道的康橋','在康河边上过一个黄昏是一服灵魂的补剂。'],
 ['我所知道的康橋','从大自然，我们取得我们的生命；从大自然，我们应分取得我们继续的资养。'],
 ['我所知道的康橋','有健康是永远接近自然的人们。'],
 ['荷塘月色','这是独处的妙处，我且受用这无边的荷香月色好了。'],
 ['荷塘月色','微风过处，送来缕缕清清香，仿佛远处高楼上渺茫的歌声似的。'],
 ['春','傍晚时候，上灯了，一点点黄晕的光，烘托出一片安静而和平的夜。'],
 ['春','风轻悄悄的，草软绵绵的。'],
 ['绿','我的心随潭水的绿而摇荡。'],
 ['槳聲燈影裏的秦淮河','但灯光究竟夺不了那边的月色；灯光是浑的，月色是清的。'],
 ['槳聲燈影裏的秦淮河','在每一只船从那边过去时，我们能画出它的轻轻的影和曲曲的波，在我们的心上；这显著是空，且显著是静了。'],
];
for(const [title,text] of prose){const b=articles.find(b=>b.title===title)??books.find(b=>b.title===title);const full=(b.paragraphs??b.segments.flatMap(s=>s.paragraphs)).join('');if(!full.includes(text))throw Error('Source mismatch '+title);add(text,b.author,title,b.source,'现代文学');}
const tang=await read('content/review/upstream/tang300.json');
// Explicit source/display pairs: only traditional-to-simplified character forms change.
const selections=[
 ['輞川集 竹里館',1,'深林人不知，明月来相照。','王维','竹里馆'],
 ['山居秋暝',1,'明月松间照，清泉石上流。','王维','山居秋暝'],
 ['望月懷遠',0,'海上生明月，天涯共此时。','张九龄','望月怀远'],
 ['次北固山下',1,'潮平两岸阔，风正一帆悬。','王湾','次北固山下'],
 ['登鸛雀樓',1,'欲穷千里目，更上一层楼。','王之涣','登鹳雀楼'],
 ['江雪',1,'孤舟蓑笠翁，独钓寒江雪。','柳宗元','江雪'],
 ['輞川集 鹿柴',1,'返景入深林，复照青苔上。','王维','鹿柴'],
 ['相思',1,'愿君多采撷，此物最相思。','王维','相思'],
 ['行路難三首 一',5,'长风破浪会有时，直挂云帆济沧海。','李白','行路难 · 其一'],
 ['終南別業',3,'偶然值林叟，谈笑无还期。','王维','终南别业'],
];
const url='https://github.com/chinese-poetry/chinese-poetry/blob/b8594f81a89752241442f2ce267d6f66f96704ee/'+encodeURI('全唐诗/唐诗三百首.json');
for(const [title,index,text,author,work] of selections){const p=tang.find(p=>p.title===title);if(!p?.paragraphs[index])throw Error('Missing source');add(text,author,work,{label:'全唐诗 · 固定版本',url,work},'古诗词');audit.at(-1).originalText=p.paragraphs[index];audit.at(-1).displayText=text;}
const catalog=await read('public/library/indexes/433e240e8c0131c2.json');
const old=await Promise.all(catalog.entries.filter(e=>e.kind==='quote').map(e=>read('public/library/'+e.url)));
const norm=s=>s.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,'');const seen=new Set(old.map(q=>norm(q.text)));
for(const q of out){if(seen.has(norm(q.text)))throw Error('Duplicate '+q.id);seen.add(norm(q.text));}
if(out.length!==50)throw Error('Expected 50 reviewed quotes');
await writeFile('content/review/v021-quotes.json',JSON.stringify(out,null,2));
await writeFile('artifacts/v021-quote-audit.json',JSON.stringify({createdAt:new Date().toISOString(),added:out.length,nonClassical:40,notes:['Stray Birds entries 11 and 17 excluded for uncertain glyphs in source.','No anonymous Internet sayings attributed to famous authors.','Hitokoto is a discovery reference only; these quotations use traceable original literary texts.'],rows:audit},null,2));console.log('50 source-checked additions, 40 non-classical');
