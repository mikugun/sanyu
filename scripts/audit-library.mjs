import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const sha=s=>createHash('sha256').update(s).digest('hex');
const manifest=await read('public/library/manifest.json'),indexText=await readFile('public/library/'+manifest.index,'utf8'),catalog=JSON.parse(indexText);
const errors=[],warnings=[],sizes=[];
if(sha(indexText)!==manifest.sha256||catalog.version!==manifest.version)errors.push('Manifest/index mismatch');
const entries=[...catalog.entries,...catalog.books.flatMap(b=>b.segments)],objects=new Map();
for(const e of entries){
 const text=await readFile('public/library/'+e.url,'utf8'),item=JSON.parse(text);objects.set(e.id,item);
 if(sha(text)!==e.sha256||Buffer.byteLength(text)!==e.bytes||item.id!==e.id)errors.push('Invalid object: '+e.id);
 if(e.kind==='article')sizes.push({id:e.id,characters:item.paragraphs.join('').length});
 if(item.translator===undefined&&['泰戈尔','拉宾德拉纳特·泰戈尔'].includes(item.author))errors.push('Missing translator: '+e.id);
}
const identities=new Set();for(const e of catalog.entries){if(identities.has(e.canonicalId))errors.push('Duplicate recommendation: '+e.id);identities.add(e.canonicalId);}
for(const b of catalog.books){for(let i=0;i<b.segments.length;i++){const item=objects.get(b.segments[i].id);if(item.bookId!==b.id||item.nextId!==b.segments[i+1]?.id)errors.push('Broken continuation: '+item.id);if(!item.source.url.includes('oldid='))errors.push('Unpinned book source: '+item.id);}}
const playback=await read('artifacts/library-music-playback.json'),legacy=await read('artifacts/music-verification.json');
let domestic={rows:[]};try{domestic=await read('artifacts/domestic-native-playback.json');}catch{}
for(const e of catalog.entries.filter(e=>e.kind==='music')){const item=objects.get(e.id);const proof=item.provider==='audius'?[...playback.tracks,...legacy.tracks].some(t=>t.trackId===item.trackId&&t.start&&t.pause&&t.seek&&!t.error):domestic.rows.some(t=>t.id===item.id&&t.start&&t.pause&&t.seek&&t.resume&&!t.error);if(!proof)errors.push('Missing audio verification: '+e.id);}
warnings.push('Domestic candidates passed local native playback only. Mainland phone results and stable-source acceptance are pending.');
const counts=catalog.counts,targets={quote:1000,music:400,article:1000,books:40};
const shortfall=Object.fromEntries(Object.entries(targets).map(([k,v])=>[k,Math.max(0,v-counts[k])]));
const genres={};for(const e of catalog.entries.filter(e=>e.kind==='music'))genres[e.genre]=(genres[e.genre]??0)+1;
warnings.push('Music selection has metadata/source review and technical playback evidence; 400 editor-reviewed complete songs have not been reached.');
warnings.push('The publication is not a two-year library. Foreign novels and wider prose forms are still missing.');
const report={auditedAt:new Date().toISOString(),version:catalog.version,structurePassed:errors.length===0,counts,targets,shortfall,genres,nonClassicalQuotes:catalog.entries.filter(e=>e.kind==='quote'&&e.genre!=='古诗词').length,bookSegments:catalog.books.reduce((n,b)=>n+b.segments.length,0),paragraphBoundaryExceptions:sizes.filter(s=>s.characters>1600),editorialCapacityPassed:catalog.qualified,errors,warnings};
await writeFile('artifacts/publication-audit.json',JSON.stringify(report,null,2));console.log(JSON.stringify({structurePassed:report.structurePassed,shortfall,errors}));
if(errors.length||process.argv.includes('--acceptance')&&!catalog.qualified)process.exitCode=1;
