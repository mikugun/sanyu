# 内容与依赖出处

## 名句

原文按来源版本核对，简体显示；断行与标点排版为原型展示处理。

| 作者 | 作品 | 来源版本 |
| --- | --- | --- |
| 苏轼 | 浣溪沙 · 细雨斜风作晓寒 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=1484055) |
| 王维 | 终南别业 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=1982349) |
| 陶渊明 | 饮酒 · 其五 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=2692638) |
| 白居易 | 问刘十九 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=1982858) |
| 苏轼 | 望江南 · 超然台作 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=2589938) |
| 张可久 | 人月圆 · 山中书事 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=1794239) |
| 于良史 | 春山夜月 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=1990831) |

## 文章

保留来源原文用字。长篇在完整自然段处节选；《匆匆》《春》较短，保留完整篇幅，不为凑字数补写。

| 作者 | 作品 | 范围 | 来源版本 |
| --- | --- | --- | --- |
| 朱自清 | 荷塘月色 | 节选 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=2570152) |
| 朱自清 | 匆匆 | 全文 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=2570968) |
| 朱自清 | 春 | 全文 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=2556098) |
| 朱自清 | 背影 | 全文 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=2570094) |
| 鲁迅 | 好的故事 | 全文 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=2677024) |
| 鲁迅 | 秋夜 | 全文 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=2490052) |
| 朱自清 | 绿 | 节选 | [维基文库](https://zh.wikisource.org/w/index.php?oldid=2588575) |

各作品的作者、原作年份和源站许可说明见链接页面。推荐语由本项目编写，不当作原文引用。

## 音乐

曲名、发布账号与封面来自 Audius API。曲名中可能已包含演奏者；发布账号可能是音乐厂牌。原型通过官方流媒体接口按需播放，不存储整批音频。

| 曲目 | 发布账号 | 曲目页 |
| --- | --- | --- |
| Ambulo - Overseas and Alone | College Music | [Audius](https://audius.co/collegemusic/ambulo-overseas-and-alone-19061) |
| depth | Byte | [Audius](https://audius.co/Byte/depth) |
| Practising Piano | Niyo | [Audius](https://audius.co/Niobo/practising-piano-89332) |
| Clear Winter Night | Brian Amorello | [Audius](https://audius.co/amsoundstudios/clear-winter-night-249270) |
| brillion. & Chris Mazuera - Paradise | College Music | [Audius](https://audius.co/collegemusic/brillion.-chris-mazuera-paradise-48084) |
| "Journeying" by Christian JaLon (Prod. by Wax Roof) | Christian JaLon | [Audius](https://audius.co/ChristianJaLon/%22journeying%22-by-christian-jalon-prod.-by-wax-roof-20661) |
| Time For Jazz | Mack Jugo | [Audius](https://audius.co/boyjugo/time-for-jazz) |

- [Audius API](https://api.audius.co/v1)
- [Audius 音质说明](https://help.audius.co/product/supported-files)

## 开源依赖

复用 Sites 提供的 React / TypeScript / Vinext 工程模板；图标来自 Lucide；使用浏览器内置音频，不移植其他音乐 App 源码或插件。依赖的锁定版本记录在 package-lock.json，许可证保留在对应依赖包中。没有打包外部商业字体。

- React：MIT
- TypeScript：Apache-2.0
- Vinext、Vite、Tailwind CSS：MIT
- Lucide：ISC
- Playwright：Apache-2.0

## v0.2 扩展来源

当前出版清单位于 `public/library/manifest.json`；各对象保留具体源站地址，书籍目录固定到 MediaWiki 修订号。新增现代文字来自鲁迅、郁达夫、朱自清、徐志摩的已选择段落；译诗采用泰戈尔《飞鸟集》郑振铎译本（oldid=2264148），源页不完整，未作为整书发布。

新增音乐从 Audius 的八类候选中显式选择；College Music、Radio Juicy 上传的新增条目把曲名中明确的演奏者单独显示，保留原始曲目来源链接。采集资料与选择依据见 `content/review/approved.json`，实播与自然播毕记录见 `artifacts/`。

- [MediaWiki 修订接口](https://www.mediawiki.org/wiki/API:Revisions)
- [MediaWiki 解析接口](https://www.mediawiki.org/wiki/API:Parsing_wikitext)
- [《飞鸟集》所用修订](https://zh.wikisource.org/w/index.php?oldid=2264148)

内容质量与容量缺口按 `CONTENT_WORKFLOW.md` 和 `VERIFICATION.md` 明确记录。待审目录中的自动采集结果不计为已审读内容。
