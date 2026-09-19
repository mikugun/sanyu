// Deliberate editorial fixtures. This script is an authoring tool, never a daily random feed.
import { mkdir, writeFile } from 'node:fs/promises';
const api = 'https://zh.wikisource.org/w/api.php';
const clean = s => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/[\u200b\uFEFF]/g, '').replaceAll('原字未收录于Unicode，结构：⿰亻𧰼','').replaceAll('原字未收录于Unicode，异体字字典编码：A02964-015，结构：⿱穴⿴囗夕','').trim();
async function wiki(title) {
  const params = new URLSearchParams({ action: 'parse', page: title, prop: 'text|revid', format: 'json', variant: 'zh-hans', redirects: '1' });
  const r = await fetch(`${api}?${params}`, { signal: AbortSignal.timeout(20000) });
  const j = await r.json();
  if (!j.parse) throw new Error(`${title}: ${JSON.stringify(j.error)}`);
  return j.parse;
}
const articleSpecs = [
  ['荷塘月色', '朱自清', '1927', 6, '沿着月色，走一小段路。'],
  ['匆匆', '朱自清', '1922', 99, '把今天的一点时间，留给自己。'],
  ['春 (朱自清)', '朱自清', '1933', 99, '在文字里，重新遇见一个春天。'],
  ['背影', '朱自清', '1925', 99, '有些牵挂，藏在寻常的背影里。'],
  ['好的故事', '鲁迅', '1925', 99, '跟着一个梦，去看水里的倒影。'],
  ['秋夜 (魯迅)', '鲁迅', '1924', 99, '夜深以后，听一听庭院的声音。'],
  ['溫州的蹤跡', '朱自清', '1924', 99, '一潭绿水，也能让人停留很久。'],
];
await mkdir('content', { recursive: true });
const articles = [];
for (const [title, author, year, count, recommendation] of articleSpecs) {
  try {
    const p = await wiki(title);
    let paragraphs = [...p.text['*'].matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/g)].map(m => clean(m[1])).filter(x => x.length > 0 && !/版权|版權|公有领域|公有領域|本作品|这部作品|這部作品|Public domain/.test(x));
    if (title === '溫州的蹤跡') {
      const start = paragraphs.findIndex(x => x.includes('第二次到仙岩'));
      const end = paragraphs.findIndex((x, i) => i > start && x.includes('第二次到仙岩'));
      paragraphs = paragraphs.slice(start, end >= 0 ? end + 1 : start + 5);
    }
    const all = paragraphs.length;
    paragraphs = paragraphs.slice(0, count);
    while (paragraphs.join('').length > 1800 && paragraphs.length > 1) paragraphs.pop();
    if (paragraphs.join('').length < 500) throw new Error('Insufficient article content');
    const article = { id: `article-${articles.length}`, title: title === '溫州的蹤跡' ? '绿' : title.replace(' (朱自清)', '').replace(' (魯迅)', '').replace('野草/', ''), author, year, recommendation, paragraphs, excerpt: paragraphs.length < all || title === '溫州的蹤跡', source: { label: '维基文库', url: `https://zh.wikisource.org/w/index.php?oldid=${p.revid}`, work: title } };
    articles.push(article);
    console.log(JSON.stringify({ title: article.title, length: paragraphs.join('').length, paragraphs: paragraphs.length, first: paragraphs[0].slice(0, 48), last: paragraphs.at(-1).slice(-40) }));
  } catch (e) { console.error(e.message); }
}
const musicSpecs = [
  ['LRR1R', '把耳机戴上，让这一刻慢下来。', '#dce5df'],
  ['pGWap9G', '给忙碌的一天，留一段轻盈的间奏。', '#e4ded2'],
  ['8z0E3', '像坐在窗边，听一个人练习钢琴。', '#dedfe8'],
  ['d0XoK', '今晚，把窗外的夜色也听进去。', '#dce1e8'],
  ['n6KQQ', '不必出发，也能有片刻远行。', '#e2e7d9'],
  ['LREZz', '留两分钟，陪一首歌走到结尾。', '#e8ddd9'],
  ['jZXZa', '一杯茶的时间，刚好听完这一曲。', '#dde5d5'],
];
const music = [];
for (const [id, recommendation, color] of musicSpecs) {
  try {
    const r = await fetch(`https://api.audius.co/v1/tracks/${id}?app_name=SanyuPrototype`, { signal: AbortSignal.timeout(15000) });
    const { data: t } = await r.json();
    if (!t?.is_streamable || t.is_stream_gated || !t.duration) throw new Error(`Unavailable ${id}`);
    const s = await fetch(`https://api.audius.co/v1/tracks/${id}/stream?app_name=SanyuPrototype`, { headers: { Range: 'bytes=0-1023' }, signal: AbortSignal.timeout(20000) });
    await s.body?.cancel();
    if (!s.ok || !s.headers.get('content-type')?.includes('audio/')) throw new Error(`Audio probe failed: ${id} HTTP ${s.status}`);
    music.push({ id: `audius-${id}`, provider: 'audius', trackId: id, title: t.title.trim(), artist: t.user.name, duration: t.duration, artwork: t.artwork?.['480x480'], artworkMirrors: t.artwork?.mirrors || [], recommendation, color, source: { label: 'Audius', url: `https://audius.co${t.permalink}` } });
    console.log(JSON.stringify({ id, title: t.title, duration: t.duration, streamStatus: s.status, contentType: s.headers.get('content-type') }));
  } catch (e) { console.error(e.message); }
}
if (articles.length !== 7 || music.length !== 7) {
  console.error('Incomplete content; existing fixtures were preserved.');
  process.exitCode = 1;
} else {
  await writeFile('content/articles.json', JSON.stringify(articles, null, 2) + '\n');
  await writeFile('content/music.json', JSON.stringify(music, null, 2) + '\n');
}
