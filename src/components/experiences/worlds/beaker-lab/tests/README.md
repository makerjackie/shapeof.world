# 烧杯里下雪了 · 复验

> 2026-12-28 改版后，滴管换成了试剂瓶，主线从 10 步减到 6 步。下面的浏览器脚本还按旧界面选按钮，用之前要先对一遍选择器。数值部分仍然有效。

从仓库根目录运行。实验模型、物种、单位、数据来源和近似见 [SOURCE.md](../SOURCE.md)。浏览器脚本只访问指定回环服务，使用 `qa=1` 并拦截统计和其他站点的请求。输出放在仓库外的新目录。各个脚本分别写同名的 `report.json`，需分开存放。

## 数值与交互

```sh
W=src/components/experiences/worlds/beaker-lab
ONEWORLD_I18N_IDS=beaker-lab pnpm i18n:experiences
node scripts/generate-world-artifacts.mjs
pnpm world:check --id beaker-lab
```

这里生成单世界的英语词典和开发直达所需的详情数据。请在装好锁定依赖的独立工作副本中执行。`world:check` 包括 TypeScript、实验台、化学、玻璃和微观专项测试及项目校验。

手动先看四处。

1. 滴一滴，等白云停住。点云后拖动回放，依次看 Ca²⁺、CO₃²⁻ 与 Na⁺。返回时应仍是 61 mL 和 2.83 mg。给杯中液体划一下，沉降位置会变，固体质量不变。
2. 继续到 12 份，点读数打开卡片。把曲线滑至第 8 份，再滑回第 12 份，比较增量。两根横条共用相同刻度，分别对应钙和无机碳。到第 12 份时水里的钙只剩约 0.0009 mmol，无机碳还剩约 0.1209 mmol。补充钙后，固体又增加。冻结快照和物理分杯的物料归属不同。
3. 复位后在自由加料中将每滴拉到最小。默认起始量下，前两份各 0.05 mL 对应 0 和约 0.14 mg。分别打开读数卡，可看到 Q/Ksp 从小于 1 变成 1。撤销应回到未饱和状态。高一倍起始浓度时同样的第一份可析出少量固体。
4. 放气时分别看杯内与杯外。变色时关闭指示剂，pH 应保持不变。盐水加清水后浓度降低，盐的物质的量不变。

箭头左右键使用原站导览。D 加料，S 轻搅，M 进出微观，P 暂停或继续，Z 撤销，Esc 收卡或退镜。点一下瓶子倒一份，按住一直倒，松开停。实验台仅保留已落入杯中的加料记录。

## 浏览器和固定镜头

```sh
export QA_BASE=http://127.0.0.1:47111
export QA_BROWSER=chrome
export QA_OUT="$(mktemp -d)"
node "$W/tests/optics.mjs" "$QA_OUT/optics" all
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 47111 --strictPort
```

在服务就绪后，用同样的 `W`、`QA_BASE`、`QA_BROWSER` 和 `QA_OUT` 运行下面的命令。第一次打开开发页面要等翻译插件完成。`optics.mjs` 独立在内存里渲染，使用 Playwright 自带的 Chromium，无需开发服务。

```sh
QA_OUT="$QA_OUT/tour" node "$W/tests/tour-run.mjs" zh-1440x900 en-390x844 zh-844x390
QA_OUT="$QA_OUT/hands" node "$W/tests/hands.mjs" desk touch
QA_OUT="$QA_OUT/curve" node "$W/tests/dose-response.mjs"
QA_OUT="$QA_OUT/camera" node "$W/tests/pair-camera.mjs"
QA_OUT="$QA_OUT/navigation" node "$W/tests/navigation.mjs"
QA_OUT="$QA_OUT/history" node "$W/tests/history.mjs"
QA_OUT="$QA_OUT/fit" node "$W/tests/matrix.mjs"
QA_OUT="$QA_OUT/auto" node "$W/tests/cinema.mjs"
QA_OUT="$QA_OUT/levels" node "$W/tests/dynamics.mjs"
QA_OUT="$QA_OUT/cold" node "$W/tests/cold-audio.mjs"
QA_OUT="$QA_OUT/audio" node "$W/tests/sound.mjs"
QA_OUT="$QA_OUT/audio-touch" node "$W/tests/sound.mjs" touch
QA_OUT="$QA_OUT/adaptive" node "$W/tests/adaptive.mjs"
QA_OUT="$QA_OUT/timing" node "$W/tests/performance.mjs" desktop phone low
```

- `QA_BROWSER=webkit` 可复跑导览、曲线、镜头、地址压力和屏幕矩阵。模拟触控与比例不涵盖真机 Safari、系统键盘、刘海或热降频。
- `hands` 的多点位拖动、`sound` 的后台检查、`performance` 和 `soak` 用到 Chrome 调试协议。声音检查采样输出端，不能证明扬声器听感。可在 Chrome 的两条 sound 命令末尾追加 `listen`，将本次手势触发的音效从该页面独立的最终增益节点旁路输出到测试目录的 `signals.wav`（双声道 PCM，保留静默间隔）。这份试听样本不访问麦克风和系统声音，不装入体验。无界面模式下若切页和最小化均未改变可见性，测试改用可见性事件，实际方式写入报告。
- `performance` 在加载前施加低档的三倍 CPU 限速，分别测首次绘制回调、浏览器首次内容绘制、按下到首次画布回调结束和音频初始化。拖动延迟从每帧最近一次移动事件算到画布回调开始。帧耗统计主画布所在的动画回调，未包含 GPU 合成。默认静音。加上 `QA_LIVE_AUDIO=1` 后，还会核实真实手势解锁并启动了至少 12 个声效缓冲区。`optics` 的时间只衡量单次绘制。音频和性能宜各自单独跑。
- `cold-audio` 用独立浏览器进程测量第一次手势后音频初始化、下一次动画回调和首个声效。覆盖普通滴加、减少动态和首次即轻碰玻璃，也模拟缺少异步输出、连接失败和等待期间退到后台。只连接浏览器的默认输出。测得的时间包含宿主和驱动开销。
- `adaptive` 只在测试页模拟较稀的动画回调，验证静止时不误降级、持续低帧时切换低档、画布清空后在同一个回调内重绘，以及两杯的加料和读数都保持一致。
- `dynamics` 在独立页使用浏览器离线音频上下文，固定每个事件首次随机变体，以 44.1 和 48 kHz 检查强弱、左右声像、事件结束、零强度和静音。不代替真实手势的音频检查。
- `navigation` 的分享按钮写入测试页内的临时对象，不操作系统剪贴板，不向外发送。标签页内恢复使用本地历史，公开样例只传有限参数、剂量汇总和观察进度。混合长序列重新排布，气体用等效停留时间重建，未传入搅拌过程或逐帧手势。

封面使用同一个冻结样品。海报命令会更新这一个世界的六张专属封面。

```sh
NODE_OPTIONS="--import=file://$PWD/$W/tests/poster-qa.mjs" pnpm posters beaker-lab \
  --base "$QA_BASE" --query 'qa=1&ghost=0&s=step:snow,a:n3,age:1.62,x:0.03,hold:1' --wait 2100
```

## 独立的本地试玩包

先停止自己的开发服务。`review.mjs` 构建本世界、项目样式和原站外壳，限制站内跳转，禁用统计和其他世界预取。它依赖上面生成的专属词典。`serve-review.mjs` 只读入校验过的清单文件和资源，仅回环可达，过期即退出。以下示例保留 15 分钟。

```sh
node "$W/tests/review.mjs" "$QA_OUT/app"
until_iso=$(node -p 'new Date(Date.now()+15*60e3).toISOString()')
node "$W/tests/serve-review.mjs" "$QA_OUT/app" "$until_iso"
```

中文用 `/zh/beaker-lab?qa=1&ghost=0`，英文用 `/beaker-lab?qa=1&ghost=0`。实际项目路由与翻译集成仍需在开发服务复测。

资源回收专项另建一次性目录，用 `QA_RESOURCE_TEST=1 node "$W/tests/review.mjs" "$QA_OUT/resource-test"` 构建。只给该测试目录启动回环服务，执行 `QA_OUT="$QA_OUT/soak" node "$W/tests/soak.mjs" 36`。该开关只为反复卸载与重挂 React 树，试玩包默认不带。

## 八组常见反应

首页选「常见反应」，或在「自由加料」底部打开。选择石灰水，按底部主按钮到第 8 份，点天平留样，再按主按钮到第 16 份。宽屏左杯为 A、右杯为冻结的 B，窄屏点杯下的标签切换。退一步应在 A 杯重新看到 0.010 mmol 固体。点工具栏的左箭头返回主线，主线之前的加料仍在。

- 用「方程与计量」切换净离子式与完整方程式。过氧化氢仅有分解式。实线显示已加部分，虚线预测后续，橙环为同起始量的另一杯。这里的滑杆会真实重建当前样品，清除之前的搅拌，B 不变。主线白云的滑杆则只读取历史。
- 直接打开 `?qa=1&ghost=0&s=rx:lime,n:16,age:1.4,b:8,bage:1.2,hold:1` 看第 16 份与第 8 份。反应 ID 为 lime、copper、iron、silver、neutral、plate、chalk、oxygen。分享仅传此反应、份数、起始档、镜头、观察选项和落点及间隔的近似值。未完成的滴加、搅拌与其他实验不会随链接传递。
- 默认检查使用 Chrome 真实浏览器。WebKit 的触摸、尺寸、低档和减少动态是模拟条件。工作机队列中启动独立复验服务后，分别运行下列命令。先设置 QA_BASE、QA_OUT、W，和前文相同。

```sh
QA_OUT="$QA_OUT/rx" QA_BROWSER=chrome node "$W/tests/reactions.mjs" desk touch tour small
QA_OUT="$QA_OUT/apple" QA_BROWSER=webkit node "$W/tests/reactions.mjs" touch tour small
```

`reaction-gallery.mjs` 为限时预览生成可点进实验的八组同机位样品页。它只接受在仓库外用 `review.mjs` 新建的审核目录。运行时指定同一已在本机启动的审核服务。生成后重启审核服务以重新读取清单。主程序不加载任何测试画面。
