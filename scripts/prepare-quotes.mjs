import { writeFile } from 'node:fs/promises';
const specs=[
 ['人间有味是清欢。',['人间有味','是清欢。'],'苏轼','浣溪沙 · 细雨斜风作晓寒','浣溪沙（元豐七年十月二十四日，從泗州劉倩叔遊南山）'],
 ['行到水穷处，坐看云起时。',['行到水穷处，','坐看云起时。'],'王维','终南别业','終南別業'],
 ['此中有真意，欲辩已忘言。',['此中有真意，','欲辩已忘言。'],'陶渊明','饮酒 · 其五','飲酒二十首'],
 ['晚来天欲雪，能饮一杯无？',['晚来天欲雪，','能饮一杯无？'],'白居易','问刘十九','問劉十九'],
 ['且将新火试新茶。诗酒趁年华。',['且将新火试新茶。','诗酒趁年华。'],'苏轼','望江南 · 超然台作','望江南（春未老）'],
 ['山中何事？松花酿酒，春水煎茶。',['山中何事？','松花酿酒，','春水煎茶。'],'张可久','人月圆 · 山中书事','人月圆·山中书事'],
 ['掬水月在手，弄花香满衣。',['掬水月在手，','弄花香满衣。'],'于良史','春山夜月','春山夜月'],
];
const out=[];
for(const [text,lines,author,work,title] of specs){
 const j=await(await fetch('https://zh.wikisource.org/w/api.php?'+new URLSearchParams({action:'parse',page:title,prop:'text|revid',variant:'zh-hans',format:'json'}),{signal:AbortSignal.timeout(15000)})).json();
 if(!j.parse)throw new Error(JSON.stringify({title,error:j.error}));
 const raw=j.parse.text['*'].replace(/<style[\s\S]*?<\/style>/g,'').replace(/<[^>]*>/g,'');
 console.log(JSON.stringify({title,verified:lines.every(l=>raw.replace(/[\s，。？！、]/g,'').includes(l.replace(/[\s，。？！、]/g,''))),passage:raw.slice(-1500,-700)}));
 out.push({id:`quote-${out.length}`,text,lines,author,work,source:{label:'维基文库',url:`https://zh.wikisource.org/w/index.php?oldid=${j.parse.revid}`}});
}
await writeFile('content/quotes.json',JSON.stringify(out,null,2)+'\n');
