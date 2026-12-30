# 画里的人在看这幅画

资料查阅日为 2026-12-30。下列网页、论文只用来核对事实和计算，不用其中的图、动画或代码。

## 留白与补图

- B. de Smit、H. W. Lenstra Jr.，[The Mathematical Structure of Escher’s Print Gallery](https://pub.math.leidenuniv.nl/~smitbde/papers/2003-de_smit-lenstra-escher.pdf)，*Notices of the AMS* 50(4)，2003 年 4 月，446–451 页。446–448 页记载 1956 年石版画《画廊》（Prentententoonstelling，Print Gallery）中央的白斑内留有花押和签名。埃舍尔多次试画弯曲的方格，按格子转绘。四份习作每次放大 4 倍，未弯曲图案的线性周期是 4⁴ = 256 倍。
- [莱顿大学数学研究所 2002 年 9 月通讯，转 8 月 24 日校方新闻稿](https://pub.math.leidenuniv.nl/~evertsejh/n2002-09.shtml)及[项目分工](https://pub.math.leidenuniv.nl/~smitbde/escherdroste/page_menu%3Dintro%26sub%3Dpeople.html)。2002 年夏天团队做出了补图与动画，按年份相减为 46 年。de Smit 与 Lenstra 领导项目，Joost Batenburg 编程，Hans Richter 与 Jacqueline Hofstra 补绘。补图是数学模型和画师共同给出的一个版本，原作仍留白。
- 论文 448–450 页对手绘网格的粗测为向内顺时针约 160°、缩小近 20 倍。446、450 页给出理想保角解，向内顺时针 157.6255960832…°，线性尺寸除以 22.5836845286…，两者都和 256 倍的平直图不同。

## 从画到纸带

依据论文 449–451 页及作者的[五步说明](https://pub.math.leidenuniv.nl/~smitbde/escherdroste/page_menu%3Dsteps.html)和[对称性说明](https://pub.math.leidenuniv.nl/~smitbde/escherdroste/page_menu%3Dsymmetry.html)。约定实轴向右，虚轴向上，逆时针为正。

令 Q 为平直图的外内直径比，L = ln Q。圆心除外，取 w = ln r + iθ，平直图在这个平面上有两个平移周期 L 和 2πi。让一圈错开 n 个完整图案，取 k = nL/(2π)，α = 1 − ik。把纸带乘 1/α，相当于转 atan k 并等比缩放到 1/√(1+k²)。因此单靠转角还不够。卷回后按 f(exp(α log z)) 反查平直图的颜色。改变对数分支时，α·2πi = nL + 2πi，恰好落在同色点。固定圈向、错开相邻一格才限定一个非零扣合角。

放大且逆时针转动的重复因子为 γ = exp(L/α)，向内则除以 γ。取论文的 Q = 256、n = 1，纸带转角约 41.42977°。本作是虚构街景，画框尺寸为构图选择，Q = 6，L ≈ 1.79175947。错一格时纸带转 15.91642°，缩至约 96.1663%，向内一层缩小 5.24361238 倍、顺时针转 27.07371°。模型测试从 Q 独立验算。局部保角仅指非奇点处的切线夹角，有限的方格边可以弯曲。

## 地图的限定（仅供第七步计划）

[USGS 地图投影说明，第 64 页](https://pubs.usgs.gov/of/1991/0553a/report.pdf#page=64)及 PROJ 的 [Mercator](https://proj.org/en/stable/operations/projections/merc.html)、[Web Mercator](https://proj.org/en/stable/operations/projections/webmerc.html)。球面墨卡托纵坐标与 ln tan(π/4 + 纬度/2) 成正比，局部保角，高纬面积夸大，极点在无穷远。常见网络底图的球面算法套用到椭球经纬度时并不严格保角。计划中的地球仪按球面讲解。

## 本作的几何与显示范围

- [街景脚本](../../../../../scripts/complex-mapping/street.py)的相机位于 (0, −14, 3.42)，正对 y = 0 平面。该平面上，水平视野为 12 个场景单位，画面外圆半径为 6，店内挂画的圆孔半径为 1。两圆同心，灯笼宽度等线性尺寸在相邻两层间相差 6 倍。单位只服务于这幅画，不代表街道的实测尺寸。
- 为了用手拖动，取一张宽 6L、高 2π 的纸带作示意，沿用上面的对数坐标。自行构造连续变形 Bₐ(w) = (exp(aw) − 1)/a。a = 0 时按极限取 w，a = 1 时是平移后的指数映射。0 < a < 1 时，沿圆弧方向的角度范围为 2πa，逆变换是 log(1 + az)/a。导数 exp(aw) 不为零。切口初始张开全周的 3.3% 方便看清，纸被拉伸的程度是数学示意。
- 纸带错一格后以固定的平移量安排画面，平移不影响周期。另两种扣法取 n = −1 和 n = 2，分别反向错一格、同向错两格。后一种的纸带转角约 29.69761°，向内缩小约 3.86509 倍、顺时针转 44.17982°。方印表示一点附近的切向小格，按 z/α 转向和缩放，格子为便于辨认而放大。若把有限方格逐点变形，边会出现弧度。
- 合拢后，像素所在层由 ln r 的周期余数直接给出，不把上一次的画面缩成下一层。只在摊开时取六段。对数在圆心无定义，屏幕上小于一个像素的细节按采样覆盖范围滤色。计算与验算分别见 [着色器](./paper.glsl)、[几何模型](./complex-mapping-model.ts)和[单元测试](./complex-mapping-model.test.ts)。

## 原创素材与复现

街景、人物、猫、船、招牌字形、印章、桌面、灯具和镜片倒影均为本项目原创。房屋、衣物、人物和桌上物件由脚本建成三维几何，光照、木纹和材质由节点生成。没有下载模型、图片、字体、声音或环境贴图，没有使用或描摹埃舍尔作品、习作或莱顿团队的补图。项目代码和原创内容分别遵循仓库 [LICENSING.md](../../../../../LICENSING.md) 的 AGPL-3.0-only 和 CC BY-NC 4.0 条款，项目方保留另行商业授权的权利。

[建模与制版脚本](../../../../../scripts/complex-mapping/)用 Blender Cycles 后台渲染。主题目录的四张 WebP 中，street 和 alcove 来自同一张未变形的 4380 × 4380 原稿，alcove 对应中央 40% 边长的细节。table 和 portrait 是两种摆法的空桌。卷曲、嵌套、对数摊平、缩放、方印及纸边明暗均在运行时计算。

站点载入时使用的[横图](../../../../../public/assets/posters/complex-mapping.webp)和[竖图](../../../../../public/assets/posters/mobile/complex-mapping.webp)按[站内截图规格](../../../../../scripts/posters.mjs)隐藏控件后从本作开场截取，仅作加载占位，着色器不读取它们。所有图像都经过站内 `assets:shrink`，本次离线比较使用 [ImageMagick](https://github.com/ImageMagick/ImageMagick/releases/tag/7.1.2-39) 与 [SSIMULACRA2 的 Rust 实现](https://www.npmjs.com/package/@nrs-binding/ssimulacra2)。

从仓库根目录依次运行以下命令。本次在无显示设备的沙箱用官方 [Blender Python 模块 5.3.1](https://pypi.org/project/bpy/5.3.1/) 的后台 CPU 渲染器逐个执行同样的脚本。网页不包含渲染工具或其代码。

```sh
blender -b --python-exit-code 1 -P scripts/complex-mapping/street.py
blender -b --python-exit-code 1 -P scripts/complex-mapping/desk.py
TALL=1 blender -b --python-exit-code 1 -P scripts/complex-mapping/desk.py
node scripts/complex-mapping/press.mjs street table portrait
pnpm assets:shrink src/components/experiences/worlds/complex-mapping/art
```
