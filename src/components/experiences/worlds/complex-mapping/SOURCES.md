# 画里的人在看这幅画

资料查阅日为 2026-12-30。除列明的 Natural Earth 公有领域地理数据外，网页和论文只作事实、计算核对。没有使用埃舍尔作品、习作或研究团队的补图。

## 留白与补图

- B. de Smit、H. W. Lenstra Jr.，[The Mathematical Structure of Escher’s Print Gallery](https://pub.math.leidenuniv.nl/~smitbde/papers/2003-de_smit-lenstra-escher.pdf)，*Notices of the AMS* 50(4)，2003 年 4 月，446–451 页。446–448 页记载 1956 年石版画《画廊》（Prentententoonstelling，Print Gallery）中央的白斑内留有花押和签名。埃舍尔多次试画弯曲的方格，按格子转绘。四份习作每次放大 4 倍，未弯曲图案的线性周期是 4⁴ = 256 倍。另见 [Lenstra 保存的期刊原页](https://pub.math.leidenuniv.nl/~lenstrahw/PUBLICATIONS/2003a/art.pdf#page=1)。
- [莱顿大学数学研究所 2002 年 9 月通讯，转 8 月 24 日校方新闻稿](https://pub.math.leidenuniv.nl/~evertsejh/n2002-09.shtml)及[项目分工](https://pub.math.leidenuniv.nl/~smitbde/escherdroste/page_menu%3Dintro%26sub%3Dpeople.html)。2002 年夏天团队做出了补图与动画，按年份相减为 46 年。de Smit 与 Lenstra 领导项目，Joost Batenburg 编程，Hans Richter 与 Jacqueline Hofstra 补绘。补图是数学模型和画师共同给出的一个版本，原作仍留白。
- 论文 448–450 页对手绘网格的粗测为向内顺时针约 160°、缩小近 20 倍。446、450 页给出理想保角解，向内顺时针 157.6255960832…°，线性尺寸除以 22.5836845286…，两者都和 256 倍的平直图不同。

## 从画到纸带

依据论文 449–451 页及作者的[五步说明](https://pub.math.leidenuniv.nl/~smitbde/escherdroste/page_menu%3Dsteps.html)和[对称性说明](https://pub.math.leidenuniv.nl/~smitbde/escherdroste/page_menu%3Dsymmetry.html)。约定实轴向右，虚轴向上，逆时针为正。

令 Q 为平直图的外内直径比，L = ln Q。圆心除外，取 w = ln r + iθ，平直图在这个平面上有两个平移周期 L 和 2πi。让一圈错开 n 个完整图案，取 k = nL/(2π)，α = 1 − ik。把纸带乘 1/α，相当于转 atan k 并等比缩放到 1/√(1+k²)。因此单靠转角还不够。卷回后按 f(exp(α log z)) 反查平直图的颜色。改变对数分支时，α·2πi = nL + 2πi，恰好落在同色点。固定圈向、错开相邻一格才限定一个非零扣合角。

放大且逆时针转动的重复因子为 γ = exp(L/α)，向内则除以 γ。取论文的 Q = 256、n = 1，纸带转角约 41.42977°。本作是虚构街景，画框尺寸为构图选择，Q = 6，L ≈ 1.79175947。错一格时纸带转 15.91642°，缩至约 96.1663%，向内一层缩小 5.24361238 倍、顺时针转 27.07371°。模型测试从 Q 独立验算。局部保角仅指非奇点处的切线夹角，有限的方格边可以弯曲。

开场和落款选 n = 2。纸角的 w = exp((1 − i ln 6/π) log z) 从成画的点 z 反查未卷曲街景上的点 w。以当前取景中心、缩放和方向为坐标基准，平移已并入取景。第五步只允许扣上相邻的一格，角度范围为 0.024 至 0.48 弧度。靠近目标 0.012 弧度内或一次越过目标时吸合，着色器随即使用精确的整数周期。第六步先卷出 n = 1，再允许反向和错两格。范围和吸附容差是操作设计。

## 球面与地图

- 根据 [USGS 地图投影说明，第 64 页](https://pubs.usgs.gov/of/1991/0553a/report.pdf#page=64) 和 PROJ 的 [Mercator](https://proj.org/en/stable/operations/projections/merc.html)，单位正球上相对中央经线的横坐标为经差，纵坐标 M(φ) = asinh(tan φ) = ln tan(π/4 + φ/2)，逆式为 φ = atan(sinh M)。单位球在东西向每弧度长 cos φ，南北向每弧度长 1。投影的两向局部线性倍率均为 sec φ，面积倍率为 sec² φ，故保角而不保面积。极点在无穷远，取正方形世界图时纬度截止于 ±atan(sinh π) ≈ ±85.05112878°。
- [PROJ 的 Web Mercator](https://proj.org/en/stable/operations/projections/webmerc.html)说明，常用网页地图按椭球的长半轴选球半径，把椭球经纬度代入球面投影，对椭球而言并不严格保角。这里演示的是正球上的局部保角，ⓘ 说明网页地图近似。路口是示意，在岛的局部切平面上画两条相互垂直的直线，反投到球面为两条大圆弧，随岛一起转动、投影。两条道路是本作设计的图案，未使用实测道路数据。
- 沿西经 169° 剪开。[NASA/JPL 的白令海峡影像](https://science.nasa.gov/photojournal/diomede-islands-bering-straight/)中心为北纬 65.8°、西经 169°。以 [Natural Earth 1:50m 自然陆地](https://www.naturalearthdata.com/downloads/50m-physical-vectors/) 的 [GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson) 外环与这条经线逐段求交，经过白令海一带的岛屿（约北纬 63.18° 至 63.35°、52.86° 至 52.90°）和南纬 83° 以南的南极洲。没有切开亚欧或北美大陆。所有从北极到南极的经线都经过南极洲。东经 73° 至 135° 是本题指定的连续性测试范围，不是国界数据。底图不含国界、地名。
- 地球仪的初始视线指向东经 141°、北纬 44°，沿剪口下移时转向西经 169°，剪完转到对面东经 11°，恰为摊平地图的中央经线。格陵兰对比时再把画面移到大西洋。视角、剪刀轨迹和中间曲面都是本作的设计。摊开时向北的归一化高度由 sin φ 过渡为 M(φ)/π，纬圈宽度由 cos φ 过渡到 1。中间图形示意纸面伸展。地图与球面用同一幅原始底图实时反投影。
- [格陵兰统计局《Greenland in Figures 2026》，第 34 页](https://stat.gl/publ/EN/GF/2026/pdf/Greenland%20in%20Figures%202026.pdf#page=34)给出面积 2,166,086 平方千米，地理中心北纬 72°、西经 40°。[非洲联盟《The True Size of Africa》，2024 年第 33 页](https://au.int/sites/default/files/documents/44438-doc-AUE_2024_English_2.pdf#page=33)给出非洲面积约 3,037 万平方千米。相除约 14.02，画面取「约十四倍」，不以屏幕像素估算。
- 把海岸线在单位球上刚性转动，保留当地东西、南北方向，示范终点取西经 24° 的赤道。用 [JPL 地球平均半径 6371.0084 千米](https://ssd.jpl.nasa.gov/planets/phys_par.html)和球面三角形立体角独立核算，制图用的概化岸线约为 215.47 万平方千米，与统计面积相差约 0.52%。在同一成图比例下，整岛投影面积与自身球面面积之比，原位约 16.390，移到赤道约 1.010。岛有南北跨度，赤道上仅中心点的局部面积倍率正好为 1。见[球面模型](./atlas-model.ts)、[着色器](./atlas.glsl)和[面积与角度测试](./atlas-model.test.ts)。

## 本作的几何与显示范围

- [街景脚本](../../../../../scripts/complex-mapping/street.py)的相机位于 (0, −14, 3.42)，正对 y = 0 平面。该平面上，水平视野为 12 个场景单位，画面外圆半径为 6，店内挂画的圆孔半径为 1。两圆同心，灯笼宽度等线性尺寸在相邻两层间相差 6 倍。单位只服务于这幅画，不代表街道的实测尺寸。
- 为了用手拖动，取一张宽 6L、高 2π 的纸带作示意，沿用上面的对数坐标。自行构造连续变形 Bₐ(w) = (exp(aw) − 1)/a。a = 0 时按极限取 w，a = 1 时是平移后的指数映射。0 < a < 1 时，沿圆弧方向的角度范围为 2πa，逆变换是 log(1 + az)/a。导数 exp(aw) 不为零。切口初始张开全周的 3.3% 方便看清，纸被拉伸的程度是数学示意。
- 对缝时把上纸边的一盏灯笼对准纸带中点，平移不影响周期。另两种扣法取 n = −1 和 n = 2，分别反向错一格、同向错两格。后一种的纸带转角约 29.69761°，向内缩小约 3.86509 倍、顺时针转 44.17982°。方印表示一点附近的切向小格，按 z/α 转向和缩放，格子为便于辨认而放大。若把有限方格逐点变形，边会出现弧度。
- 合拢后，像素所在层由 ln r 的周期余数直接给出，不把上一次的画面缩成下一层。只在摊开时取六段。对数在圆心无定义，屏幕上小于一个像素的细节按采样覆盖范围滤色。计算与验算分别见 [着色器](./paper.glsl)、[几何模型](./complex-mapping-model.ts)和[单元测试](./complex-mapping-model.test.ts)。

## 放大镜、剪刀和声响

- [OpenStax《University Physics》第 3 卷 1.3 节](https://openstax.org/books/university-physics-volume-3/pages/1-3-refraction)给出折射定律。玻璃取 [SCHOTT N-BK7 数据表](https://media.schott.com/api/public/content/41e799d0bf874807a0bb8e702fbb75b5?v=54856406#page=1)的 d 线折射率 1.51680，空气近似为 1。以镜框模型的局部单位计，两球面半径均取 1.14，中心厚 0.084，提起后中面距桌面 0.565。这些尺寸为本作设计，不是实物测量。
- [光线追迹](./optics.glsl)按正交视角，在入射面、出射面各计算一次折射，最后与纸面求交。忽略色散和纸厚。近轴放大约 1.97 倍，离轴 0.277 处的像高与物高之比约 2.25。用独立的三角函数计算检查镜缘、镜心和小画是否完整可见。剪刀两片绕同一螺钉运动，五次剪合、翘边、碎纸和落影为操作示意。
- 声音由 Codex Sound 插件为本作生成，无引入的曲目、录音或采样库。取剪刀、纸擦桌面、纸卷松开、放大镜落木、远雨五份生成素材，扣合声单独截取剪刀原声中 1.345 至 1.600 秒的金属闭合。剪辑、均衡、循环接头和编码均在本地完成。共六份 AAC/M4A，48 kHz，合计 284,578 字节。远雨为 19.2 秒双声道循环，只在开始时淡入，手势只改变纸的声音。见[播放与触感](./sound.ts)。

## 素材、许可与复现

- 江南街景、人物、瓦、猫、衣物、船、手写公式、印章、木桌、灯光和工具均为本项目原创。脚本生成三维几何、光照、木纹和材质，未使用第三方模型、环境贴图或字体文件。项目代码和原创内容按仓库 [LICENSING.md](../../../../../LICENSING.md) 分别采用 AGPL-3.0-only、CC BY-NC 4.0，项目方保留另行商业授权的权利。生成音效由本项目制作使用，不含第三方授权素材。
- 地球底图取自 [Natural Earth II 1∶5000 万，带地形晕渲和水体，3.2.0](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-2/)。[原始压缩包](https://naturalearth.s3.amazonaws.com/50m_raster/NE2_50M_SR_W.zip)中 10800 × 5400 的 TIFF 经缩放、按水陆分色和海岸勾线成为 2560 × 1280 的 world.webp。
- 可移动轮廓使用同一机构的 [1∶5000 万国家边界](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/)，只取[原始 GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson)中 GRL 的 17 条环线，按 0.001° 量化，去掉各环重复的末点，保留 2,223 个顶点。[Natural Earth 使用条款](https://www.naturalearthdata.com/about/terms-of-use/)把栅格和矢量数据都置于公有领域，允许商业使用，免署名。信息来源中列出制图者。
- [建模与制版脚本](../../../../../scripts/complex-mapping/)以 Blender Cycles 后台渲染。street 和 alcove 来自同一张 4380 × 4380 的未变形原稿，alcove 取中央 40% 边长。table 和 portrait 是两种摆法的空桌，tools 是有透明孔的放大镜及两片独立剪刃。地球仪由[球面、子午圈与底座着色器](./atlas.glsl)实时成像。卷曲、嵌套、纸带伸展、折射、地球展开都没有预渲染帧。
- 加载用[横图](../../../../../public/assets/posters/complex-mapping.webp)和[竖图](../../../../../public/assets/posters/mobile/complex-mapping.webp)按[站内规格](../../../../../scripts/posters.mjs)隐藏控件后拍摄。其余尺寸按站内脚本生成。运行时分享重新绘制当前画布。图片经站内 `assets:shrink` 处理，离线比较使用 [ImageMagick](https://github.com/ImageMagick/ImageMagick/releases/tag/7.1.2-39) 和 [SSIMULACRA2 的 Rust 实现](https://www.npmjs.com/package/@nrs-binding/ssimulacra2)。

以下命令从仓库根目录依次运行。此次沙箱内使用官方 [Blender Python 模块 5.3.1](https://pypi.org/project/bpy/5.3.1/) 的后台 CPU 渲染器逐个执行相同脚本。渲染工具不随页面分发。

```sh
mkdir -p out/render out/geo
blender -b --python-exit-code 1 -P scripts/complex-mapping/street.py
blender -b --python-exit-code 1 -P scripts/complex-mapping/desk.py
TALL=1 blender -b --python-exit-code 1 -P scripts/complex-mapping/desk.py
TOOLS=1 blender -b --python-exit-code 1 -P scripts/complex-mapping/desk.py
node scripts/complex-mapping/press.mjs street table portrait tools
curl -fsSL https://naturalearth.s3.amazonaws.com/50m_raster/NE2_50M_SR_W.zip -o out/geo/natural.zip
unzip -p out/geo/natural.zip NE2_50M_SR_W/NE2_50M_SR_W.tif > out/geo/earth.tif
curl -fsSL https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson -o out/geo/countries.json
node scripts/complex-mapping/globe.mjs
pnpm assets:shrink src/components/experiences/worlds/complex-mapping/art
```

地理数据输入的 SHA-256 校验值如下，方便识别上游数据更新。最后一份陆地轮廓只用来核查剪口，不随网页加载。

```text
02ae944d9ee8a64ccacbd4f535220aac10b5c95e874118b6db8d6f07cea48e71  earth.tif
3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb  countries.json
e874b27a51d146452be360cafb3cc50c86001074a67d534113e6534682f9826b  ne_50m_land.geojson
```
