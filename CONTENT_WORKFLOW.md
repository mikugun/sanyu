> v0.2.1 使用 `scripts/publish-v021.mjs --pending-mainland` 发布本地待验包，要求编辑选择及原生播放记录。旧发布脚本仅用于重现历史版本。手机报告由 `scripts/summarize-phone-audio.mjs` 汇总；不自动批准或对外发布。详见 [V021_DELIVERY.md](V021_DELIVERY.md)。

# 本地内容发布流程

本流程只写当前工程，不部署、不上传收藏、不打包音频。采集、技术验证、编辑选择、发布是分开的步骤。

## 1. 采集到待审区

```sh
node scripts/collect-library.mjs --text --only=故鄉,孔乙己
node scripts/collect-library.mjs --music
```

`content/review/` 保存来源和候选。文字固定 MediaWiki 的 oldid，复取仍读取缓存记录的修订号；解析版本 2 保留短对话，不按字数删段。遇到源站 429 暂停并退出本轮，不绕过限制。

每部作品检查作者、原文／译本、章节列表顺序、正文首尾和漏段。外国作品必须有明确中文译者。文言文、不完整书籍、夹杂未清理校勘注记的正文不自动入库。采集结果的 `reviewStatus` 仍为 pending，不得按抓取数量报告精选容量。

## 2. 真实音乐检查与选择

```sh
node scripts/verify-library-music.mjs
node scripts/verify-natural-music.mjs
```

先开启本地 5173 预览。第一项逐首验证浏览器实际起播、暂停、跳转和时长；第二项对 `approved.json` 中八个明确条目从零播放到 ended。检查时不编辑应用源码，不用跳转到结尾代替自然播毕。

`content/review/approved.json` 显式列出已选择音乐 ID，发布程序要求每个 ID 有通过的实播记录。现有选择依据来源、署名、版本、描述和播放证据；技术通过不等于完整听审。不采用明显预告、试作轮廓、整场混音和错标曲风的条目凑数量。

同一音乐作品按规范化标题保守去重，剥离 remaster、radio edit、方括号版本注记。不同作品同名可能被过度排除；异名、译名、翻唱与改标题仍需人工作品关联表，当前不能声称已解决所有异名匹配。

## 3. 编辑与不可变版本

`scripts/publish-library.mjs` 中的明确作品清单与逐条名句构成当前文字选择；名句必须匹配固定来源原文。小说开篇作为独立推荐，后续自然段只作顺序续读，不计入独立文章数量。正文改变时书籍版本 ID 随内容摘要改变。

```sh
node scripts/publish-library.mjs
node scripts/audit-library.mjs
```

输出：

- `public/library/manifest.json`：当前版本和索引摘要。
- `public/library/indexes/<version>.json`：轻量索引、书籍段落目录。
- `public/library/objects/<sha256>.json`：固定正文／曲目元数据。
- `artifacts/content-quality.json`、`publication-audit.json`：实际数量、结构与来源检查、缺口。

旧对象与索引保留，不能覆盖同一个哈希地址。浏览器先校验清单和索引，升级前探测三类正文；每个实际下载正文校验通过后才进入队列。网络中断不丢弃已缓存期刊。这里的校验用于发现传输或发布错误，不是数字签名。

## 4. 验收与后续更新

```sh
node node_modules/@playwright/test/cli.js test tests/library.spec.ts
node scripts/audit-library.mjs --acceptance
```

`--acceptance` 在容量未达标时返回非零退出码，这是当前预期结果。数量达标也不能自动置 `qualified=true`；还需编辑确认语言、文体、译者、来源、完整性、八类音乐覆盖和真实索引 800 日模拟。在最终审读完成前不要设置 `capacityReviewed`。

本轮最终版本为 `433e240e8c0131c2`，42 句／54 首／18 篇／10 部，尚未通过容量验收。1267 首音乐候选与未入选的文字文件保留用于继续审读，不能直接发布为推荐池。

正式使用时把同样目录放到已授权的 HTTPS 内容地址，配置 `lib/content-client.ts` 的 `CONTENT_BASE`，为该地址设置正确 CORS 与缓存头。此步骤未在本轮执行。无需上传用户喜好或搭建账号系统。
