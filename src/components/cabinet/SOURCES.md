# 多宝格的依据

下列网页、论文、图录和站内模型均于 2027-01-01 查阅。横箱中的钱、钥匙和玻片共用实物尺度，竖屏重排格子仍用同一比例。仅摆轮组件放大、探空仪缩小。拿在手里的近景按可用画幅取景。

## 柜子

- 国立故宫博物院藏[紫檀龍紋櫃多寶格](https://digitalarchive.npm.gov.tw/Collection/Detail/62790?dep=U)和[紫檀嵌骨書几式多寶格](https://digitalarchive.npm.gov.tw/Collection/Detail/45163?dep=U)。参考隔间、高低错落的窗、门和屉如何组合。柜子、月洞、铜活、接榫和托座自行设计，未按馆藏复原。
- 国立故宫博物院藏[天府球琳盒（百什件）](https://digitalarchive.npm.gov.tw/Collection/Detail/1377?dep=U)长 25.0、宽 19.0、高 18.9 厘米，[紫檀嵌骨書几式多寶格](https://digitalarchive.npm.gov.tw/Collection/Detail/45162?dep=U)长 33、宽 14、高 31.5 厘米，[紫檀嵌寶箱](https://digitalarchive.npm.gov.tw/opendata/Pub/Detail/24278?dep=U&mode=full)长 34、宽 19.9、高 39.0 厘米。北京故宫[乾隆款雕漆百什件匣](https://www.dpm.org.cn/subject_zhaomengfu/influence/245858.html)为 40.7 × 24.7 × 29.8 厘米。取可放书桌的小型实例为参照，各件尺度不同。
- [正立面](./setting.json)按四分之一毫米制图，[箱盖](../../../scripts/cabinet/joinery.mjs)宽 (2 × 599 + 42) ÷ 4 = 310 毫米，深 (165 + 8) ÷ 4 = 43.25 毫米。含脚约高 200 毫米。专为小件做浅，背板离前沿 38.25 毫米。竖屏按两列重排，等大物件的比例不变。[书桌参照物](../../../scripts/cabinet/desk.mjs)是一支削短到 122 毫米、对边距 7 毫米的六角铅笔和一只口径约 8 厘米的茶盏，尺寸为设计取值。
- [加拿大文物保护研究所木器养护说明](https://www.canada.ca/en/conservation-institute/services/care-objects/furniture-wooden-objects-basketry/basic-care-furniture-objects-wood.html)指出光照损伤累积，深色木材可能褪色。按长期遮挡处保留较深原色的原理画[背板留痕](./traces.ts)。已有物件按在格内摆放的跨度取轮廓，假定旧摆法中钥匙侧转 36°、钱和摆轮后仰 31° 和 22°，属于构图选择。另七格取候选物的特征形状，适应格口，未定陈列比例。边缘扩散、明暗差及底板的少量灰尘用于提示形状，未按特定木种、照度或年数定量反演。
- [用光](./model.ts)取设备本地时钟。5 至 7 时从灯过渡到窗，14 至 18 时窗光逐渐变暖，18 至 20 时换成近灯。这是室内布光的选择，不按所在地经纬度计算日出日落。

## 黄铜钥匙

- 弹子锁的上、下弹子相接。五个接缝都落在锁芯与外壳的分界面，锁芯才能转。见[美国国家标准局 NBSIR 81-2233，§5.1.2](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nbsir81-2233.pdf#page=44)和站内[一把锁的依据](../experiences/worlds/lock/SOURCES.md)。排齐的是接缝，各下弹子的下端高低有别。
- [Schlage 维修手册第 12 页](https://commercial.schlage.com/content/dam/allegion-us-2/web-files/schlage/technical-documents/Schlage_Primus_Service_Manual_108482.pdf#page=12)给出齿位和深度。首齿距肩 0.231 英寸，齿距 0.1562 英寸即 3.96748 毫米，每档 0.015 英寸即 0.381 毫米。[英寸换算见 NIST](https://www.nist.gov/pml/owm/si-units-length)。
- 沿用[锁的原始齿形](../experiences/worlds/lock/model.ts)和[钥匙坯](../../../scripts/lock/mill.mjs)。从肩往尖依次取 2、8、3、7、4 档。厚 2.05 毫米，肩到尖 26.8 毫米。为这把纪念钥匙加长柄颈，通长定为 60 毫米，锁里的原钥匙及工作段齿位不动。柄、日纹和槽形均为站内设计。锁里原坯为银色，入柜时保留同一齿形，做成黄铜纪念件。磨痕、包浆按手指和牙口接触区自绘。

## 雪花玻片

- [Marienfeld 载玻片规格](https://www.marienfeld-superior.com/microscope-slides-thickness-approx-1-mm.html)列出符合 DIN ISO 8037-1 的一款产品，约 76 × 26 毫米，厚 1 ± 0.05 毫米。取两片各厚 1 毫米，留约 0.25 毫米的缝，边缘纸签写获取当日的本地日期。
- 晶体沿用[雪花的资料与简化](../experiences/worlds/snowflake/SOURCE.md)、[天气编码](../experiences/worlds/snowflake/life.ts)和[原生长程序](../experiences/worlds/snowflake/grower.ts)。生长模型参考 [Gravner 与 Griffeath 的六角格点工作](https://www.math.ucdavis.edu/~gravner/papers/h2l.pdf)。取原世界的 30 分钟模拟历程、半径 360 格。天气每分钟两个字符，最后一组延续到结束。用最终十二分之一扇区的结冰格点和冰量展开整片。相同输入能复现相同形状，不能保证全球唯一。开发样片由同一程序预先长好。
- 冰对 550 纳米可见光的折射率取 1.311，见 [Warren 与 Brandt 2008](https://www.atmos.washington.edu/ice_optical_constants/) 的[数据表](https://www.atmos.washington.edu/ice_optical_constants/IOP_2008_ASCIItable.dat)中 0.5500 微米一行。两片实物尺寸的玻璃间留的是按片幅铺开的雪晶微距影像，冰晶在自然界的尺寸并非 26 毫米。表面棱脊、厚度起伏和反射是视觉示意。柱状晶沿主轴投影。玻片是虚拟留样，现实中室温下无法这样保存冰晶。

## 摆轮与游丝

- 瑞士高级制表基金会对[摆轮](https://www.hautehorlogerie.org/en/watches-and-culture/watchmaking-knowledge/encyclopedia/balance)和[游丝](https://www.hautehorlogerie.org/en/watches-and-culture/watchmaking-knowledge/encyclopedia/balance-spring)的说明。游丝外端固定，内端随摆轴往复。沿用[站内机芯](../experiences/worlds/watch-movement/SOURCES.md)的 4 赫兹设定，完整往复每秒 4 次，半摆每秒 8 次，每小时 28,800 次。可对照 [IWC 的 4 赫兹机芯资料](https://press.iwc.com/ingenieur-perpetual-calendar-41-titanium-en/)。
- [站内机芯建模脚本](../../../scripts/watch-movement/build.py)和[原游丝](../experiences/worlds/watch-movement/hairspring.ts)是造型基准。轮缘直径 9.1 毫米，厚 0.5 毫米，三辐、十八枚配重，游丝从半径 0.52 到 2.95 毫米，约 11.57 圈。未指认某一品牌的表。
- 格内组件标称外径 9.77 毫米，摆放跨度 43.5 毫米，约为原件的 4.45 倍。为看清动作，手中摆幅简化为约 ±39°。滴答声示意擒纵机构的节拍，游丝的外桩保持固定。单独拆下的组件失去擒纵补充的能量会停，不能自行走时。

## 崇宁通宝

- [中国国家博物馆《崇宁通宝》](https://www.chnmuseum.cn/zp/zpml/hb/202202/t20220228_253759.shtml)记铸于宋徽宗崇宁年间，即 1102 至 1106 年，见青铜和铁两种。钱文为瘦金体楷书，按上、右、下、左旋读为“崇宁通宝”。当十铜钱常见直径 3.4 至 3.61 厘米，重 10.2 至 16.3 克。本件按青铜当十钱量级建模。
- [上海财经大学商学博物馆的藏品记录](https://archives.sufe.edu.cn/33/aa/c12698a209834/page.htm)给出直径 3.43 厘米、重 11.9 克。这件实测 34.3 毫米，与国博范围相符。本次选国博所列区间内的 35 毫米重做外郭，未模拟重量。参看国博[正背面图](https://www.chnmuseum.cn/zp/zpml/hb/202202/P020220817353372038566.jpg)，正面手写笔路做浮雕，背面素面，有外郭和方穿内郭。方穿、厚度、笔势和锈斑是自绘近似，未查到这枚藏品的精确穿径和厚度。
- 故宫博物院[张择端《清明上河图》卷](https://www.dpm.org.cn/vr/stone-moat/wyd_17.html)用“虹桥”称画中桥。画面没有桥名，详见站内[桥上这一站](../experiences/worlds/qingming-scroll/content.ts)。故宫刊载的[年代研究](https://www.dpm.org.cn/study_detail/100189.html)还讨论了约 1070 年的可能性。只说“差不多那时候的钱”，不把铸年当画作年代，也不说画中出现过这枚钱。

## 下投式探空仪

- 选用 NCAR 的 NRD41。[NCAR AVAPS 型号表](https://www.eol.ucar.edu/content/avaps-dropsondes)列直径 4.5 厘米、长度 30.5 厘米、质量 169 克、方伞 20 × 20 厘米。模型筒径 45 毫米，筒身连帽长 305 毫米，伞口四角间的边长 200 毫米。[NCAR 结构说明](https://www.eol.ucar.edu/our-services/education-outreach/what-dropsonde)记方锥伞高 6 英寸，取 152.4 毫米。伞布褶皱在此基础上另加。含悬线到伞口的设计总长 684 毫米，柜内此段横排取 97.25 毫米、竖排取 95.5 毫米，约为原件的七分之一。
- [NCAR 系统说明](https://www.eol.ucar.edu/observing_facilities/avaps-dropsonde-system)和 [Vaisala NRD41 技术页第 1 页](https://docs.vaisala.com/api/khub/documents/xFqIJ3AzmQb3A1csocKwLQ/content)用于核对纸筒、传感器开口、顶帽、伞形和悬线。仪器离机后靠伞减速、稳定，下落中量气压、温度和湿度，用 GPS 运动信息推算水平风，向飞机回传。伞孔、折缝、线长和电路板未查到加工图，按外观示意。
- 站内[台风眼的测风模型](../experiences/worlds/typhoon-eye/SOURCE.md)按 [Hsu 等，2019](https://doi.org/10.1029/2018GL081574)取鲇鱼台风最大风速半径 14 公里、风速 75 米每秒。画面显示模拟值。柜中现代探空仪用于说明测风方法，不主张当次观测使用了 NRD41。

## 备选实物

[选物表](./PLAN.md#供挑选的实物)只取实物资料，不使用馆藏图片、唱片音频、商标、原厂图纸或原物扫描件。下表与选物表均于 2027-01-01 核对。长度换算采用上引 NIST 英寸定义。馆藏尺寸指具体一件，商品尺寸指指定型号，自然物用范围或论文样本值。木上的影子仅提示轮廓。

| 对应世界 | 依据与取值 | 一手资料 |
| --- | --- | --- |
| sewing-machine | 一把绣花小剪，长 90 毫米 | [Prym 绣剪](https://www.prym.com/en/embroidery-scissors-super-fine-9cm) |
| teeth | 一颗下颌第一乳磨牙标本，样本平均冠长 4.87 毫米，近中根长 9.68 毫米 | [乳磨牙锥形束 CT 研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC8237822/) |
| bee-swarm | 一只西方蜜蜂工蜂的干标本，体长 12 至 15 毫米 | [宾州州立大学昆虫资料](https://extension.psu.edu/the-bumble-bee-lifestyle) |
| power-grid | 一只 E10 小钨丝灯泡，最大直径 11.5 毫米，全长不超过 24 毫米 | [Barthelme 小球泡图纸](https://www.barthelme.de/shared/download/katalog/Barthelme-Spezialleuchtmittel-Katalog.pdf#page=79) |
| vegetation-atlas | 一枚压平的银杏叶，作落叶树叶形对照，叶长约 51 至 76 毫米 | [北卡州立大学银杏条目](https://plants.ces.ncsu.edu/plants/ginkgo-biloba/) |
| ear | 一支刻着 A 的钢音叉，长 104 毫米，宽 12 毫米 | [英国科学博物馆群 co77837](https://collection.sciencemuseumgroup.org.uk/objects/co77837/tuning-fork) |
| electric-car | 一枚低压附件用的插片保险丝，19.1 × 18.8 × 5.1 毫米 | [Littelfuse 287 ATOF 图纸](https://www.littelfuse.com/assetdocs/littelfuse_datasheet_287_atof_r2.7.pdf?assetguid=43dcdce8-8ca2-426f-8998-7e566f048d40#page=2) |
| phone-elements | 一片旧手机里的 nano-SIM，标称 12.3 × 8.8 × 0.67 毫米 | [ETSI TS 102 221，4FF](https://www.etsi.org/deliver/etsi_ts/102200_102299/102221/17.02.00_60/ts_102221v170200p.pdf#page=23) |
| ev-battery | 一节 21700 圆柱电芯，P42A 规格书上限为直径 21.55 毫米、高 70.15 毫米 | [Molicel P42A 规格书](https://www.molicel.com/wp-content/uploads/%E7%84%A6%E9%BB%9E%E7%94%A2%E5%93%81INR21700P42A_1.7_Product-Data-Sheet-of-INR-21700-P42A-80092.pdf#page=1) |
| car-teardown | 一支老式汽油机火花塞，取 Champion 16 型，约长 78 毫米、宽 27 毫米 | [英国科学博物馆群 co26574](https://collection.sciencemuseumgroup.org.uk/objects/co26574/champion-spark-plug-type-16-1931-1939-spark-plug) |
| moon-voyage | 一枚阿波罗 14 号月面激光测距阵列的同型熔融石英角锥，单枚口径 38 毫米 | [NASA 月面实验目录](https://ntrs.nasa.gov/api/citations/19750024088/downloads/19750024088.pdf#page=7) |
| hospital | 一支干净的空采血管，管径 13 毫米，长 75 毫米 | [BD Vacutainer 367862](https://www.bd.com/en-us/products-and-solutions/products/product-page.367862) |
| pond-drop | 一片留着水痕的盖玻片，18 × 18 毫米，厚 0.16 至 0.19 毫米 | [Corning 2850-18](https://ecatalog.corning.com/life-sciences/b2b/KR/en/Glassware/Cover-Glass/Corning%C2%AE-Square-%231%C2%BD-Cover-Glass/p/2850-18) |
| rainbow | 一块分光用的等边三棱镜，PS852 底边和棱高都是 25 毫米 | [Thorlabs PS852](https://www.thorlabs.com/catalogpages/Obsolete/2016/PS864.pdf#page=2) |
| black-hole-flyby | 一块和观测站同用途的记录硬盘，以 Exos X18 为例，147 × 101.85 × 26.1 毫米 | [MIT 海斯塔克天文台](https://www.haystack.mit.edu/astronomy/astronomy-projects/event-horizon-telescope/)、[Seagate Exos X18 规格表](https://www.seagate.com/www-content/datasheets/pdfs/exos-x18-channel-DS2045-3-2102US-en_US.pdf#page=2) |
| eclipses | 一块日冕玻璃正片，取索布拉尔 1919 年日全食为例，10 × 12 英寸，约 254 × 305 毫米 | [英国科学博物馆群 co56627](https://collection.sciencemuseumgroup.org.uk/objects/co56627/glass-positive-photograph-of-total-solar-eclipse-black-and-white-transparency-solar-eclipse) |
| turbofan-engine | 一片镍合金涡轮叶片，240 × 40 × 20 毫米 | [英国科学博物馆群 co8091731](https://collection.sciencemuseumgroup.org.uk/objects/co8091731/turbine-blade-made-of-nickel) |
| radio-spectrum | 一支可拧下的短 Wi-Fi 天线，ANT-2.4-CW-RCS 长 53.5 毫米，宽 16.6 毫米 | [TE 天线规格](https://www.te.com/en/product-L9000029-01.html) |
| eye | 一片验光箱里的黄铜遮眼片，直径 38 毫米 | [英国科学博物馆群 co153094](https://collection.sciencemuseumgroup.org.uk/objects/co153094/trial-case-trial-lenses) |
| heartbeat | 一枚早期球笼式人工心脏瓣膜，藏品中较大一枚直径 35 毫米，高 32 毫米 | [英国科学博物馆群 co161488](https://collection.sciencemuseumgroup.org.uk/objects/co161488/mitral-and-aortic-replacement-heart-valves-1960s) |
| campfire | 一盒木皮抽屉火柴，盒身 71 × 50 × 25 毫米 | [英国科学博物馆群 co159307](https://collection.sciencemuseumgroup.org.uk/objects/co159307/matchbox-rectangular-slide-in-chipwood-drawer) |
| volcano | 一颗多孔的火山砾，粒径 2 至 64 毫米，拟选 22 毫米 | [美国地质调查局火山碎屑分级](https://www.usgs.gov/media/images/kilauea-lava-fountaining-episode-tephra-clast-sizes) |
| tshirt-world | 一枚一欧元硬币，直径 23.25 毫米，边厚 2.33 毫米 | [欧洲央行硬币规格](https://www.ecb.europa.eu/euro/pdf/material/A4_Gate_text_EN_web.pdf#page=3) |
| kakeya-needle | 一根有针眼的五号缝衣针，直径 0.8 毫米，长 40 毫米 | [Prym 11212890](https://www.prym.com/en/sewing-needles-sharps-no.-5-0.80-x-40mm-11212890) |
| photon | 一块装在方框里的双缝光阑，框 50 × 50 毫米，缝距 0.25 毫米 | [Leybold 46984](https://www.leybold-shop.com/physics/physics-experiments/optics/wave-optics/diffraction/diffraction-at-a-double-slit-and-multiple-slits/diaphragm-with-3-double-slits-of-different-slit-widths-46984.html) |
| deep-dive | 一小瓶海沟底泥样，拟制留样，20 毫升瓶，外径 28 毫米，高 57 毫米 | [DWK KIMBLE 60811B-5](https://www.dwk.com/kimble-clear-sample-vial-20-ml-with-attached-black-phenolic-cap-and-ptfe-faced-white-rubber-liner-60811b-5) |
| euv-lithography | 一块反射式掩模基板，方形基板边长约 150 毫米 | [AGC 掩模基板开发记](https://www.agc.com/en/innovation/pickup/electronics.html) |
| earth-spin-orbit | 一只可折叠的口袋日晷，直径 60 毫米 | [格林尼治皇家博物馆口袋日晷](https://shop.rmg.co.uk/products/pocket-sundial) |
| ukulele | 一根绕起来的透明尼龙 A 弦，EJ65S 的 A 弦线径 0.024 英寸，约 0.61 毫米 | [D’Addario EJ65S 弦规](https://www.daddario.com/collections/ukulele-strings/products/ej65s-pro-arte-custom-extruded-ukulele-strings-soprano) |
| solar-system | 一张旅行者金唱片的同尺寸复制品，直径 12 英寸，约 305 毫米 | [NASA 旅行者金唱片](https://science.nasa.gov/image-detail/voyager-gold-record-front/) |

火花塞按 1931 至 1939 年的馆藏件选形，借用同一套点火原理，未指认车里装的型号。对照 [NGK BKR6E 参数](https://www.ngkntk.com/part-finder/quad-atv/spark-plugs/kazuma/jaguar-bkr6e-2-500/) 所列 14 毫米、19 毫米分别是螺纹直径和长度，不能拿来当整支的外廓。

银杏作落叶树的对照叶，不指定长白山样地的树种。小保险丝取低压附件用件，不能代替驱动电池的高压保护。三棱镜与雨滴都能分色，副虹还依赖水滴内部的再次反射。石英角锥取月面测距阵列同型元件，原阵列留在月球。观测黑洞确实用硬盘运数据，外形采用同类硬盘示例，未核实当年驱动器料号。底泥仅拟用样品瓶装，未声称采自具体海沟站位。玻璃正片和唱片只列实物尺寸和外观想法。

## 制作和许可

网格、木纹与光照、背板轮廓、灰印、桌上器物、日纹、字迹、铜锈、伞布、声音和空柜首帧均在本项目内生成。图录、论文和产品照只供核对，没有嵌入照片、扫描字形、外部环境贴图、录音或音乐。柜体与藏品的[建模脚本](../../../scripts/cabinet/build.mjs)使用项目已有的 [Three.js](https://github.com/mrdoob/three/blob/dev/LICENSE) 和 [meshoptimizer](https://github.com/zeux/meshoptimizer/blob/master/LICENSE.md)，二者均为 MIT。本站原有模型和本次原创成果依[项目许可说明](../../../LICENSING.md)管理。

在仓库根目录用 Node 24 运行 `node scripts/cabinet/build.mjs` 重建压缩网格和开发样片。柜体或镜头有变时，用 `node scripts/cabinet/posters.mjs <预览端口> <Playwright连接地址>` 从空柜重新取三种构图的首帧。交付网格反量见 [stock.test.ts](./stock.test.ts)。
