# 多宝格的依据

下列网页、论文、图录和站内模型均于 2027-01-01 查阅。尺寸写的是建模时的实物尺度。柜中各件按格子分别缩放，拿到手里再按屏幕缩放，不能靠它们在画面上的相对大小判断实物大小。

## 柜子

- 国立故宫博物院藏[紫檀龍紋櫃多寶格](https://digitalarchive.npm.gov.tw/Collection/Detail/62790?dep=U)和[紫檀嵌骨書几式多寶格](https://digitalarchive.npm.gov.tw/Collection/Detail/45163?dep=U)。参考隔间、高低错落的窗、门和屉如何组合。柜子、月洞、铜活、接榫和托座自行设计，未按馆藏复原。
- [两张正立面](./setting.json)以毫米排布。横柜两侧板内沿相距 1000，竖柜 500。柜身深 165，背板前面离前沿 153。横竖两种排法各有十二处开口，门、抽屉只参与构图。灰尘沿假想物件接地面的边缘积聚，形状做了简化。
- [用光](./model.ts)取设备本地时钟。5 至 7 时从灯过渡到窗，14 至 18 时窗光逐渐变暖，18 至 20 时换成近灯。这是室内布光的选择，不按所在地经纬度计算日出日落。

## 黄铜钥匙

- 弹子锁的上、下弹子相接。五个接缝都落在锁芯与外壳的分界面，锁芯才能转。见[美国国家标准局 NBSIR 81-2233，§5.1.2](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nbsir81-2233.pdf#page=44)和站内[一把锁的依据](../experiences/worlds/lock/SOURCES.md)。排齐的是接缝，各下弹子的下端高低有别。
- [Schlage 维修手册第 12 页](https://commercial.schlage.com/content/dam/allegion-us-2/web-files/schlage/technical-documents/Schlage_Primus_Service_Manual_108482.pdf#page=12)给出齿位和深度。首齿距肩 0.231 英寸，齿距 0.1562 英寸即 3.96748 毫米，每档 0.015 英寸即 0.381 毫米。[英寸换算见 NIST](https://www.nist.gov/pml/owm/si-units-length)。
- 沿用[锁的原始齿形](../experiences/worlds/lock/model.ts)和[钥匙坯](../../../scripts/lock/mill.mjs)。从肩往尖依次取 2、8、3、7、4 档。厚 2.05 毫米，肩到尖 26.8 毫米，柄、日纹和槽形都是站内设计。锁里原坯为银色，入柜时保留同一齿形，做成黄铜纪念件。磨痕、包浆按手指和牙口接触区自绘。

## 雪花玻片

- [Marienfeld 载玻片规格](https://www.marienfeld-superior.com/microscope-slides-thickness-approx-1-mm.html)列出符合 DIN ISO 8037-1 的一款产品，约 76 × 26 毫米，厚 1 ± 0.05 毫米。取两片各厚 1 毫米，留约 0.25 毫米的缝，边缘纸签写获取当日的本地日期。
- 晶体沿用[雪花的资料与简化](../experiences/worlds/snowflake/SOURCE.md)、[天气编码](../experiences/worlds/snowflake/life.ts)和[原生长程序](../experiences/worlds/snowflake/grower.ts)。生长模型参考 [Gravner 与 Griffeath 的六角格点工作](https://www.math.ucdavis.edu/~gravner/papers/h2l.pdf)。取原世界的 30 分钟模拟历程、半径 360 格。天气每分钟两个字符，最后一组延续到结束。用最终十二分之一扇区的结冰格点和冰量展开整片。相同输入能复现相同形状，不能保证全球唯一。开发样片由同一程序预先长好。
- 冰对 550 纳米可见光的折射率取 1.311，见 [Warren 与 Brandt 2008](https://www.atmos.washington.edu/ice_optical_constants/) 的[数据表](https://www.atmos.washington.edu/ice_optical_constants/IOP_2008_ASCIItable.dat)中 0.5500 微米一行。雪晶放大，表面棱脊、厚度起伏和反射是视觉示意。柱状晶沿主轴投影。玻片是虚拟留样，现实中室温下无法这样保存冰晶。

## 摆轮与游丝

- 瑞士高级制表基金会对[摆轮](https://www.hautehorlogerie.org/en/watches-and-culture/watchmaking-knowledge/encyclopedia/balance)和[游丝](https://www.hautehorlogerie.org/en/watches-and-culture/watchmaking-knowledge/encyclopedia/balance-spring)的说明。游丝外端固定，内端随摆轴往复。沿用[站内机芯](../experiences/worlds/watch-movement/SOURCES.md)的 4 赫兹设定，完整往复每秒 4 次，半摆每秒 8 次，每小时 28,800 次。可对照 [IWC 的 4 赫兹机芯资料](https://press.iwc.com/ingenieur-perpetual-calendar-41-titanium-en/)。
- [站内机芯建模脚本](../../../scripts/watch-movement/build.py)和[原游丝](../experiences/worlds/watch-movement/hairspring.ts)是造型基准。轮缘直径 9.1 毫米，厚 0.5 毫米，三辐、十八枚配重，游丝从半径 0.52 到 2.95 毫米，约 11.57 圈。未指认某一品牌的表。
- 为看清动作，手中摆幅简化为约 ±39°。滴答声示意擒纵机构的节拍，游丝的外桩保持固定。单独拆下的组件失去擒纵补充的能量会停，不能自行走时。

## 崇宁通宝

- [中国国家博物馆《崇宁通宝》](https://www.chnmuseum.cn/zp/zpml/hb/202202/t20220228_253759.shtml)记铸于宋徽宗崇宁年间，即 1102 至 1106 年，见青铜和铁两种。钱文为瘦金体楷书，按上、右、下、左旋读为“崇宁通宝”。当十铜钱常见直径 3.4 至 3.61 厘米，重 10.2 至 16.3 克。本件按青铜当十钱量级建模。
- [上海财经大学商学博物馆的藏品记录](https://archives.sufe.edu.cn/33/aa/c12698a209834/page.htm)给出直径 3.43 厘米、重 11.9 克。模型采用该直径，即 34.3 毫米，未模拟重量。参看国博[正背面图](https://www.chnmuseum.cn/zp/zpml/hb/202202/P020220817353372038566.jpg)，正面手写笔路做浮雕，背面素面，有外郭和方穿内郭。方穿、厚度、笔势和锈斑是自绘近似，未查到这枚藏品的精确穿径和厚度。
- 故宫博物院[张择端《清明上河图》卷](https://www.dpm.org.cn/vr/stone-moat/wyd_17.html)用“虹桥”称画中桥。画面没有桥名，详见站内[桥上这一站](../experiences/worlds/qingming-scroll/content.ts)。故宫刊载的[年代研究](https://www.dpm.org.cn/study_detail/100189.html)还讨论了约 1070 年的可能性。只说“差不多那时候的钱”，不把铸年当画作年代，也不说画中出现过这枚钱。

## 下投式探空仪

- 选用 NCAR 的 NRD41。[NCAR AVAPS 型号表](https://www.eol.ucar.edu/content/avaps-dropsondes)列直径 4.5 厘米、长度 30.5 厘米、质量 169 克、方伞 20 × 20 厘米。模型筒径 45 毫米，筒身连帽长 305 毫米，伞口四角间的边长 200 毫米。[NCAR 结构说明](https://www.eol.ucar.edu/our-services/education-outreach/what-dropsonde)记方锥伞高 6 英寸，取 152.4 毫米。伞布褶皱在此基础上另加。
- [NCAR 系统说明](https://www.eol.ucar.edu/observing_facilities/avaps-dropsonde-system)和 [Vaisala NRD41 技术页第 1 页](https://docs.vaisala.com/api/khub/documents/xFqIJ3AzmQb3A1csocKwLQ/content)用于核对纸筒、传感器开口、顶帽、伞形和悬线。仪器离机后靠伞减速、稳定，下落中量气压、温度和湿度，用 GPS 运动信息推算水平风，向飞机回传。伞孔、折缝、线长和电路板未查到加工图，按外观示意。
- 站内[台风眼的测风模型](../experiences/worlds/typhoon-eye/SOURCE.md)按 [Hsu 等，2019](https://doi.org/10.1029/2018GL081574)取鲇鱼台风最大风速半径 14 公里、风速 75 米每秒。画面显示模拟值。柜中现代探空仪用于说明测风方法，不主张当次观测使用了 NRD41。

## 制作和许可

网格、木纹与光照、灰印、日纹、字迹、铜锈、伞布、声音和空柜首帧均在本项目内生成。图录、论文和产品照只供核对，没有嵌入照片、扫描字形、外部环境贴图、录音或音乐。柜体与藏品的[建模脚本](../../../scripts/cabinet/build.mjs)使用项目已有的 [Three.js](https://github.com/mrdoob/three/blob/dev/LICENSE) 和 [meshoptimizer](https://github.com/zeux/meshoptimizer/blob/master/LICENSE.md)，二者均为 MIT。本站原有模型和本次原创成果依[项目许可说明](../../../LICENSING.md)管理。

在仓库根目录用 Node 24 运行 `node scripts/cabinet/build.mjs` 重建压缩网格和开发样片。柜体或镜头有变时，用 `node scripts/cabinet/posters.mjs <预览端口> <Playwright连接地址>` 从空柜重新取三种构图的首帧。交付网格反量见 [stock.test.ts](./stock.test.ts)。
