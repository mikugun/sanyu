import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
const quotes=JSON.parse(await readFile('content/quotes.json','utf8'));
const articles=JSON.parse(await readFile('content/articles.json','utf8'));
const normalize=s=>s.replace(/<style[\s\S]*?<\/style>/g,'').replace(/<[^>]*>/g,'').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replaceAll('原字未收录于Unicode，结构：⿰亻𧰼','').replaceAll('原字未收录于Unicode，异体字字典编码：A02964-015，结构：⿱穴⿴囗夕','').replace(/[\s\u200b\uFEFF，。？！、]/g,'');
const results=[];
for(const item of [...quotes,...articles]){
 const oldid=new URL(item.source.url).searchParams.get('oldid');
 await delay(2000);
 const response=await fetch('https://zh.wikisource.org/w/api.php?'+new URLSearchParams({action:'parse',oldid,prop:'text',variant:'zh-hans',format:'json'}),{signal:AbortSignal.timeout(20000)});
 if(!response.ok){results.push({id:item.id,verified:false,status:response.status,reason:'Source temporarily unavailable; content was not modified.'});console.error(`Source temporarily unavailable: HTTP ${response.status}`);break;}
 const source=await response.json();if(!source.parse)throw new Error(`Missing source ${oldid}`);
 const text=normalize(source.parse.text['*']);
 const parts=item.lines||item.paragraphs;
 const verified=parts.every(p=>text.includes(normalize(p)));
 results.push({id:item.id,title:item.work||item.title,source:item.source.url,verified});
 console.log(`${item.id}: ${verified?'verified':'mismatch'}`);
 if(!verified)console.error('Source mismatch:',item.id,parts.filter(p=>!text.includes(normalize(p))).map(p=>p.slice(0,40)));
}
await writeFile('artifacts/source-verification.json',JSON.stringify({verifiedAt:new Date().toISOString(),results},null,2));
console.log(`${results.filter(r=>r.verified).length}/${results.length} source passages verified.`);
if(results.length!==14||results.some(r=>!r.verified))process.exitCode=1;
