# 做一个世界

让 AI 从头做一个新主题：复制 [`WORLD_PROMPT.md`](WORLD_PROMPT.md) 里的整段提示词。

一个世界就是一个文件夹加一份目录信息，两处都会被自动发现，不用去别的文件登记。

```bash
pnpm world:new pond-drop --category life-body --zh 池塘一滴水 --en "A drop of pond water"
pnpm dev                               # 打开 /pond-drop，已经能转、能播放、有两个模式
pnpm posters pond-drop                 # 拍封面，自动切好所有尺寸
pnpm world:check --id pond-drop        # 类型、测试、双语、来源、封面一次查完
```

不带 `--category` 运行 `pnpm world:new` 会列出全部分类。新世界的状态是 `making`：有网址，不进目录。

## 文件

```
src/components/experiences/worlds/<id>/
  index.tsx        界面：标题、模式、按钮
  Scene.tsx        三维画面
  model.ts         算法和数据，不碰画面，旁边配 model.test.ts
  styles/          只放这个世界自己的样式
  SOURCE.md        数据、模型、图片从哪来，什么许可，哪些是示意
src/data/worlds/catalog/<根分类>/<id>.ts      名称、简介、来源、状态
src/i18n/experience-en-overrides/<id>.json    英文
```

世界之间不互相引用。两个世界都要用的东西放进 `world-kit/` 或 `src/lib/`。

## 界面

所有新世界用 `world-kit` 里的控件，不自己画一套。它已经处理好手机、横屏、键盘和“只看画面”。

- 画面占满整页。屏幕上只有一个标题，在左侧。
- 打开时：标题、一句话，主体已经在动。
- **一直点「下一步」就能从头看到尾。** 底部一条 `StepBar`：左边「‹」，中间是章节（二到五个，用动词或地点命名：环绕、进舱、拆开），右边是整页唯一的实心按钮，位置从头到尾不动。做法见下面「下一步」。
- 每个章节只出现自己的控件；换章节时，上一个章节的卡片和滑杆一起收走。
- 点中一样东西，才出现讲它的卡片。
- 同一个意思只说一遍。说明写在卡片里，不写在画面上。
- 位置和状态写进网址，分享出去能回到同一处。
- 没有前缀的网址是英文，中文在 `/zh/` 下，第一次来的人按浏览器语言自动去对的那边（`src/worker/language.ts`）。站内链接用路由的 `<Link>`，或 `localizePathname('/xxx', locale)`、`worldPath(id, locale)`，不要自己拼前缀。

| 控件 | 用在哪 |
| --- | --- |
| `WorldStage` | 最外层，占满整页 |
| `WorldTitle` + `Action` | 开场标题；往后变成左上角小标题，最多带一个描边的 `<Action outline>`，给想自己动手的人 |
| `StepBar` | 底部的章节和「下一步」 |
| `ModeBar` | 旧的底部模式，还没接上「下一步」的世界在用 |
| `Tabs` | 模式里再选部位、地点 |
| `Transport` / `Slider` | 时间、尺度、拆开程度 |
| `Card` / `Pin` | 讲选中的东西；画面上可点的位置 |
| `Tools` / `Hint` | 右下角小按钮；左下角操作提示 |
| `FitView` | 把主体摆在没有被控件挡住的地方 |

### 下一步

给 `StepBar` 一张从头到尾的清单就行，按钮、标签、小格进度、键盘（→ 和空格往前，← 往回）、最后接到下一个世界，都由它管。照着 `watch-movement/index.tsx`（要动手的步骤多）和 `rainbow/Rainbow.tsx`（一幕一幕看）抄。

```tsx
const steps: Step<Chapter>[] = [
  { id: 'worn', chapter: 'whole', title: tx('时间的机芯'), enter: () => whole(true) },
  { id: 'spring', chapter: 'how', title: tx('力气从这里来'), enter: () => go('spring'), show: wind },
]
<StepBar world="watch-movement" label={tx('选择看哪里')} chapters={chapters} steps={steps} now={here} shown={done.includes(here)} />
```

1. 把世界理成一条线：每一步一句标题、两三行字、一个画面。原来的模式当章节，模式里再分的小节排成小步，不要再放第二排标签。
2. `enter` 要能从任何地方进来：先把别处留下的东西收干净（正在演的停掉，选中的放回去，滑杆回到该在的位置），再摆好这一步。标签、「‹」、小格和分享链接都会直接叫它。
3. `now` 从世界自己的状态算出来，不要另存一份。这样点了画面里的东西、打开分享链接，「下一步」都能从那里接着走。
4. 有东西要亲手试的步骤写 `show`：没动手就点「下一步」，先替他演一遍，再点才走。演的时候文字立刻换成做完后的那段。自己动手做过了也算，把 `shown` 设成真。进来就自己动起来的画面不用写。
5. 点一下马上要看到变化，不能等上一段演完。`<WorldTitle key={步骤}>`，字会跟着浮上来。
6. 去掉别处的「开始」「下一步」和实心按钮。滚轮和滑动留给缩放、旋转。
7. 从头点到尾，电脑、手机竖屏、手机横屏、英文各走一遍。

`tiangong` 是做到位的样子，可以对照着看。它早于这套控件，界面代码是自己的，不用照抄。

## 画面

- 看一眼就知道是什么。看不出来就先改形体和光，不加文字解释。
- 尺寸、速度、数量用查得到的数，写进 `model.ts` 并注明出处。为了看清而放大、放慢的，在卡片里写明倍数。
- 手机中档机型能到 30 帧。重复的东西用实例化，看不见的不画，离开页面就停。

## 素材

- 只用自己做的，或允许商用、不用申请授权的。来源和许可写进 `SOURCE.md` 和目录信息的 `sources`。
- **看不出差别的前提下，文件越小越好。** 放进来之前先想要不要这么大：画面里最多占 800 像素的贴图，不用 4K。
  - 图片：`pnpm assets:shrink`（或跟上文件、文件夹）。它逐张试到人眼对比看不出差别的最小体积，JPG、PNG 会转成 WebP 并改好代码里的名字。`pnpm check` 会拦下没压过的大图。
  - 模型：先减面、删掉看不见的面，再用 Draco 或 Meshopt 压缩；贴图也用 WebP。
  - 数据：只留用得到的列和小数位。大的用二进制，不用 JSON。
  - 声音：背景音乐 128 kbps MP3，短音效 96 kbps。
  - 首屏只下载打开时看得到的，其余进到那个模式再取。没人用的文件直接删。
- 小于 300 KB 的放进世界文件夹。更大的放 R2，代码里写 `/assets/<id>/v1/文件名`；改了内容就用 `v2`，旧版不覆盖。
- 本地要用还没上传的文件，放 `public/assets/<id>/v1/`（不进 Git）。已经上线的不用下载，开发服务器会自己去取。
- 配乐在 `src/data/soundtrack.json` 指定；不写就用同类世界的默认曲子。

### 国内加速

中国大陆的访客，`/assets/` 下的文件自动改从国内节点 `sow-assets.01mvp.cn` 取，网页本身仍来自 shapeof.world。做世界时照常写 `/assets/…`，不用管它。只有一种情况要动手：路径是从数据里读出来的（比如 `world.poster`），用 `assetUrl()` 包一下。

国内节点出问题时，页面会自己退回原来的地址。测试：网址后面加 `?assets=cn` 或 `?assets=origin`。相关代码在 `src/worker/china-assets.ts`。

`world.01mvp.cn` 是给国内访客的整站镜像。每次发版时，把所有网页存成静态文件放到国内节点，接口和音乐由那里转给 shapeof.world。网址以外的内容和主站一样，搜索引擎只收录主站。那边没有前缀的网址直接是中文页，英文页存在 `/en/` 下，页头一小段脚本再把地址栏改成和主站一样（`scripts/lib/china-pages.mjs`）。页面里要区分两边时用 `src/lib/china-site.ts`。

## 上架

1. 桌面、手机竖屏、手机横屏、英文各看一遍，一直点「下一步」走到底，每个标签也点到。
2. `pnpm posters <id>`，封面里主体清楚、没有按钮。
3. 目录信息改成 `publication: 'public'`，`src/data/changelog.ts` 加一条。
4. 作者在局域网预览里看过。
5. `pnpm land`，再部署。

想放到首页首屏：把 id 放到 `src/lib/home-hero.ts` 的第一个，封面左上方要留出放标题的暗处。
