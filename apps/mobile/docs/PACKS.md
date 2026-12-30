# 世界包：现在怎么装，以后怎么下载

网站上全部公开世界都装在 App 里，没有下载功能。名单由脚本从网站取，网站加了世界，重跑一遍就进 App。

## 加一个世界

网站那边加好以后（`src/data/worlds/catalog/<分类>/<世界>.ts` 写着 `publication: 'public'`）：

```bash
pnpm runtime --lock && pnpm assets    # 导出网页，记下每个文件的大小和 SHA-256
pnpm check && pnpm runtime:check <世界>
```

脚本自己做这些事：

- **名单和货架**：读 `src/data/worlds/catalog` 和 `src/data/home-fields.ts`，和网站首页同一套分类。
- **文件**：构建以后从代码里找出每个世界要的地址，只写了开头的（`/assets/x/v1/` 加文件名）就把那个文件夹整个带上。几个世界共用的只放一份。大文件不在 Git 里时，先在本机找，再从网站取。
- **署名**：读每个世界和素材旁边的 `SOURCE.md`、`SOURCES.md`、`NOTICE.md`、`sources.json`，写了许可的每一行都收。网页里用到的软件包由构建自己数。

剩下几样要人来定，写在 `worlds.json`：

- `shelves`：货架的先后。前两排不放画面比较真实的世界，测试会查。
- `focus`：主角在竖封面里的高度，0 是顶，1 是底，不写就是 0.55。
- `without`：不放进 App 的世界。
- `unused`：文件夹里其实没人用的文件。

新的署名会先照原文显示，跑脚本时会列出来。在 `credits.json` 里给它写一句短的中英文；写 `null` 表示这一行没有提到外来的东西。

世界的目录文件里写 `graphic: true`，表示画面比较真实：不上首页大图，排在货架最后，封面上有一行小字。

## 现在的包

`runtime-dist/www/manifest.json`：

```json
{
  "schemaVersion": 3,
  "id": "world.shapeof.all",
  "version": "2.0.0",
  "bridgeVersion": 3,
  "commit": "<网站源码的提交>",
  "entry": "index.html",
  "worlds": ["llm-inside", "…"],
  "bytes": 240000000,
  "files": [{ "path": "assets/…", "bytes": 123, "sha256": "…" }]
}
```

`schemaVersion` 接着 Flutter 版的 1、2 往下排，旧包不能直接用。收藏和历史按世界的 id 记，App 里暂时没有的世界也留着，不会丢。

## 多大

2026-12-30 从真的安卓包里量的（`node scripts/sizes.mjs` 随时能重算网页那部分）。

| | 全部装进包 | 小的装进包，大的以后下载 |
| --- | --- | --- |
| 包里的世界 | 88 | 65（自己的文件不超过 2 MB 的） |
| 网页和素材，解开后 | 229 MB | 52 MB |
| 安卓包，两种处理器都带（试玩包） | 256 MB | 93 MB |
| 安卓包，商店按机型拆开后 | 242 MB | 79 MB |
| 还要下载 | 没有 | 23 个世界，共 162 MB，中间的一个 5 MB，最大 29 MB |

现在用的是第一种：断网能玩，不用服务器，也不用申请联网权限。iOS 版全部装在包里，不下载。

一个世界自己的文件，中位数 0.9 MB：51 个不到 1 MB，9 个超过 10 MB。最大的是 `scale-of-everything`（29 MB）、`tiangong`（20 MB）、`human-atlas`（15 MB）。

商店的上限（2026-12-30 查的）：[Google Play](https://support.google.com/googleplay/android-developer/answer/9859372) 的基础包按压缩后算，最多 500 MB；超过 200 MB 时，用流量安装会先提醒一句。用 APK 上架的话上限只有 100 MB，所以要交 AAB。[苹果](https://developer.apple.com/help/app-store-connect/reference/app-uploads/maximum-build-file-sizes)是解开后 4 GB。

## 以后按需下载

**一个世界一个包，公共部分只装一次。** 各世界共用 React、three.js、控件和字体，这些留在 App 里（叫 base）。每个世界的包只有它自己的代码、素材、两张封面。

```json
{
  "schemaVersion": 4,
  "id": "world.shapeof.heartbeat",
  "version": "1.3.0",
  "base": "sha256:<公共部分的指纹>",
  "bridgeVersion": 3,
  "world": { "id": "heartbeat", "title": { "zh": "…", "en": "…" }, "poster": { "tall": "…", "wide": "…" }, "credits": [] },
  "files": [{ "path": "assets/…", "bytes": 123, "sha256": "…" }]
}
```

- **存**：文件按 SHA-256 命名放在 App 的私有目录，几个包共用的只存一份；包本身只是“地址 → 指纹”的表。
- **装**：先下到临时处，每个文件核对大小和指纹，全对了才换上新表。断了接着下，错一个字节就整包不要。
- **信**：清单用 Ed25519 签名，公钥写在 App 里。没有签名或签名不对的不装。
- **版本**：`base` 或 `bridgeVersion` 对不上，就提示更新 App，不去硬跑。
- **读**：`PageFiles` 先查这张表，再查安装包。网页那边一行都不用改。
- **删**：设置里列出每个世界占多少，可以单独删；没有任何表提到的文件一起清掉。

### 走哪条路下载

优先用商店自己的分发（Google Play Asset Delivery，苹果的 Background Assets）：文件跟着版本一起过审，不用自己的服务器。国内安卓商店没有这个，要自己放 CDN，那时才需要申请联网权限，商店的隐私说明也得跟着改。

下载来的包里有 JavaScript。两家商店对“审核之后再下载代码”都有限制，动手之前要按当时的条款再核一遍，不能只看这一页。
