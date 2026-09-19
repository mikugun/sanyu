// Development-only references. No remote code is executed or shipped as a plugin.
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const refs=[['metowolf/Meting',['LICENSE','src/providers/netease.js','src/providers/tencent.js','src/providers/kuwo.js']],['NeteaseCloudMusicApiEnhanced/api-enhanced',['LICENSE','module/song_url_v1.js','module/song_detail.js']],['hitokoto-osc/sentences-bundle',['LICENSE','categories.json']],['chinese-poetry/chinese-poetry',['LICENSE','README.md']]];
const records=[];
for(const [repo,files] of refs){
 const response=await fetch(`https://api.github.com/repos/${repo}/commits/HEAD`,{headers:{'User-Agent':'Sanyu-source-review'},signal:AbortSignal.timeout(20000)});if(!response.ok)throw new Error(`Cannot pin ${repo}`);const commit=await response.json();
 const record={repo,commit:commit.sha,date:commit.commit.committer.date,files:[]};
 for(const file of files){const r=await fetch(`https://raw.githubusercontent.com/${repo}/${commit.sha}/${file}`,{signal:AbortSignal.timeout(20000)});if(!r.ok){record.files.push({file,status:r.status});continue;}const content=await r.text(),path=`content/review/upstream/${repo.replace('/','-')}/${file}`;await mkdir(path.slice(0,path.lastIndexOf('/')),{recursive:true});await writeFile(path,content);record.files.push({file,sha256:createHash('sha256').update(content).digest('hex')});}
 records.push(record);
}
await writeFile('content/review/network-references.json',JSON.stringify({checkedAt:new Date().toISOString(),records},null,2));console.log(records.map(r=>({repo:r.repo,commit:r.commit})));
