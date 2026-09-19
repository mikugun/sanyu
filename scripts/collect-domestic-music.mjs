import {search,resolve} from './domestic-sources.mjs';
import {readFile,writeFile} from 'node:fs/promises';
const specs=JSON.parse(await readFile('content/review/domestic-specs.json','utf8')),tracks=[],review=[];
const rejected=/\blive\b|现场|翻唱|伴奏|remix|loop|60 minutes|试听|铃声|karaoke|DJ版/i;
for(const [genre,list] of Object.entries(specs))for(const [query,title,artist] of list){
 const row={genre,query};try{const options=await search('netease',query);const matches=options.filter(t=>new RegExp(title,'i').test(t.title)&&t.artist.split(' / ').some(name=>new RegExp('^(?:'+artist+')$','i').test(name))&&t.duration>=60&&t.duration<=900&&!rejected.test(t.title+' '+t.album));row.matches=matches.map(t=>({id:t.id,title:t.title,artist:t.artist,album:t.album,duration:t.duration}));
 for(const t of matches){if(tracks.some(x=>x.trackId===t.id||x.title.toLowerCase()===t.title.toLowerCase()&&x.artist===t.artist))continue;
  try{await resolve('netease',t.id);const track={id:`netease-${t.id}`,provider:'netease',trackId:t.id,recordingId:`netease:${t.id}`,title:t.title,artist:t.artist,duration:t.duration,artwork:t.artwork.replace(/^http:/,'https:'),artworkMirrors:[],recommendation:({Classical:'留一点安静，听旋律慢慢展开。',Rock:'让熟悉的吉他声，陪你走一小段路。',Jazz:'把这一刻，交给自由舒展的节奏。',Folk:'听一个声音，讲一段平常的生活。',Electronic:'让层层声音，轻轻铺开。',Pop:'一段旋律，一点属于自己的时间。',Soundtrack:'闭上眼，想起故事里的光。',World:'听见不同地方，流传下来的旋律。'})[genre],color:'#e5e9e0',source:{label:'网易云音乐',url:`https://music.163.com/song?id=${t.id}`,work:t.album},genre};tracks.push(track);row.selected=t.id;break;}catch(e){row.failure=e.message;}
 }
 }catch(e){row.error=e.message;}review.push(row);console.log(JSON.stringify({genre,query,selected:row.selected,error:row.error??row.failure}));
 await writeFile('content/review/domestic-music.json',JSON.stringify(tracks,null,2));await writeFile('artifacts/domestic-music-selection.json',JSON.stringify({reviewedAt:new Date().toISOString(),environment:'Proxy development environment; mainland verification pending',rule:'Known work/artist queries, no loops/live/remix/preview, explicit album and duration retained; human review required before publication',rows:review},null,2));
}
console.log(JSON.stringify({candidates:tracks.length,genres:Object.fromEntries(Object.keys(specs).map(g=>[g,tracks.filter(t=>t.genre===g).length]))}));
