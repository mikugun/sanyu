> 最新 v0.2.1 的安装、验证与待办见 [V021_DELIVERY.md](V021_DELIVERY.md)。下文保留 v0.2.0 的历史交付记录，不能当作新版实测结果。

# 三余 Android v0.2.0

安装文件：`artifacts/android/sanyu-v0.2.0.apk`。签名 Release 构建，439,841 字节，约 **0.44 MB / 430 KiB**。包名 `cn.sanyu.app`，versionCode 2，最低 Android 8.0（API 26），目标 API 34。请保持系统 WebView 更新；实际运行验证为 Android 14 / WebView 113，未覆盖所有旧系统与真机。

## 安装与数据

将 APK 传到手机并打开，按手机提示允许本次文件来源安装即可。应用独立运行，不需要电脑开启 localhost:5173，也不需要 Node 或本地服务器。

浏览器收藏不会自动出现在 APK 中。可在浏览器“阅读与提醒”导出 JSON，传到手机后通过同一位置“恢复备份”导入。恢复前可先导出手机现有记录。以后使用相同签名、相同包名升级可保留应用数据；卸载或清除应用数据会删除本机记录。

## 本轮完成

- “关于三余”仅保留版本 v0.2.0、软件作者和“内容更新”，去掉预览版、数量和容量说明。菜单署名保持三余／东北林业大学。
- 复用现有三页、日月光效、白胶、七期队列、收藏、小说续读、阅读位置与备份逻辑。
- 系统 WebView 展示本地资源；首次无网络也可打开内置文字库。没有打包浏览器引擎、大字体、封面合集或歌曲音频。
- 单一原生 MediaPlayer、前台媒体服务、MediaSession 和通知栏播放／暂停／停止。切页、切后台可继续；播完停止，无自动下一首。处理耳机拔出与音频焦点变化。
- 原生分享选择器、系统文件保存／选择器、本地每日提醒与 Android 通知权限处理。
- Release 关闭 WebView 调试；限制本地页面来源、禁止明文流量与文件路径访问。签名通过 apksigner v2 验证。

## 内容与提醒的实际边界

当前内置 42 句、54 首、18 篇独立文章和 10 部可续读短篇作品，数量和分布仍未达到此前长期内容计划。“内容更新”检查当前包内版本目录；尚未配置公网 HTTPS 发布服务，因此现在增加内容需要更新 APK。移除界面容量数字不代表两年内容验收已经完成，详见 `VERIFICATION.md`。

音乐点击后联网获取并播放，网络或源站故障仍可能导致播放失败，可重试。没有离线音乐。APK 大小不等于安装占用，运行后还会产生 WebView 数据、文字／封面缓存和用户记录；25 MiB 是应用管理的自动缓存预算，不是整个应用占用上限。

本地提醒采用系统非精确闹钟，无须精确闹钟权限。通知权限与闹钟登记已验证，实际定时送达偏差及各厂商后台限制尚未测量；不能承诺准点。没有自动跨设备同步或应用商店发布。

## 验证证据

2026-09-12，本任务隔离 Android 14 AOSP 模拟器，WebView 113：

| 检查 | 实测结果／记录 |
| --- | --- |
| 类型检查、移动构建、签名 Release | 通过；APK SHA-256 随包提供 |
| Android Lint | 0 errors、5 warnings；包括 JS 启用审查、低版本忽略备份属性、图标版本限定提示；保留原报告 `android/app/build/reports/lint-results-debug.html` |
| 浏览器兼容回归 | 14 项通过，覆盖原有体验和内容状态 |
| 原生起播、暂停、55% 进度跳转 | 通过，`artifacts/android-runtime-verification.json` |
| 切到桌面后持续播放、媒体会话、返回阅读页 | 通过，同上 |
| 自然播毕 | Audius jZXZa，完整 116.4 秒；从零按正常速度播放，实测 116.634 秒，无自动续播 |
| 通知拒绝／允许、提醒登记 | 通过，`artifacts/android-system-verification.json`；未测送达时间 |
| 系统备份导出、恢复、分享选择器 | 通过，同上；未向任何人发送内容 |
| 首次断网打开、今日＋六期、展开正文、重开保留收藏 | 通过，`artifacts/android-offline-verification.json` |
| 最终签名包安装、启动、关于与原生分享桥接 | 通过人工截图核对，`artifacts/screenshots/android-release-*.png` |

播放和自动系统交互使用相同源码的 Debug 变体；最终经过 R8 的 Release 另做安装、启动、关于和系统分享检查。Release 的 UIAutomator 无法稳定读取 WebView 文本，改为真实点击与截图人工核对，未把自动断言失败算作通过。首次模拟器 GPU 配置导致宿主进程崩溃，改用 `-gpu software -feature -Vulkan` 后完成整曲检查。没有连接或清除用户手机／浏览器数据。

## 再次构建

现有 JDK 17、Android SDK platform 34 / build-tools 34.0.0，Gradle Wrapper 8.2。项目依赖安装好后，在 PowerShell 执行：

```powershell
./scripts/build-android.ps1
# 如工具位置不同：
./scripts/build-android.ps1 -Jdk '你的 JDK 17 路径' -Sdk '你的 Android SDK 路径'
```

构建脚本依次检查类型、用 `vite.mobile.config.ts` 生成移动页面、编译／压缩 Android、运行 lint、验证签名，并将 APK 和校验值写入 `artifacts/android/`。不改变全局 Java 配置。

签名材料保存在 `.android-private/sanyu-release.jks` 和 `.android-private/signing.properties`。**请妥善保留以便升级；不要公开这两个文件。** 它们已排除在版本控制和 APK 之外。脚本在文件已存在时复用，不覆盖密钥；今后升级需递增 `android/app/build.gradle` 的 versionCode，并同步页面、package.json 与 versionName。

原生入口位于 `android/app/src/main/java/cn/sanyu/app/`，前端桥接为 `lib/native.ts`、`lib/use-native-player.ts`。开发测试用包名 `cn.sanyu.app.debug`，和正式版数据隔离。自动验证脚本 `scripts/verify-android*.mjs` 只接受本任务模拟器序列号，不操作用户手机。

测试模拟器已停止。任务临时目录 `android-tooling/` 仍保留（文件逻辑大小约 5.76 GB，含稀疏磁盘）；自动审批检查拒绝了该目录的清理操作，仅返回 blocked by policy，未给出更具体原因。目录可重新生成，不参与 APK 构建、安装或运行；本次未删除任何原有数据。
