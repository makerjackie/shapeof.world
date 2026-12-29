# 下潜一万米 · 资料与模型

以下链接均于 2026-12-29 查阅。这个场景从海面到水下 1,000 米，压缩了时间。艇在海水中的相对位置、海水透明度和动物相遇都是演示情境，未使用航次实测轨迹、当地光谱剖面或实拍影像。

## 奋斗者号

| 采用的事实 | 依据 |
| --- | --- |
| 长 10.3 米、宽 3.2 米、高 4.4 米 | [中科院深海所，Scientific Instruments，Fendouzhe 栏](https://english.idsse.cas.cn/research/dset/ddt/scientific_instruments/) |
| 2020 年 11 月 10 日在马里亚纳海沟挑战者深渊坐底 10,909 米 | [中科院声学所，海试记录](https://ioa.cas.cn/webold/kxcb/kpgz/202011/t20201129_5803371.html)和[中科院深海所，运行记录](https://idsse.cas.cn/ptzb/qshq/202608/t20260806_8259330.html) |
| 白色上壳、绿色下壳、橙红色艇背，前部采样架的装载会改变 | [深海所设备照](https://idsse.cas.cn/ptzb/qshq/202608/t20260806_8259330.html)、[新华社侧面照片](https://www.xinhuanet.com/photo/2021-02/22/c_1127124034_9.htm)和[海试组图](https://www.xinhuanet.com/politics/2020-11/28/c_1126797337.htm) |
| 三个观察窗，艇首有成组灯具和摄像头，机械手收在采样篮两侧 | [中国科学院大科学装置，奋斗者号前视及斜视照片](https://lssf.cas.cn/en/facilities/ese/hov/equipment/202506/t20250611_5072549.html) |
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
| 伞缘闪光 | [WHOI 的冠水母介绍](https://www.whoi.edu/ocean-learning-hub/ocean-facts/atolla-jellyfish/)和 [NOAA Ocean Exploration 的 Medusa 说明](https://oceanexplorer.noaa.gov/wp-content/uploads/2025/04/medusa-lander-exploration-notes.pdf)描述了红色组织、蓝色闪光及环绕传播的警戒信号。光点位置、闪光速度、发光强度和游动周期为示意。镜头在 500 米以后对焦到近处的水母，压缩了相遇过程，未暗示同一个体伴游数百米。 |
| 水肺潜水纪录 | [吉尼斯世界纪录复核](https://www.guinnessworldrecords.com/news/announcement/deepest-scuba-dive)确认 Ahmed Gabr 下潜 332.35 米，画面取整为 332 米。 |
| 帝企鹅 | [澳大利亚南极计划的野外记录](https://www.antarctica.gov.au/science/publications/southern-ocean-ecosystems/13095/)中一次下潜达到 564 米。刻度是独立的深度参照，不代表当地有帝企鹅，也不主张这是物种极限。 |

## 制作与许可

- 运行 `node scripts/deep-dive/build.mjs` 可由本站代码生成艇体、表面细节和阴影，再用 Meshopt 编码并 gzip 压缩为 `art/fendouzhe.bin`。`model.test.ts` 读取实际文件核对边界、索引、法线和材质，也检验光路与拖动换算。
- 艇体、水母、材质、水面和光效均为原创。加载图截自本场景，未使用第三方模型、照片纹理、环境贴图、商标、录音或视频。上列照片与论文只用于核对事实和观察外形。原创代码和内容遵循仓库根目录的 [LICENSING.md](../../../../../LICENSING.md)。
- 使用项目已有的 [Three.js](https://github.com/mrdoob/three/blob/dev/LICENSE)、[meshoptimizer](https://github.com/zeux/meshoptimizer/blob/master/LICENSE.md) 和 [Phosphor](https://github.com/phosphor-icons/react/blob/main/LICENSE) 的 MIT 许可版本。未增加运行时依赖。
