import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const all=JSON.parse(await readFile('content/review/domestic-music.json','utf8'));
const editorial=JSON.parse(await readFile('content/review/domestic-editorial-selection.json','utf8'));
const rejected={
 '1306507665':'Search matched 再见 Hip-Hop rather than the intended song',
 '864429428':'Recording attribution is ambiguous',
 '1885031194':'72-second recording; uncertain full version',
 '1924666623':'Livestream cover, wrong recording',
 '2040551128':'王菲菲 is not 王菲',
 '3402808010':'陈粒粒 is not 陈粒',
 '3343236872':'Fan account is not original artist',
 '2710685876':'80-second adaptation, original attribution unclear',
 '28847868':'Nihilum adaptation rather than original soundtrack recording',
 '27867220':'TV competition live recording excluded from this pool',
 '5269442':'Conflicting compilation artist credits',
 '1357374736':'240-second duration does not match expected studio version',
 '369588':'Second version of 茉莉花; keep one work for this pool'
};
const reviewed=new Map(editorial.selections.map(s=>[s.id,s.fingerprint]));
const tracks=all.filter(t=>!rejected[t.trackId]&&reviewed.has(t.id)).map(t=>t.trackId==='17670028'?{...t,genre:'Rock',recommendation:'听吉他层层展开，给思绪留一点空间。'}:t.trackId==='139392'?{...t,genre:'Folk'}:t);
for(const t of tracks){const fingerprint=createHash('sha256').update(JSON.stringify([t.title,t.artist,t.source.work,t.duration,t.genre])).digest('hex');if(fingerprint!==reviewed.get(t.id))throw Error('Metadata changed; editorial review required: '+t.id);}
if(tracks.length!==reviewed.size)throw Error('Reviewed candidates are missing; do not silently alter the pool');
await writeFile('content/review/domestic-curation.json',JSON.stringify({reviewedAt:new Date().toISOString(),status:'metadata-reviewed; playback and mainland acceptance still required',rejected,acceptedIds:tracks.map(t=>t.id)},null,2));
await writeFile('content/diagnostic-tracks.json',JSON.stringify(tracks,null,2));
console.log(JSON.stringify({count:tracks.length,genres:Object.fromEntries([...new Set(tracks.map(t=>t.genre))].map(g=>[g,tracks.filter(t=>t.genre===g).length]))}));
