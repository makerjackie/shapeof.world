# 下潜一万米 · 资料与模型

以下链接均于 2026-12-29 查阅。场景从海面下潜到这次坐底的 10,909 米，最后抛载上浮。下潜时间、水平距离和部分垂直间隔经过压缩。海水透明度、鲸落位置和动物相遇用于解释过程，未使用航次实测轨迹、当地光谱剖面、实拍影像或现场录音。

## 奋斗者号

| 采用的事实 | 依据 |
| --- | --- |
| 长 10.3 米、宽 3.2 米、高 4.4 米 | [中科院深海所，Scientific Instruments，Fendouzhe 栏](https://english.idsse.cas.cn/research/dset/ddt/scientific_instruments/) |
| 2020 年 11 月 10 日在马里亚纳海沟挑战者深渊坐底 10,909 米 | [中科院声学所，海试记录](https://ioa.cas.cn/webold/kxcb/kpgz/202011/t20201129_5803371.html)和[中科院深海所，运行记录](https://idsse.cas.cn/ptzb/qshq/202608/t20260806_8259330.html) |
| 白色上壳、绿色下壳、橙红色艇背，前部采样架的装载会改变 | [深海所设备照](https://idsse.cas.cn/ptzb/qshq/202608/t20260806_8259330.html)、[新华社侧面照片](https://www.xinhuanet.com/photo/2021-02/22/c_1127124034_9.htm)和[海试组图](https://www.xinhuanet.com/politics/2020-11/28/c_1126797337.htm) |
| 三个观察窗，艇首有成组灯具和摄像头，机械手收在采样篮两侧 | [中国科学院大科学装置，奋斗者号前视及斜视照片](https://lssf.cas.cn/en/facilities/ese/hov/equipment/202506/t20250611_5072549.html) |
| 三人乘艇，落底的沉积物先扬起再落下 | [中国科学院，万米海试报道](https://www.cas.cn/zt/kjzt/fdzhwmhs/fdzh_mtbd/202011/t20201130_4768760.html)记载人数、日期和将近四小时的下潜，[沈阳自动化研究所，潜航员赵洋的回忆](https://www.sia.cas.cn/xwzx/mtjj/202606/t20260601_8211736.html)记载了沉积物的运动。泥云的颜色、速度、2.8 秒的动画和其后 3 秒的静候是叙事安排。 |
| 携带两组压载铁，抛载后重力减小，艇靠正浮力上升 | [中国科学院，浮力材料与压载系统](https://www.cas.cn/cm/202506/t20250609_5072181.shtml)。两侧压载的位置、分块和脱离动作是外观示意，未模拟海水泵微调。 |
| 两套液压机械手，各有七个关节，可作六自由度运动 | [中科院，研制团队介绍机械手和云台](https://ecas.cas.cn/dtfb/mtgz/202101/t20210116_4938638.html) |

三轴外包尺寸按整艇参数约束，含艇首采样架、尾推和顶部构件。图中省略了吊放装置、标志和字样。艇壳用分站截面放样，观察窗锥面、推力通道及桨叶、铰链、夹爪、缆线、各灯光轴和面板缝的具体尺寸均从公开外观推定。没有原厂 CAD、配光曲线或油漆反射谱。机械手表现收拢姿态，未复原关节运动学。**红色采样箱是辨色用的示意载荷**，不代表这次海试携带的物品。艇背的橙红涂层也会变暗，工作灯只照亮前方的近物。

## 光路和颜色

`model.ts` 按红、绿、蓝三个代表波长存数，单位均为 m⁻¹。各项的物理意义不同。

| 波长 | 清澈大洋 I 型下行辐照度衰减系数 Kd | 纯水吸收系数 a | 短程直射光用的 a + b |
| --- | ---: | ---: | ---: |
| 625 nm | 0.3174 | 0.2834 | 0.3204 |
| 550 nm | 0.0640 | 0.0565 | 0.0935 |
| 475 nm | 0.0184 | 0.0114 | 0.0484 |

- **海面到艇。** 取 Austin 与 Petzold 的 Jerlov I 型数据，见 [Mobley，Light and Water，第 3 章表 3.15](https://misclab.umeoce.maine.edu/education/Light%26Water/D%3A/PAPER/Chapter3.pdf#page=71)。假设各层均匀，用 `E(z)/E(0) = exp(−Kd·z)`。Kd 已包含水柱对下行光的综合影响。深度读数取艇壳顶部附近为参考，着色时再计入各点低于该面的距离。参考面下潜 18 米时，三波段分别剩约 0.33%、31.60%、71.81%。到 200 米蓝波段剩约 2.52%，到 1,000 米约为初始值的 1.02 × 10⁻⁸。这些是各波段照度比，屏幕像素还经过曝光、反射和色彩映射。
- **艇灯到物体、物体到镜头。** 采用 [Pope 与 Fry，Applied Optics 36，8710–8723，1997](https://doi.org/10.1364/AO.36.008710) 的[纯水吸收数据](https://omlc.org/spectra/water/data/pope97.txt)，原表 cm⁻¹ 乘 100 换成 m⁻¹。散射系数 b 取 Petzold 清澈大洋样本在 514 nm 附近的 0.037 m⁻¹，见 [Mobley，第 3 章表 3.11](https://misclab.umeoce.maine.edu/education/Light%26Water/D%3A/PAPER/Chapter3.pdf#page=53)。三波段共用此 b，未分解溶解物和浮游生物的吸收。按 `T(d) = exp[−(a+b)·d]` 计算直射光路，例如 2.4 米后红波段仍有约 46.35% 的直射光。这一比例只描述介质透射，灯还有方向性和距离平方衰减。
- **如何读图。** [NOAA 关于水下可见光的说明](https://oceanservice.noaa.gov/facts/light_travel.html)指出，200 米以深很少还有显著日光，极清水中微光可到约 1,000 米。水型、太阳高度和观察条件都会改变消色深度。18 米是便于比较的停靠点，红光沿途连续减少，没有在某个深度瞬间消失。
- **画面近似。** `water.ts` 对相机射线与灯锥相交的区间做五点单次散射积分，物体表面截断光程。`paint.ts` 使用烘焙的日照可见度与天空遮蔽、粗糙度和高光模型。波面、云、折射光斑、日光束形状和海雪密度为程序生成。相机对近景做白平衡，对逐渐消失的日光增加曝光，随后混合三个波段并映射到屏幕。图中的亮度、灯功率、光束边界、散景和适应速度均为近似，无法反推照度或裸眼能见度。

## 冠水母和深度刻度

| 画面 | 依据和取舍 |
| --- | --- |
| 深海冠水母 *Atolla wyvillei* | [Naturalis 物种条目](https://ns-zooplankton.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?id=131575)记录白天开放海区约 500 至 1,500 米，伞径可达 150 毫米，典型个体有 22 根触手、交替分布的 22 个感觉器、44 处伞缘增厚和 8 个生殖腺。模型取伞径约 12 厘米，用冠沟、缘瓣、折叠囊和一根较长触手表现。[MBARI 对冠水母属的记录](https://www.mbari.org/animal/deep-sea-crown-jelly/)给出的深度范围更宽，为 500 至 5,000 米。 |
| 伞缘闪光 | [WHOI 的冠水母介绍](https://www.whoi.edu/ocean-learning-hub/ocean-facts/atolla-jellyfish/)和 [NOAA Ocean Exploration 的 Medusa 说明](https://oceanexplorer.noaa.gov/wp-content/uploads/2025/04/medusa-lander-exploration-notes.pdf)描述了红色组织、蓝色闪光及环绕传播的警戒信号。光点位置、闪光速度、发光强度和游动周期为示意。镜头在约 800 至 1,400 米的一段对焦到近处的水母，压缩了相遇过程，未暗示同一个体伴游数百米。 |
| 水肺潜水纪录 | [吉尼斯世界纪录复核](https://www.guinnessworldrecords.com/news/announcement/deepest-scuba-dive)确认 Ahmed Gabr 下潜 332.35 米，画面的米数显示取整。 |
| 水层闪光 | [Martini 与 Haddock，Scientific Reports 7，45750，2017](https://www.nature.com/articles/srep45750)在加州外海样本中估计约 76% 的观测个体具发光能力。此比例不能外推为全球所有海洋物种的比例。[机械刺激发光观测](https://usglobec.whoi.edu/newsletter/news.pdf.files/news4.pdf#page=11)和 [MBARI 闪光实验](https://www.mbari.org/news/flash-dance-identifying-marine-organisms-by-their-glow/)是手划水层效果的依据。散点只表示受扰时的瞬时发光，不指认物种。 |
| 帝企鹅 | [澳大利亚南极计划的野外记录](https://www.antarctica.gov.au/science/publications/southern-ocean-ecosystems/13095/)中一次下潜达到 564 米。刻度是独立的深度参照，不代表当地有帝企鹅，也不主张这是物种极限。 |
| 抹香鲸 | [Guerra 等，2017](https://www.sciencedirect.com/science/article/pii/S0967063717301218)在新西兰凯库拉海底峡谷记录六头雄鲸共 28 次下潜，觅食范围为 284 至 1,433 米。采用该组觅食记录的深端。 |
| 泰坦尼克号 | [伍兹霍尔海洋研究所，发现沉船 40 周年](https://www.whoi.edu/press-room/news-release/titanic-40th/)给出的北大西洋沉船深度约为 3,800 米。 |
| 深渊狮子鱼 | [西澳大利亚大学，2023 年观测报告](https://www.uwa.edu.au/news/Article/2023/April/Scientists-break-new-record-after-finding-worlds-deepest-fish)记载在伊豆小笠原海沟拍到水下 8,336 米的狮子鱼科幼鱼（*Pseudoliparis* 属）。这里用拍到的深度，与捕获样品的深度分开。 |

标尺读数是潜水器所在深度，参照物在接近上述水深时出现，来自不同海域。指针不动，未标数字的细分刻度按 `30 log(1+z/150)` 排列，令相同深度变化在深处走得更慢。拖动距离和水深单调对应，两端留出更多行程用于看水线和着底。灯光、压力和珠峰比较都直接使用米。

## 泡沫杯

- 海面以下每多约 10 米，水压约增加一个大气压，见 [NOAA Ocean Service](https://oceanservice.noaa.gov/facts/pressure.html)。`waterPressureAtm` 采用这个教学近似，只估算海水造成的额外压力，忽略密度随压力变化。声音的触发点、强度和频段是设计参数。
- [NOAA 的泡沫杯演示](https://oceanexplorer.noaa.gov/multimedia/daily-image-media-20210508/)、[德国极地研究船回收后的杯子](https://blogs.helmholtz.de/polarstern/en/2016/03/increasing-pressure/)和 [Science Friday 的 Nautilus 实验](https://www.sciencefriday.com/educational-resources/high-pressure-in-the-deep-ocean/)说明发泡聚苯乙烯的气孔会被压塌，杯子回收后仍比原来小。形变有不可逆的部分，不能据此认定所有泡沫在卸压时都完全不回弹。
- 2015 年随 Argus 下潜的不同杯子上，原长 5 厘米的线段回收后的长度见[实验数据表](https://www.sciencefriday.com/wp-content/uploads/2016/01/Raw-Foam-Cup-Data.xlsx)。只使用以下测量值，不分发工作簿。

| 最大水深（米） | 650 | 1,180 | 1,650 | 2,200 | 3,300 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 回收长度（厘米） | 2.75 | 2.60 | 2.95 | 2.60 | 2.55 |

样本有离散。画面只追踪最大水深对应的保留形变。到 650 米用归一化指数曲线降至原线尺寸的 55%，随后平滑过渡至 2,200 米的 52% 和 3,300 米的 51%。没有同一只杯子的实时记录和万米测量，之后保持这个比例，回升不放大。普通杯子的初始高约 11.2 厘米、口径约 9.1 厘米、两道墨线和挂法是建模选择，未声称此次海试带了这个杯子。两只杯子共用同一截面和墨线。回看时，左杯代表留在母船上的对照，右杯保留已经发生的压缩。两杯等距且底部齐平，近景标有形变示意。

## 海雪、鲸落与海沟

| 内容 | 依据和边界 |
| --- | --- |
| 海雪 | [NOAA，Marine snow](https://oceanservice.noaa.gov/facts/marinesnow.html)。上层有机残骸等下沉，可向深海输送能量。镜头随艇下潜时颗粒相对向上，停下后缓慢下沉。近处的絮团放大并做景深模糊，体积、流速和聚集程度为示意。 |
| 4,000 米的平原 | [NOAA，大洋深海平原](https://oceanexplorer.noaa.gov/ocean-fact/what-are-abyssal-plains/)常见水深约 3,000 至 6,000 米。用一处倾斜边缘让艇能顺着侧面潜到更深处，水平间距及与鲸骨的相对高度有压缩。 |
| 鲸落 | [NOAA，鲸落](https://oceanservice.noaa.gov/facts/whale-fall.html)、[MBARI，鲸骨群落](https://www.mbari.org/news/whale-falls-islands-of-abundance-and-diversity-in-the-deep-sea/)。鲸骨有机物，包括骨内油脂，可经微生物作用支持食物网数年到数十年。只参考公开影像的形态和颜色。骨面由局部遮蔽、朝向和离底高度控制沉积，露出的边缘磨白，暗褐色过渡和细孔都由程序计算。仅凭颜色不能确定鲸落年限。 |
| 食骨蠕虫 | 参照 [MBARI 的 Osedax 观察](https://www.mbari.org/news/an-inordinate-fondness-for-bone-eating-worms/)和[雌虫羽鳃近照](https://annualreport.mbari.org/2017/story/uncovering-the-deep-sea-world-of-bone-eating-worms)。外露羽鳃在水流中摆动。用四片细羽表现一株，根部按三角面位置落在肋骨和脊椎上缘。基准长度取 17 至 43 毫米，远处有最小像素宽度。长度、密度、粉红色及摆动幅度为可视化选择。 |
| 须鲸骨架 | 按 [史密森学会灰鲸骨架](https://ocean.si.edu/ocean-life/marine-mammals/gray-whale-makes-its-way-smithsonian)和 MBARI 鲸落影像推定头骨、下颌、肋骨、前肢和散落的脊椎。总长取约 12 米，骨数、姿态和侵蚀程度是示意，未复原特定个体。 |
| 海沟 | [伍兹霍尔海洋研究所，深渊带](https://www.whoi.edu/ocean-learning-hub/ocean-topics/how-the-ocean-works/ocean-zones/hadal-zone/)通常从约 6,000 米算起。两侧断崖取意于[马里亚纳海沟地形研究](https://doi.org/10.1029/2001GL013595)。从侧前方仰视，层理、裂隙、灯在岩面上的落点和岩壁间距为示意。画面压缩了宽度，并非实测剖面。 |

## 沟底与倒放的珠峰

- [挑战者深渊的最深处](https://oceanservice.noaa.gov/facts/oceandepth.html)约为 10,935 米。场景用奋斗者号本次坐底的 10,909 米比较海拔。以海平面为共同零点，按[中尼联合公布的雪面高程](https://giwmscdntwo.gov.np/media/pdf_upload/sd%20journal%202078_yvrpebb.pdf#page=73)计算，`10,909 − 8,848.86 = 2,060.14 米`，显示到整米。比较忽略潮汐和当地基准面的差异。
- [尼泊尔旅游部门，登山资料第 17 页](https://giwmscdntwo.gov.np/media/pdf_upload/Facts%202025%20Final_jktttlf.pdf#page=17)给出峰区位置。取 [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 一角秒 Skadi 高程瓦片 [N27E086](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N27/N27E086.hgt.gz)、[N28E086](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N28/N28E086.hgt.gz)、[N27E087](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N27/N27E087.hgt.gz)、[N28E087](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N28/N28E087.hgt.gz)。末两张供山体延伸和边界采样使用。
- 中心取北纬约 27.98889°、东经约 86.92556° 的近峰顶采样点，原读数 8,748 米。雷达栅格无法分辨很尖的峰顶。只在顶端加 `100.86 exp[−(r/212)²]` 米，`r` 为距中心的水平距离，单位米。由此把中心对齐公布的雪面高程。修正尺度是建模选择。其余高程经双线性插值后取整到米，不表示有一米的测量精度。
- 以东、北为网格正向，沿山脊和山口手选 24 个方向的边界，避开洛子峰、努子峰等邻峰。边界内共 24,345 个网格点。东侧谷地保留到约 5,386 米，距顶高差约 3,463 米。各坡面在不同高度接入示意段，山口附近较早。对照 [NASA 北坳及山脊影像](https://science.nasa.gov/earth/earth-observatory/north-col-of-mount-everest-48603/)及[英国登山队西南壁照片](https://www.alpinejournal.org.uk/Contents/Contents_1976_files/AJ%201976%203-14%20Boardman%20Everest.pdf#page=2)检查峰形。`detail.test.ts` 对照原始瓦片的独立插值，检查东北脊脊线和两侧、西南壁沟槽横断面及东侧谷底。
- `node scripts/deep-dive/everest.mjs [瓦片目录]` 生成 257 × 257 网格，中心间距约 27 米，向外逐渐放宽。各点高程、天空可见度、侧光遮挡和坡面凹凸压入 `art/everest.bin`。边界外保留邻谷局部起伏，去除区域海拔趋势，添加不规则支脊后延展至海平面。画面已标注山体下段示意。
- 镜头从西南偏西看向峰顶。积雪按倒置前的坡度、朝向、凹凸和海拔估计，未重建特定日期的雪况。为显出山体前后关系，山腰做斜投影。水面、峰顶、沟底和差值线共用纵向比例，横向宽度随构图调整。比较画面的山体、沟壁、光束和放大的艇灯用于比高，未套用下潜时的光衰减。

## 制作与许可

- 运行 `node scripts/deep-dive/build.mjs` 可由本站代码生成艇体、表面细节和阴影，再用 Meshopt 编码并 gzip 压缩为 `art/fendouzhe.bin`。`model.test.ts` 读取实际文件核对边界、索引、法线和材质，也检验光路与拖动换算。
- 珠峰采用 NASA 与美国国家地理空间情报局（NGA）的 SRTM 数据。按 [Terrain Tiles 各区域数据及署名说明](https://github.com/tilezen/joerd/blob/master/docs/attribution.md#srtm)使用公有领域数据，参见 [USGS EROS 数据档案](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-shuttle-radar-topography-mission-srtm)。SRTM data courtesy of the U.S. Geological Survey. Terrain Tiles was accessed on 2026-12-29 from https://registry.opendata.aws/terrain-tiles/. 站内资料页亦有署名。
- 艇体、水母、泡沫杯、鲸骨、海床、材质、水面和光效均为原创。水面浪花和低频舱内声共用一轨，深度控制衰减与频带。入水、开灯、受压、坐底和抛载分别触发拟音。越深声响越稀是叙事处理，未根据真实耐压舱声学记录推算。封面与分享图截自本场景，未使用第三方模型、照片纹理、环境贴图、商标、录音或视频。上列照片与论文只用于核对事实和观察外形。原创代码和内容遵循仓库根目录的 [LICENSING.md](../../../../../LICENSING.md)。
- 使用项目已有的 [Three.js](https://github.com/mrdoob/three/blob/dev/LICENSE)、[meshoptimizer](https://github.com/zeux/meshoptimizer/blob/master/LICENSE.md) 和 [Phosphor](https://github.com/phosphor-icons/react/blob/main/LICENSE) 的 MIT 许可版本。未增加运行时依赖。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `deep-dive`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
