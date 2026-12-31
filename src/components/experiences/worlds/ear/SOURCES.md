# 耳朵里的浪 · 资料与模型

除另注访问日期的补充资料外，以下资料于 2026-12-29 查阅。画面综合了不同来源的成人解剖资料。真人扫描只取右耳局部，不重建完整人脸。

## 扫描来源与再使用

- **右耳和周围皮肤**取自 Fabian Brinkmann、Manoj Dinakaran、Robert Pelzer、Jan Joschka Wohlgemuth、Fabian Seipel、Daniel Voss、Peter Grosche、Stefan Weinzierl（2019），[The HUTUBS head-related transfer function (HRTF) database](https://doi.org/10.14279/depositonce-8487)，TU Berlin，文件 `3D head meshes/pp19_3DheadMesh.ply`。[数据库说明第 2、3 页](https://www.sofaconventions.org/data/database/hutubs/Documentation.pdf#page=2) 确认 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 和样本类型。使用参与者 19 的人体扫描。1 和 96 才是 FABIAN 模型。另见 Brinkmann 等，*A Cross-validated Database of Measured and Simulated HRTFs Including 3D Head Meshes and Anthropometric Features*。
- 改动包括裁切、坐标转为毫米、重排顶点、减面、重新开耳道口、接合、光照烘焙和压缩。皮肤着色、毛孔、绒毛和头发为本项目制作。开场和结尾使用这份改编模型。本站封面、缩略图和站外分享卡取自原创行波仿真。上述扫描部分保留 CC BY 4.0，允许商业使用和改编，须保留作者及许可信息、注明改动。
- **听小骨**来自 Daniel Manuel Sieber、Peter Erfurt、Samuel John、Gabriel Ribeiro dos Santos、Daniel Schurzig、Mads Sølvsten Sørensen、Thomas Lenarz（2019）的 [OpenEar v2](https://zenodo.org/records/1473724)，[数据论文](https://pmc.ncbi.nlm.nih.gov/articles/PMC6326113/)明确允许按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名再用。取自原始分割数据，未使用其他项目限制商用的印刷预处理版。分割体素边长 125 微米。

## 从耳廓到鼓膜

| 说法 | 依据和取值 |
| --- | --- |
| 耳轮、对耳轮和两脚、三角窝、耳甲、耳屏、对耳屏、耳垂的相对位置 | [美国陆军航空医学研究实验室《Ear Anatomy》，第 282 页，图 8-5](https://usaarl.health.mil/assets/docs/hmds/Section-15-Chapter-8-Ear-Anatomy.pdf#page=4) 给出耳廓约高 65、宽 35 毫米，耳甲直径约 15 至 20 毫米、深约 13 毫米。用作扫描网格的朝向和大小核查。耳根保留与耳周皮肤连续的原表面。 |
| 外耳道有弯曲，外侧有毛 | [外耳道解剖与发育综述，图 1 及正文](https://pmc.ncbi.nlm.nih.gov/articles/PMC7857502/) 给出成人通常长 25 毫米、直径 8 毫米，外侧约三分之一为软骨部。[实测个体差异](https://pmc.ncbi.nlm.nih.gov/articles/PMC11495878/) 与测长路径有关。模型沿进深取 25 毫米，横截面略扁，入口约 7 × 8.4 毫米，只在外段加毛。 |
| 空气中的声波是纵波 | [OpenStax 声速章节](https://openstax.org/books/university-physics-volume-1/pages/17-2-speed-of-sound) 和[物理参考表](https://openstax.org/books/physics/pages/a-reference-tables)。取 20 °C 时 343 米/秒。金点是空气微团的示踪点，偏向道壁布点以显出纵深。位置围绕原位往复，密处向里传。 |
| 鼓膜是斜置的薄锥面 | [鼓膜长短径](https://pmc.ncbi.nlm.nih.gov/articles/PMC3138953/) 约 9 至 10 和 8 至 9 毫米，模型取 9 × 8.2 毫米。[角度综述](https://pmc.ncbi.nlm.nih.gov/articles/PMC11052631/) 引述与耳道下壁成 45 至 60° 的估计，模型以进深方向为参照取约 56°。[八例全息测量，图 6](https://pmc.ncbi.nlm.nih.gov/articles/PMC8484071/) 鼓膜脐凹入约 1.5 毫米。 |
| 右耳的锤骨柄和光锥 | [威斯康星大学儿科耳镜解剖图](https://www.pediatrics.wisc.edu/education/acute-otitis-media/tympanic-membrane-anatomy/) 与[中耳外科解剖](https://pmc.ncbi.nlm.nih.gov/articles/PMC4718166/)。按观察右耳时的方位放置骨柄，光锥在前下方，照明角度会改变反光。膜内透光、纤维和细血管为示意。 |
| 听阈附近位移约 1 皮米，小于一个氢原子 | [How Exceptional Is the Ear?，论断 A、图 1 与脚注 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC12133661/) 将声压约 200 微帕时测到的约 8 皮米线性外推到 20 微帕，得 0.8 皮米，取整到 1 皮米。文中以约 100 皮米作氢原子直径的比较尺度。外推有不确定性，各人、频率及膜上位置都不同。 |

金点场的相位为 `2πf(t/400 − 100d/c)`，实物中 500 赫兹的波长约 686 毫米，比耳道长得多。为看见几层疏密，图中将波长缩为 1/100，时间放慢 400 倍，示踪位移夸张至 0.965 倍的波数倒数。点亮度随压缩变化，耳道壁只受洞口和鼓膜附近的照明。没有模拟驻波、耳道共振或麦克风声压级。

鼓膜把 1 皮米放大 5 亿倍到 0.5 毫米，时间放慢 500 倍。500 和 1000 赫兹在画面中每秒分别往复 1 和 2 次。固定外缘、近脐处位移大，锤骨柄随附着处运动。这里只比较节律，使用简化的同相形变。实测的[全膜振动分布](https://pmc.ncbi.nlm.nih.gov/articles/PMC2866839/) 随频率改变。这个量级和实际播放音量、哼声大小没有换算关系。

## 耳蜗和行波

- [NIDCD 听觉路径图及步骤 1 至 6](https://www.nidcd.nih.gov/health/how-do-we-hear) 说明鼓膜、听小骨、耳蜗液体和基底膜如何传递振动，高频在基部附近响应最强，低频更靠近顶端。“停”指峰值位置，峰后仍有衰减的波。
- [人耳蜗微解剖研究，表 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC4265794/) 给出平均 2.64 ± 0.17 圈，范围 2.39 至 2.84 圈。采用 2.64 圈。[Human 等，耳蜗尺寸的定义与坐标系，第 2.2 节](https://repository.up.ac.za/bitstreams/ca3bfa2c-bc02-403d-bf05-c316606d5d5d/download) 说明从蜗顶看，右耳由基底走向顶端为逆时针。螺线的半径递减、抬升曲线、蜗轴和剖开的管壁为造型。沿膜等弧长取样，逐段解开切向角，全程保留 35 毫米膜长。外壁长度和螺旋神经节长度另有定义。
- [Stakhovskaya 等，引言中柯蒂器的格林伍德公式](https://pmc.ncbi.nlm.nih.gov/articles/PMC2432090/) 采用人耳参数 165.4 赫兹、2.1、0.88。设从基底入口算起的距离为 `d` 毫米，则特征频率 `F(d) = 165.4 × (10^(2.1 × (1 − d/35)) − 0.88)`。界面距离用反函数给出，表示稳态特征位置，1000 赫兹约在 21.0 毫米。拖动只在 90 至 8000 赫兹之间选音，这是演示范围。
- [Elliott 和 Ni，一维流体耦合和被动基底膜，式 10 至 14、20 至 24、表 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC5854296/) 是计算依据。取长度 35 毫米，512 段，液体密度 1000 千克/立方米，单腔平均面积 0.84 平方毫米，膜面密度 0.28 千克/平方米，品质因数 2.5。膜宽从基底的 0.15 线性增至顶端的 0.50 毫米。等截面近似用均宽 0.325 毫米计算有效液柱高度 `h = π²A/(8B)`，约 3.19 毫米。

### 从方程到画面

1. 取 `exp(iωt)` 约定和单位基底压差，顶端压差为零。按压差方向定义位移 `ξ = p / [m(ω₀² − ω² + iωω₀/Q)]`，液体耦合满足 `p″ = −2ρω² ξ / h`。以中心差分离散，从顶端递推相邻压力比，再从基底还原每段复位移。入口用定压边界，原论文也讨论给定镫骨速度的边界。只比较相对运动。
2. 文献的指数共振分布改用人耳位置校准。未加载流体的局部共振与整条膜的峰值频率不同。试算多个频率后取 `f₀ = F × (1 + 0.425 F/(F + 190))`。0.425 和 190 赫兹是本演示拟合的常数，所有音共用同一条膜。单测在 90 至 8000 赫兹间取 49 个对数等距点，要求求解峰位和目标位置相差小于 0.14 毫米。这是拟合校验，不代表预测个人耳蜗的精度。
3. 起音由输入端加窗的正弦激励产生。周期 24 个载波周期，占空比一半，高斯平滑尺度 0.48 周期，取正负 19 阶内的奇次边带和载波，分别求解后叠加。在第 6 至 8 周期间平滑接到稳态。快速拖动用每个新音的稳态复响应，延续时间相位。没有给空间振幅另画包络。未包括外毛细胞主动放大、压缩或非线性失真。
4. 卷起时用湿润的半透明带表示基底膜，颜色是切面示意。摊开后膜宽放大 8 倍，液腔随之让开，横向以两边固定的半个正弦弧示意。单音稳态峰位移归一到 2 毫米，金色强弱表示相对振幅，反光跟随瞬时位移。显示速度为每秒一个周期，慢放倍数随频率列在现场。和弦和短曲按各音独立归一后相加，亮度按各音相对振幅的平方和开方，载波放慢 800 倍，换音节奏不变。位移和亮度不代表实际听感或实际液腔尺寸。

## 听小骨、卵圆窗和液体

- OpenEar 原始包 `ZETA.zip` 中的 `03_Malleus.ply`、`04_Incus.ply`、`05_Stapes.ply` 保持配准关系，取砧镫关节附近为参考点，转成外侧观察右耳的方向。为了和代表性的底板尺寸相配，三者统一缩放到 0.90 倍。按同一比例展示米粒。分割体素交界有少量互穿，保留轮廓，沿中耳锤砧关节两侧局部内收，最大约 0.053 毫米。其余改动为细分、光照烘焙、量化和压缩。模型是该扫描的 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 改编件，作者见开头，非个体诊断影像。运行 `node scripts/ear/ossicles.mjs /path/to/folder-with-three-ply-files` 重建 `art/ossicles.bin`。
- [听小骨尺寸综述，镫骨表](https://pmc.ncbi.nlm.nih.gov/articles/PMC4701061/) 中多组镫骨全高约 3 毫米，和底板长径是两个量。[人镫骨的三维解剖测量](https://pmc.ncbi.nlm.nih.gov/articles/PMC3660917/) 给出两脚、关节头和底板的形态及个体差异。模型从关节头至底板参考面约 3.5 毫米。米粒建模长 6.6 毫米，取自 [FAO/WHO 食品法典 CXS 198-1995，第 4 页的长粒米分级](https://www.fao.org/fao-who-codexalimentarius/sh-proxy/en/?lnk=1&url=https%3A%2F%2Fworkspace.fao.org%2Fsites%2Fcodex%2FStandards%2FCXS+198-1995%2FCXS_198e.pdf#page=4)。
- [人颞骨的振动测量](https://pubmed.ncbi.nlm.nih.gov/2585204/)、[同步辐射成像](https://www.nature.com/articles/s42003-023-05738-6)和[韧带微 CT 形态](https://pmc.ncbi.nlm.nih.gov/articles/PMC2536804/)支持低频时锤骨与砧骨近似一起转动、镫骨主要作活塞运动。用锤骨颈至砧骨短脚的连线近似瞬时轴，骨链两关节同动。由约束解算底板轴向位移和微小摆角，保持砧镫关节相接与镫骨长度。限制放大的演示行程，避免骨面穿插。拖动最大转角 0.12 弧度仅供观察，未模拟高频多轴振动、个体韧带刚度或声反射。支承和肌腱为简图。
- [耳鼻咽喉科学教材，听觉生理，第 39 页](https://api.pageplace.de/preview/DT0400.9789395390217_A47069137/preview-9789395390217_A47069137.pdf#page=39) 给出鼓膜有效面积约 55 平方毫米、镫骨底板面积约 3.2 平方毫米，面积比 17.19，现场取约 17 倍。两椭圆用同一单位构造，未把透视投影的像素比当面积比。若再乘传统杠杆比约 1.3，只得到理想压力比的估算。[人中耳传声随频率变化](https://pmc.ncbi.nlm.nih.gov/articles/PMC8161454/)，不能把面积比说成能量倍率或全频固定声压增益。
- [新南威尔士大学声阻抗与声强](https://www.animations.physics.unsw.edu.au/jw/sound-impedance-intensity.htm) 给出空气和淡水密度与声速。按正入射平面波，特性阻抗分别取 1.2 × 343 与 1000 × 1480 帕秒每米，强度反射率 `((Z水−Z气)/(Z水+Z气))²` 约 99.89%。这是空气直接碰水的理想对照，实际移除骨链后还会有其他传声路径。金点显示力集中或波前方向，液纹、振速、位移和画面亮度定性放大，非实测粒子运动。

## 液腔与大小参照

- [哥伦比亚大学耳组织学实验](https://histologylab.ctl.columbia.edu/lab19/)和[杜克大学耳组织学](https://histology.oit.duke.edu/MBS/SysSci/SS-Ear/SS-Ear.html) 给出前庭阶、蜗管、鼓阶三腔以及相隔的前庭膜和基底膜。剖开骨壁，入口斜面隔出楔形的蜗管。为看到内部用透明界面示意液体，人体内没有开口液面。解卷后上部隔膜与骨壁让开，呈现主要的液体耦合和基底膜振动。
- 豌豆模型直径约 7 毫米，按 [FAO/WHO 食品法典 CXS 320-2015，豌豆规格 B，第 43 页](https://www.fao.org/fao-who-codexalimentarius/sh-proxy/en/?lnk=1&url=https%253A%252F%252Fworkspace.fao.org%252Fsites%252Fcodex%252FStandards%252FCXS%2B320-2015%252FCXS_320e.pdf#page=43) 的特小粒筛孔上限 7.5 毫米选取。一粒豆只是直观参照，不指所有豌豆的直径。与耳蜗在同一毫米坐标中，视角、景深会影响投影。

- [内耳的解剖和耳蜗生理](https://www.ncbi.nlm.nih.gov/books/NBK538335/)与[感觉毛细胞的结构和生理](https://pmc.ncbi.nlm.nih.gov/articles/PMC6104712/)说明入口一端较窄、较硬，蜗顶一端较宽、柔顺。2026-12-30 查阅。宽度沿用上面的模型，纹路由紧密变舒展、管壁淡去和颜色变化帮助观看。纹路疏密只用来表示刚度的趋势，不代表实测的纤维数或膜的预张力。

## 毛细胞和听神经

- [人耳毛细胞排列](https://pubmed.ncbi.nlm.nih.gov/20624897/) 通常为一排内毛细胞、三排外毛细胞。[毛束的发育和形态](https://pmc.ncbi.nlm.nih.gov/articles/PMC4158839/)、[哺乳动物毛束，图 4](https://pmc.ncbi.nlm.nih.gov/articles/PMC5658794/)、[内外毛束差异](https://pmc.ncbi.nlm.nih.gov/articles/PMC6674673/)和[尖端连接与机械电转换](https://pmc.ncbi.nlm.nih.gov/articles/PMC2834936/)支持外毛细胞毛束的 V 形台阶、内毛细胞毛束较平展，以及从较短静纤毛顶端到相邻较高静纤毛侧壁的细丝。朝高侧偏转使机械敏感通道开放概率增加，感受器电位改变，内毛细胞基底的突触影响听神经纤维放电。
- 场景以放大的局部坐标表现典型三阶，内毛细胞也简化为三阶，实际数量、直径和高度因人、位置及行次而异。为揭示运动，省去覆盖毛束的盖膜，粗化细丝。用同一处四排的同步偏转和一条神经路径表示局部响应，亮点不是离子跨越突触。演示音按毛束列数拉开音程，指示频率位置，非毛束本身发声。

### 放大看一束静纤毛

本节补充资料于 2026-12-30 查阅。

- [静纤毛的基底与根丝，图 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC4317542/)和[毛束的形态发育](https://pmc.ncbi.nlm.nih.gov/articles/PMC4552040/)说明静纤毛的根部变细，毛束受力时主要在根部偏转，相邻的杆体发生相对滑动。近景把各排画成相邻的弧，杆身随同一处毛束一起转动。转角、三排间距、阻尼和回弹时间用于展示拂动，不换算成听觉反应的物理时长。
- [机械电换能复合物，图 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC6496331/)及[尖端连接](https://pmc.ncbi.nlm.nih.gov/articles/PMC2948250/)说明通道与尖端连接的下端有关。示意把向高侧偏转、细丝受拉、通道开放和阳离子由内淋巴进入较短两排的顶端连起来。发光的线、粒子、通道大小和入流速度均放大，最上排不画同样的入口。远景沿神经移动的亮点另指神经信号。
- [毛束糖萼一节](https://pmc.ncbi.nlm.nih.gov/articles/PMC6314077/)与[微绒毛的结构和功能](https://pmc.ncbi.nlm.nih.gov/articles/PMC9919547/)描述包覆各根静纤毛的糖萼。近景掠射光下的微绒是这种表层的视觉提示。前一篇以平衡器官为主，仅作表面参照。

## 噪声暴露与听感对比

- [世卫组织安全聆听表](https://www.who.int/news-room/questions-and-answers/item/deafness-and-hearing-loss-safe-listening) 列出成人平均 80 分贝每周 40 小时，90 分贝 4 小时，100 分贝约 20 分钟。这是建议，不是个人损伤阈值。[美国 NIDCD 噪声听损](https://www.nidcd.nih.gov/health/noise-induced-hearing-loss)说明人类听觉毛细胞死亡后不再生。暂时性阈移不等于这种永久损伤。
- [高频听力损失综述](https://pmc.ncbi.nlm.nih.gov/articles/PMC4212007/) 和[噪声听损诊断研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC9052822/)指出老年性听损常从高频开始，噪声性听损常在 3 至 6 千赫形成凹口，不能断言最高频总是先消失。另参见[听力凹口的系统综述](https://pubmed.ncbi.nlm.nih.gov/33908409/)，个体差异很大。
- 场景音量 70 至 108 分贝模拟持续、反复暴露。用 80 分贝每周 40 小时作相对能量基准，等时能量比为 `10^((dB−80)/10)`。用对数剂量经平滑曲线压到 0 至 1，保留最高值，只控制示意损伤的范围、倒伏和断裂。它不预测某个人的细胞死亡、损伤概率或所需时间。推高读数不提高实际播放电平。
- 第二遍用两节 [Web Audio 峰值均衡器](https://www.w3.org/TR/audio-eq-cookbook/) 串联，中心频率取 3000 与 6000 赫兹的几何平均值，Q 为 1.93，每节最深削减 16 分贝，随示意损伤线性变化。Q、深度、离散毛束和折断比例是教学选择。画面用相同双二阶滤波器的幅频响应乘到各特征位置。不把机械波当听觉阈值，不模拟耳鸣、响度重振或语言辨别困难。两遍使用同一组音符、音高、节奏、起止包络和增益。已开声音时按同一条 Web Audio 时钟预排，两遍相距 5.79 秒。画面跟随播放位置，跳帧不影响起拍。时长为原创示例的编排。演示不用于听力测试。

## 仅作目视核对的图片

右耳参照[人耳照片](https://commons.wikimedia.org/wiki/File:Human_right_ear.jpg)，耳道与鼓膜参照[默沙东正常鼓膜](https://www.merckmanuals.com/professional/multimedia/image/normal-tympanic-membrane)、[耳镜下外耳道](https://wiscmed.com/blogs/diagnosis-guides/normal-ear-anatomy-as-seen-by-an-otoscope-video-presentation)及上述威斯康星大学图谱，骨链参照[右耳听小骨标本](https://frcsent.app/learn/specimens/ossicles-articulated)。耳蜗、毛束与损伤形态对照 [SickKids 多伦多儿童医院 Harrison 实验室的真实扫描电镜](https://lab.research.sickkids.ca/harrison/electron-microscopy/)，其中动物标本只作结构参照，未用其尺寸代替人体数据。另核对[未煮的长粒米](https://commons.wikimedia.org/wiki/File:Long_grain_rice.jpg)和[青豌豆实物](https://commons.wikimedia.org/wiki/File:Pisum_sativum_green.jpg)。叶缘、叶脉、叶柄和秋色另参照[俄勒冈州立大学的樱叶与枝条照片、秋叶照片](https://landscapeplants.oregonstate.edu/plants/prunus-serrulata)和[北卡罗来纳州立大学的叶形说明](https://plants.ces.ncsu.edu/plants/prunus-serrulata/)，访问日期 2026-12-30。叶形、细齿、叶脉和透射光均为程序生成，落叶与枝上叶片在原创叶声的第二次风声相接，时刻与姿态取自演出编排。这些参照图原权利不变，不作为网页素材、贴图、封面或发布文件。

## 素材和声音

- 除上列扫描改编件外，组织纹理、液体、金点、鼓膜、耳蜗、和弦与短旋律均为本项目原创。没有使用第三方图片、贴图、环境图、录音或乐谱。沿用仓库 [LICENSING.md](../../../../../LICENSING.md)。
- 从 HUTUBS 的 [3D head meshes.zip](https://depositonce.tu-berlin.de/items/dc2a3076-a291-417e-97f0-7697e332c960) 中取出上述 PLY，在仓库根目录运行 `node scripts/ear/pinna.mjs /path/to/pp19_3DheadMesh.ply` 可重建 `art/pinna.bin`。用现有依赖 Three.js、three-mesh-bvh、meshoptimizer（均为 MIT）做几何、可见性及压缩。其余曲面在线生成。
- 纯音由 Web Audio 正弦振荡器现场合成，叶声使用按触碰时间裁剪的拟音。所有声音共用一个限幅器，数字峰值上限为 0.032，纯音在 900 赫兹以上另作衰减。数字增益无法推出耳边分贝。可选麦克风只在点按后取用，仅在本机分析短帧的自相关和均方根值，最多约 4.8 秒，退出或切换即停。进入鼓膜时沿用最后识别到的基频，以合成音示范，不回放麦克风录音。拒绝授权可用内置声音。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `ear`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
