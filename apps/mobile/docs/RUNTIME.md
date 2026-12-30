# 离线网页和 App 怎么配合

```
原生界面（React Native）── 命令 ──▶ 离线网页（src/app-runtime，网站的世界组件）
          ▲                                   │
          └──────────── 事件、震动 ───────────┘
                 modules/world-stage
```

## 文件从哪里来

网页要的每个文件都由 App 直接从安装包里读，不开本机端口，也不用第三方 WebView 库：

- 安卓：`WebView.shouldInterceptRequest`，地址是 `https://appassets.androidplatform.net/`。这是安卓专门留给应用自带文件的域名，不会真的联网；又因为是 https，模块、wasm、音频、存储都能正常用。
- iOS：`WKURLSchemeHandler`，地址是 `sow-world://app/`。

没有选本机回环服务，因为那要开端口、要放行明文 HTTP，切后台时还会被系统关掉。

只认自己的地址和 GET，路径里有 `..` 就拒绝，其他地址一律 403。支持分段读取（Range）。安卓上 WebView 会自己跳到要的那一段，所以给它的是整个文件，只有响应头写明是哪一段。安卓打包工具会偷偷解开 `.gz`，所以打包时改名叫 `.gz.bin`，读的时候再对上。

正式包连上网权限都没有申请。网页里还有一道内容安全策略，禁止连任何外部地址。

## 消息

每条都是 `{ version: 3, type, payload }`。版本对不上就不理。

| App 发给网页 | 内容 |
| --- | --- |
| `open` | `worldId`、`next`（看完后推荐谁）、`locale`、`muted`、`reducedMotion`、`tier`、`insets` |
| `settings` | 上面这些设置里变了的 |
| `pause` / `resume` | 切后台、回前台 |
| `close` | 收起 |

| 网页发给 App | 什么时候 |
| --- | --- |
| `runtimeReady` | 网页能接命令了 |
| `poster` | 封面已经画在屏幕上，原生那张可以撤了 |
| `ready` | 世界的第一帧出来了 |
| `interaction` / `finished` | 第一次动手、走完了 |
| `openWorld` | 想看另一个世界，带 `worldId` |
| `openLink` | 点了外面的链接，带 `url`。App 先问一句，再用浏览器打开 |
| `error` | 打不开，带原因 |
| `haptic` | 该震一下 |

世界里的链接照网站的写法写 `<a href>` 就行：指向 App 里有的世界就直接打开，指向外面的交给 App 去问，`#` 开头的留在原地。下载、定位、麦克风在 App 里都没有，用到的地方先看 `inApp()`。

## 封面什么时候让开

`src/components/experiences/first-frame.ts` 在世界刚画完的那一刻看一眼画布，有了画面封面就淡出。有的世界只画一次，等人碰了才再画，过后再看画布已经是空的。一直看不出画面时最多等 4 秒，只算网页闲着的时间，处理器慢的手机会等得久些，到 12 秒为止。网站上还是固定的 4 秒。

贴图和画布的边长不要超过 `MAX_TEXTURE_SIZE`。有的安卓手机和平板只到 4096，超过的那张会变成一片黑。

## 在世界里加震动

```ts
import { haptic } from '~/lib/app-bridge'
haptic('tick')        // 小零件划过：弹子、齿
haptic('tap')         // 两样东西碰上：木头合上、挂挡
haptic('thud', 0.8)   // 重的落下来：敲钟、着陆。第二个数是轻重，0 到 1
haptic('rumble')      // 持续地抖：发动机。一直叫它，就一直抖
```

网站上没有人听，这行什么也不做。太密的会自动略过。放在发声的地方，但要在“静音就返回”之前，这样关了声音也还有手感。

## 只有一个网页

网页在 App 启动时就建好，一直留着，所以点开世界很快。每次离开一个世界，网页整个重新载入一次，模型、贴图、声音一起还给系统。第一版在模拟器上连开连关 60 次（10 个世界 6 轮）：网页进程不涨，App 进程头几轮涨约 20 MB，之后走平。

清晰度有上限：按内存分三档（1.25、1.75、3 倍），持续掉帧还会再降，并记住这台设备上这个世界用多少合适（`src/app-runtime/sharpness.ts`）。

## 全屏和返回

世界里用安卓的沉浸模式。这时屏幕边缘都归网页，从侧边滑进来只会先露出系统栏，再滑一次才是返回，所以转模型不会误退出。刚松手就来的返回会先问一句。第一次进全屏时，安卓会自己弹一次“正在全屏”的提示，这是系统的，去不掉。

## 量一量

```bash
adb shell setprop log.tag.SowInspect DEBUG   # 重启 App 后生效，重启手机后失效
adb logcat -s SowInspect                     # open / poster / ready / closed，带时间
```

打开之后，电脑上的 `chrome://inspect` 也能看到这个网页。只有接了数据线、打开了开发者选项的人能这么做。
