# 世界包：现在怎么装，以后怎么下载

现在 10 个世界装在 App 里，没有下载功能。这一页定下格式，以后加下载不用推倒重来。

## 加一个内置世界

1. 在 `worlds.json` 的 `worlds` 里加一条，并放进至少一个 `shelves`。
   - `focus`：主角在竖封面里的高度，0 是顶，1 是底，用来裁货架上的小图。
   - `files`：世界按地址去取的文件夹（`/assets/<世界>/<版本>/`）。代码里 `import` 的不用写，构建会自己找到。
   - `skip`：文件夹里其实没人用的文件。
2. 有 `files` 的话跑一次 `pnpm runtime --lock`，把大小和 SHA-256 记进 `files.lock.json`。
3. 有第三方素材就补 `credits.json`。
4. `pnpm prepare:app && pnpm check && pnpm runtime:check <世界>`。

## 现在的包

`runtime-dist/www/manifest.json`：

```json
{
  "schemaVersion": 3,
  "id": "world.shapeof.starter",
  "version": "2.0.0",
  "bridgeVersion": 3,
  "commit": "<网站源码的提交>",
  "entry": "index.html",
  "worlds": ["lock", "…"],
  "bytes": 31700000,
  "files": [{ "path": "assets/…", "bytes": 123, "sha256": "…" }]
}
```

`schemaVersion` 接着 Flutter 版的 1、2 往下排，旧包不能直接用。收藏和历史按世界的 id 记，App 里暂时没有的世界也留着，不会丢。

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

## 多大

按 2026-12-30 线上的 87 个公开世界，量源码仓库和本机缓存里的素材加两张封面（没有缓存到的大文件没算进去，所以实际会更大一些）：

| 每个世界的素材 | 世界数 |
| --- | --- |
| 1 MB 以内 | 56 |
| 1 到 3 MB | 19 |
| 3 到 10 MB | 10 |
| 10 到 13 MB | 2 |

合计约 134 MB，中位数 0.6 MB；每个世界另有约 0.1 到 0.5 MB 代码。全部装进 App 大约是 160 到 200 MB，所以大多数世界单独下载只要几秒，最大的是 `human-atlas` 和 `heartbeat`。
