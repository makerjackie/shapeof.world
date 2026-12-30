# 在城市底下挖一条路

下列网页和论文均于 2026-12-30 查阅。以杭州地铁 3 号线访溪路站至联胜路站南线土压平衡盾构为主要参照。公开论文没有列出该机的出厂编号，也没有列出所有运转参数。模型是一台同量级的合成示意机，街道是虚构的。不同项目和工况分列，不把额定值当实测。

## 尺度与运转

- [奚晓广等，《砂砾地层盾构施工土体变形规律三维数值分析》，《地基处理》3(1)，2021，第 1 节、图 1–2](https://djcl.zju.edu.cn/_upload/article/files/b8/6a/e83ce55247ceba5b5ab7dcb497da/524e1da9-90a5-43fa-8db4-c5f4c0a1f740.pdf)。杭州 3 号线该区间采用土压平衡复合式盾构，盾体外径 6.48 m，管片外径 6.20 m、内径 5.50 m、厚 0.35 m，覆土 9.9–14.5 m。沿线有填土、淤泥质黏土、粉质黏土、圆砾及风化泥质粉砂岩。画面把覆土压薄，改用杂填土、粉质黏土、砂和湿砾石来区分地层，非钻孔柱状图。
- [Research on Strata Deformation Induced by EPB Tunneling in Round Gravel Stratum and Its Control Technology，Applied Sciences 12，10553，2022，§2.1、4.1、4.3、5.1](https://doi.org/10.3390/app122010553)。同区间为辐条面板式刀盘，开口约 38%，管片错缝，环宽 1.20 m。南线土仓压力 0.22–0.27 MPa，A 断面附近推力由 9296 升到 11056 kN，后约 10750 kN，注浆压力集中在 0.16–0.28 MPa。北线相应为 0.22–0.23 MPa、约 13750–15686 kN、0.11–0.23 MPa。参数随地层和工况变，不是通用控制值。
- [杭州地铁 4 号线越江隧道设计重难点与解决对策，图 4](https://www.tunnelling.cn/PLibrary/PLibraryTechnicalDetail.aspx?Tech=2992)及[多环盾构管片原型试验加载系统的研发和应用，杭州直线段足尺试验](https://www.tunnelling.cn/PLibrary/PLibraryTechnicalDetail.aspx?Tech=6907)。同尺寸环按 3 块 67.5° 标准块、2 块 68.75° 邻接块和 1 块 20° 封顶块建模，合计 360°，块间每缝 2 个弯螺栓，环间 16 个。按 16 个环间螺栓孔的间距，示意相邻环转过 22.5° 来错开接缝。只画可见部分，省略整环纠偏楔形量、钢筋和暗埋构造。局部封顶块接头仍有收分，见下文。
- [杨永杰等，《富水砂层地铁区间隧道盾构掘进参数分析》，上海应用技术大学学报，2019](https://xuebao.sit.edu.cn/article/doi/10.3969/j.issn.2096-3424.2019.02.010)。哈尔滨 2 号线一期耿家站至龙川路站实测刀盘约 1.3 转/分，推进 40–70 mm/min，推力 10–18 MN，土压主要为 0.1–0.2 MPa。只借用转速和区间内的 50 mm/min，不把该工程的出土量或土压套给杭州。
- [Chanchaya & Suwansawat，Directional control of EPB shield in spiral curve，ISSMGE，表 1、图 5–6](https://www.issmge.org/uploads/publications/6/20/2014_093.pdf)。曼谷蓝线延伸段 2 标直径 6.43 m 的机器长 8.05 m，40 根推进油缸，行程 1.75 m，螺旋直径 0.8 m，表列 16.2 转/分。借机身长度、缸数与螺旋直径，差动控制还要配合铰接、超挖等手段。螺距、刀具、各段长度、灯具和台车细节均为表现性设计。

## 开挖面为什么能稳住

- [国际隧道与地下空间协会 ITA-AITES，Mechanized Tunnelling](https://tunnel.ita-aites.org/en/56-english-website/how-to-go-undeground/construction-methods/mechanized-tunnelling)、[Robbins，EPB](https://www.robbinstbm.com/products/tunnel-boring-machines/earth-pressure-balance/)。软土地层可用土压平衡盾构，刀盘切下的土在隔板前受压，平衡掌子面的水土压力。调螺旋排土量以匹配推进，油缸以已拼好的管片为支点。泥水盾构靠加压泥浆支护，硬岩掘进机有其他工作方式。
- [G. Wayne Clough，美国交通部技术报告 Advanced Soil and Soft Rock Tunneling Technology in Japan，图 7、8，印刷页 21–23](https://rosap.ntl.bts.gov/view/dot/55737/dot_55737_DS1.pdf#page=33)。据剖面图安排刀盘、土仓、隔板、驱动、推进缸、上倾螺旋、出料闸门、皮带机和拼装机。土仓应保持充填，画面剖掉靠观众一侧的壳和部分渣土才看得见内部，真实设备封闭工作。
- [希腊地铁公司，EPB 设备与工序说明](https://www.emetro.gr/?lang=en&page_id=4360)及[Andrew Merritt，剑桥大学博士论文，2004，螺旋输送与渣土改良](https://pipejacking.org/assets/pj/uploads/docs/Andrew_Merritt_PhD_Cambridge_2004.pdf)。螺旋内需有适宜的含水量、塑性和低渗透性才能形成有压土塞，压降也受出料闸门等影响。液化或高渗透渣土未必能封压。盾尾刷配合油脂密封，盾尾前移时同步注浆，拼环与掘进通常交替。
- [《软土地层盾构施工地表沉降分析及措施》，城市轨道交通网，地层损失分析](https://www.chinametro.net/index.php?aid=36206&id=539&m=newscon)及[北京市 DB11/T 2096-2023，第 8、9 章](https://bzh.scjgj.beijing.gov.cn/bzh/apifile/file/2023/20230410/f602a5f6-62fa-4e7d-921a-f3af272fae53.pdf)。支护不足可能造成土向仓内移动和地表沉降，过高可能挤起地面。停机卸压可能导致回缩。“不能倒车”仅指常规盾构整机不能从自己拼好的小内径隧道倒回，6.48 m 的盾过不了 5.50 m 的洞。油缸会回缩，整机也可能后溜。[CN107575241A](https://patentimages.storage.googleapis.com/a3/84/55/95cc13cb1c6df8/CN107575241A.pdf)提出可缩径退回的特殊设计，专利不等于通用工程实绩。

## 从开挖到贯通

- [复合地层盾构推力分析，厦门地铁 3 号线案例，图 1](https://www.tunnelling.cn/PLibrary/PLibraryTechnicalDetail.aspx?Tech=6373)及[武汉三阳路长江隧道的滚刀、刮刀组合](https://www.tunnelling.cn/PLibrary/PLibraryTechnicalDetail.aspx?Tech=4672)。复合刀盘可混配破岩的滚刀与切土的刮刀。武汉的机器是泥水盾构，这里只参考两类刀具怎样先后接触地层。场景是软土夹硬块。滚刀以刀尖在掌子面上无滑动的理想速度绕径向轴转动。每根辐条的三组滚刀、刮刀数与齿形均为建模选择。
- 开场剖面用实测量级的转速，拖动和自动示范时转速由手势和阻尼决定。土块在刀缘接触后从土壁脱开，通过开口进入土仓。为看清路径剖去了土体与壳的一部分，示意块在离刃后的短程用重力加速度 9.81 m/s²，忽略黏结与相邻土体阻力。真实仓内是受压的混合土体，露出来的体积不代表空仓。
- 螺旋轴线取模型两端点 (−1.257, −2.180, 0.175) m 和 (−9.306, 1.167, 0.175) m，约 8.72 m。假设 12 圈、每转一螺距、无滑移，以演示工况 12 转/分算需 60 秒，镜头用 5.2 秒，约快 11.54 倍。实物会滑移、搅拌。暖色的土团供目光跟随，落点、皮带长度、转运时间和敞口渣土车是示意。沿程压降不保证线性。
- 按前述曼谷案例理解油缸差动和铰接的关系。俯视中剖去一部分构件，以顶靴不动、盾体绕上一环中心改变朝向来简化。每个横向位置 y 的行程近似为中心行程减去 y sin θ。取每环最大偏角 0.004 rad 作演示，位置差放大 20 倍。1.2 m 推进行程在 4.8 秒内完成，按 24 分钟折合 300 倍，松手停表。只加快推进行程，边缘可见的刀齿仍按每分钟 1.3 圈转动，避免频闪。油缸成对共用顶靴，剖面只显示未切掉的一侧。
- [天津 DB/T 29-144-2021，管片拼装条文说明，PDF 第 104 页](https://zfcxjs.tj.gov.cn/ztzl_70/bzgf/xxbz/xxbzgf/202108/W020210819625101108847.pdf#page=104)、[北京 DB11/T 2096-2023，§7.4](https://bzh.scjgj.beijing.gov.cn/bzh/apifile/file/2023/20230410/f602a5f6-62fa-4e7d-921a-f3af272fae53.pdf#page=25)及[浙江省住建部门所载标准，§6.6.4](https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3516/site/attach/0/d6de133c654b454ab70441ca0470b269.pdf#page=32)。从下向上左右交错，分区收回油缸，最后示意纵向插入封顶块。安装方向、搭接长和连接件依设计而定。模型把操作简化为沿拼装机行程拖拽，靠近时自动对中，最后集中示意紧固。封顶块两侧随轴向每米各变 0.021 rad，邻接块反向补偿，接缝及胶条宽度仅为清楚显示接头。解码后分别量混凝土与密封条边界，名义圆心角在前、后端和中间断面均合计 360°。
- 以盾体外径近似开挖直径，理论径向间隙 (6.48 − 6.20)/2 = 0.14 m。盾尾开始下一环推进，同步注浆。镜头剖去前移的拼装机和盾尾，缝宽画成 0.42 m，放大 3 倍。浆液自下而上推进只表示环形空隙逐渐被填满。实际由多孔注入，受土层、压力与浆液流动影响。
- [《宁波市轨道交通技术标准》，标准轨距](https://zjw.ningbo.gov.cn/module/download/downfile.jsp?classid=0&filename=aba656fca0134c95b78297324b5b3911.pdf#page=27)。直轨取内缘净距 1435 mm，模型两根轨头中心各距轴线 751 mm，轨头宽 67 mm。轨型细节、车厢、车速、编组、灯距和检修道按画面设计，不对应宁波或杭州的特定车辆。最后一幕把洞门破除、接收、拆机、铺轨与通车分期压在 19.98 秒内。裂纹、崩块和透光为示意，实际洞门工法及接收措施各异。

## 现场计算与限制

- [Chapman、Rogers、Hunt，2002，式 1 和图 1](https://www.issmge.org/uploads/publications/6/10/2002_042.pdf)给出 Peck 横向沉降槽。轴深取 14 m，槽宽参数取黏土示例 K = 0.5，i = Kz₀ = 7 m。横向距离 y 处的下沉为 Sₘₐₓ exp(−y²/(2i²))。积分等于每延米的等效体积损失 ΔA，故 Sₘₐₓ = ΔA/(√(2π)i)。
- [第 20 届国际土力学与岩土工程会议论文，2022，§2.1 式 3](https://www.issmge.org/uploads/publications/1/120/ICSMGE_2022-206.pdf)及[Crossrail，Damage assessment and monitoring for buildings on the Elizabeth line，图 3–4](https://learninglegacy.crossrail.co.uk/wp-content/uploads/2018/07/7K-001-Damage-assessment-and-monitoring-for-buildings-on-the-Elizabeth-line.pdf)。沿推进方向是累计分布。近似从远处始发，纵向位置 x 以刀盘为零、前方为正，横向结果再乘 Φ(−x/i)，刀盘正上方为一半。正态分布函数用 Abramowitz & Stegun《Handbook of Mathematical Functions》p.932，式 26.2.17。剖面显示轴线上方的纵向起伏，读数为该工况的横断面峰值。楼和摊位跟随地面，未计算基础刚度。
- 以盾体外径近似开挖直径，忽略超挖。按[杭州地铁 4 号线试推进段的体积算法，§4.3.1](https://www.tunnelling.cn/PLibrary/PLibraryTechnicalDetail.aspx?Tech=7078)，原状土体积为 πD²/4 × 环宽，约 39.58 m³/环，示例匀速推进一环需 24 分钟，平衡时每分钟约 1.65 m³。
- 本交互比较各自独立的假设工况。取 u ∈ [−1,1]，螺旋以 12(1 + 0.15u) 转/分运行，排量按转速同比变化。模型假设这个偏差持续一分钟，余下时间平衡，环末仓内存量不变。排出量减去理论量再除环宽得到 ΔA，忽略松散系数、改良剂和压缩。作准稳态线性近似。前方净挤入量 Qₑ = C(240 − p)，p 为土仓压力（kPa），系数 C 设为平衡流量的 15% 除以 20 kPa。仓内体积守恒要求 Q出 = Q进 + Qₑ，因此 p = 240 − 20u kPa。这里 12、15%、一分钟、平衡压力和压力斜率都为演示设定，未经现场拟合。
- 最大偏差对应原状体积差约 0.625%，下沉峰值约 11.75 mm。隆起用反号对称示意，Peck 公式本身不预测隆起。画面将地表竖向位移放大 100 倍，局部掉土的块径、速度及地层内的变形为示意。平衡点仅此项为零，现实还会有盾尾间隙、注浆、固结等影响，调回中间不会修复已经发生的沉降。不能用于施工判断。

## 模型核对

- 由 `geometry.test.ts` 直接解码成品网格，按刀盘轴向投影，以 768 × 768 像素统计直径内未被轮毂、辐条及刀具遮挡的面积，约占 38%。这是对模型开口率的核对，论文没有给出可逐一复制的刀位。接收井的洞门、托架与残土都是示意，不对应这条线路的实景。
- 桌面跟随放大后的纵向坡度，碗也随之倾斜，静止液面保持水平。热气、豆皮和涟漪是街面特写的视觉示意，未按地层振动建模。由“顶住”返回“街上”保留当前工况，便于靠近比较。

## 作品与许可

本主题的几何、纹理和照明按上述资料独立编写。资料中的照片和图纸只用于校核，没有复制进画面。在项目根目录运行 `node scripts/tunnel-shield/build.mjs`，可重建 `art/` 下的全部压缩网格。程序用已有的 Three.js 生成几何、three-mesh-bvh 离线计算遮蔽、meshoptimizer 编解码（均为 MIT）。封面为本主题 WebGL 实景截图。原创建模、画面和代码按仓库 `LICENSING.md` 分别授权。

- 油条外形和断面参考 [The Woks of Life 的制作过程照片](https://thewoksoflife.com/youtiao-recipe/)，仅观察双股、沟槽、气孔和颜色。食物、猫、房屋、列车及材质均由本项目程序生成，无外部图片、录音或 HDRI 进入成品。
- 2026-12-30 使用 OpenAI Sound 插件按原创描述生成十种非音乐音效。刀盘、碎石、油泵、管片、锁紧、破壁、列车、鸟鸣、蒸汽和瓷碗经剪辑、均衡、响度调整后编码为单声道 AAC，48 kHz，合计 521714 字节。四条环境或机械循环离线交叉淡化，两端各留 0.128 秒余量。声音是听觉示意，无实测声压含义。素材按 OpenAI 生成输出条款取得，随项目原创内容授权，无第三方曲库或署名要求。
