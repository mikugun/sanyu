// Local immutable release staging. No external deployment.
import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const read=async p=>JSON.parse(await readFile(p,'utf8')),hash=s=>createHash('sha256').update(s).digest('hex');
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const pending=process.argv.includes('--pending-mainland');if(!pending)throw Error('Mainland reports must be reviewed before a verified publication. Use --pending-mainland only for a clearly labelled test build.');
const base=await read('public/library/indexes/433e240e8c0131c2.json');
const quotes=await read('content/review/v021-quotes.json'),tracks=await read('content/diagnostic-tracks.json'),proof=await read('artifacts/domestic-native-playback.json'),curation=await read('content/review/domestic-curation.json');
for(const t of tracks){const p=proof.rows.find(p=>p.id===t.id);if(!curation.acceptedIds.includes(t.id)||!p?.start||!p.pause||!p.seek||!p.resume||p.error||Math.abs(p.duration-t.duration)>Math.max(5,t.duration*.03))throw Error('Missing playback/editorial evidence: '+t.id);}
const entries=base.entries.map(e=>e.kind==='music'?{...e,musicStatus:'legacy'}:e),identities=new Set(entries.map(e=>e.canonicalId));
for(const [kind,items] of [['quote',quotes],['music',tracks]])for(const original of items){
 const {genre,...item}=original,text=JSON.stringify(item),sha256=hash(text),url=`objects/${sha256}.json`;
 const canonical=kind==='quote'?item.text:item.title.replace(/\([^)]*(?:remaster|radio edit|official)[^)]*\)|\[[^\]]*\]/gi,'');
 const canonicalId=`${kind}:${hash(norm(canonical)).slice(0,24)}`;if(identities.has(canonicalId))throw Error('Duplicate canonical identity '+item.id);identities.add(canonicalId);
 const creator=kind==='quote'?item.author:item.artist,work=kind==='quote'?item.work:item.title;
 const e={id:item.id,kind,canonicalId,workId:`work:${hash(norm(creator+'|'+work)).slice(0,20)}`,creator,title:kind==='quote'?item.text:item.title,tags:[genre,creator],genre,url,sha256,bytes:Buffer.byteLength(text),...(kind==='music'?{musicStatus:'candidate'}:{})};
 await writeFile('public/library/'+url,text);entries.push(e);
}
const counts={...base.counts,quote:entries.filter(e=>e.kind==='quote').length,music:entries.filter(e=>e.kind==='music').length};
const version=hash(JSON.stringify({entries,books:base.books})).slice(0,16),catalog={...base,entries,counts,version,qualified:false},text=JSON.stringify(catalog),index=`indexes/${version}.json`;
await writeFile('public/library/'+index,text);await writeFile('public/library/manifest.json',JSON.stringify({schema:2,version,index,sha256:hash(text)}));
await writeFile('artifacts/v021-publication.json',JSON.stringify({createdAt:new Date().toISOString(),version,status:'awaiting mainland phone verification',published:counts,newQuotes:quotes.length,newMusic:tracks.length,legacyMusic:base.counts.music,mainlandAccepted:0,qualifiedTwoYearLibrary:false},null,2));console.log(JSON.stringify({version,counts,pendingMainland:tracks.length}));
