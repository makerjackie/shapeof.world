# 世界的形状 App

安卓手机、安卓平板、iPhone、iPad 用同一套代码（Expo 58）。首页、设置这些界面是原生的；世界本身就是网站那份源码，打成一个离线网页装进 App，一个文件都不复制、不改写。

## 跑起来

需要 Node 24、pnpm 11，安卓另需 JDK 17 和 Android SDK（compileSdk 37），iOS 需要 Xcode 27。

```bash
pnpm install                       # 在仓库根目录，装网站的依赖
cd apps/mobile && pnpm install     # App 是独立的一套依赖，网站不会装到 React Native
pnpm prepare:app                   # 导出离线网页 runtime-dist/，生成封面、图标和字体
pnpm android                       # 或 pnpm ios
```

改了世界或网页部分，重新跑 `pnpm runtime`。改了 `app.config.ts`、`plugins/` 或原生模块，重新 `pnpm prebuild`。`android/`、`ios/`、`assets/`、`runtime-dist/`、`src/generated/` 都是生成的，不进 Git。

打安卓包（不带正式签名时用调试签名）：

```bash
pnpm prebuild --platform android
cd android && ./gradlew assembleRelease
```

## 检查

| 命令 | 查什么 |
| --- | --- |
| `pnpm check` | 类型和脚本测试 |
| `pnpm runtime:check` | 在浏览器里断网把每个世界从头走到最后一步，手机和平板各一遍。有一个外部请求、缺一个文件、报一个错、走不到头都算失败。顺便当作一台只收 4096 以内贴图的手机来查，电脑上看不出这种错。加 `--slow 6` 只看打开的那一刻，处理器慢六倍 |
| `node scripts/check-device.mjs --out <文件夹>` | 在接着的安卓设备上用真的触摸走一遍，记下打开时间、帧率、内存、网页和绘图的报错，并截图 |
| `node scripts/sizes.mjs` | 每个世界多大，全部装进去和一部分以后下载各是多大 |
| `modules/world-stage/ios/check/run.sh` | 不用 Xcode，在 Mac 的 WebKit 里验证 iOS 的文件读取 |

网站的 `pnpm check` 不看这个文件夹。

## 哪里是什么

- `worlds.json`：名单从网站来，这里只有要人定的：货架先后、裁图、例外。见 [docs/PACKS.md](docs/PACKS.md)。
- `src/`：原生界面。`src/stage/Stage.tsx` 管世界的进出。
- `modules/world-stage/`：原生模块，放网页、读文件、震动、全屏。
- `../../src/app-runtime/`：网页那一侧的外壳。它和 App 怎么说话，见 [docs/RUNTIME.md](docs/RUNTIME.md)。
- `credits.json`、`NOTICES.txt`：素材署名的短句、软件的许可原文。

## 不能改的

安卓包名 `world.shapeof.shape_of_world`、iOS 标识 `world.shapeof.shapeOfWorld` 和旧的 Flutter 版一致，改了老用户就收不到更新。安卓 `versionCode` 只能变大。正式签名不在仓库里。
