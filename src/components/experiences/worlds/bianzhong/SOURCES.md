# 一钟双音的依据

以下资料访问于 **2026-12-29**。本关只表现曾侯乙编钟中层第三组第八号长枚甬钟，原测音表编号「中 3:8」，英文图录编号 M3-8。以逐件记录为准，不能把这一对音或这一种形制推到全套。所列图版、照片和论文只供核对。

## 器物和音高

| 核对项 | 数值、说法和采用范围 | 出处 |
| --- | --- | --- |
| 年代、地点 | 1978 年湖北随州擂鼓墩一号墓出土，战国早期，距今约 2,400 年。楚王赠镈的纪年对应公元前 433 年，墓主下葬不早于这一年。 | [湖北省博物馆《曾侯乙·青铜》](https://artsandculture.google.com/story/qAVhJ6vlhDe4Lg?hl=zh-CN)、[随州市政府《擂鼓墩曾侯乙墓》](https://www.suizhou.gov.cn/gkxx/lyfw/yzsz/202001/t20200104_588562.shtml) |
| 藏品和编排 | 湖北省博物馆藏。三层八组，曲尺形铜木架，19 件钮钟、45 件甬钟、1 件镈钟，共 65 件。中层第三组有 10 件长枚甬钟。馆方概述全套音域约五个半八度。 | [湖北省博物馆藏品条目](https://hbww.org.cn/zgzb/p/4695.html)、[湖北省博物馆等《随州曾侯乙编钟》申报书，第 6–9 页](https://www.saac.gov.cn/mowcn/cn/c100512/202506/382e5c53ec654d16aeb7eedeaaf7389f/files/7561dbe91fe343c2947eaf533bb6696e.pdf#page=6)、上述随州市政府资料 |
| 主角 | M3-8 通高 75 厘米，质量 32.2 千克，钲间五字题铭通释「曾侯乙作持」。图 2.10 为同一口的合瓦形钟口和正鼓音名。 | Jenny F. So 编，[《Music in the Age of Confucius》](https://www.academia.edu/108386111/Music_in_the_age_of_Confucius)，Smithsonian Institution，2000，Percussion 章，第 42–43 页图 2.9、2.10 图说。另见[潘建明《曾侯乙編鐘音律研究》](https://www.shanghaimuseum.net/mu/asset1/20150520/e038186e-9533-4e61-9c02-cf79d59cca35.pdf#page=96)对五字题铭与标音的区分。 |
| 两个主音 | 第 50 行，中 3:8，鼓中「宫」**257.7 Hz**，鼓旁「徵曾」**306.2 Hz**。1979 年 1 月上海博物馆与复旦大学在湖北省博物馆测量，室温约 10 °C。中、上层试过出土丁字木槌和橡皮槌，正式测音用橡皮槌。原文报仪器最大相对误差 0.3%，约 5.18 音分。 | 上海博物馆青铜器研究组，[《曾侯乙編鐘頻率實測》](https://www.shanghaimuseum.net/mu/asset1/20150520/e038186e-9533-4e61-9c02-cf79d59cca35.pdf#page=92)，印页 89–92，原理及工具在 89–90 页，[频率表在印页 92，PDF 第 95 页](https://www.shanghaimuseum.net/mu/asset1/20150520/e038186e-9533-4e61-9c02-cf79d59cca35.pdf#page=95)。 |
| 音程 | 用原表的赫兹数计算，`1200 log₂(306.2/257.7) ≈ 298.54` 音分。十二平均律小三度为 300 音分。这点差距小于报告所说的仪器误差量级。交互保留原表读数，写「近一个小三度」。 | 同上。`model.ts` 的 `HZ` 和 `INTERVAL_CENTS`，由 `model.test.ts` 验算。 |

未取得《曾侯乙墓》全卷中这口钟的一套完整测绘尺寸。没有将别的甬钟的截面、壁厚、分音或衰减标成八号钟的实测值。

## 形制与动法

- [《考工记图说》图 18](https://www.xiangshanbang.org.cn/uploads/file/20240304/kaogongjitushuo.pdf#page=111)、[万全文讲解中的部位示意图](https://www.thepaper.cn/newsDetail_forward_2297081)和[湖北省博物馆甬钟局部](https://artsandculture.google.com/asset/the-chimes-of-zeng-hou-yi-part8/EAG4eO7x1NUxPw?hl=zh-cn)用于核对甬、旋、斡、铣、鼓部、钲间及枚的排布。每面两翼，各三排、每排三枚，前后合计 36 枚。参考[湖北省博物馆所示局部](https://artsandculture.google.com/asset/the-chimes-of-zeng-hou-yi-part5/oAFUFT9J-ZAoJQ?hl=zh-cn)和[同墓镈钟铭文的字形](https://www.thepaper.cn/newsDetail_forward_15020485)。金线为按字义和结构重写的示意，只做了可见面的题铭和音名，不作逐笔摹本。
- Jie Pan，[Acoustical properties of ancient Chinese musical bells](https://www.acoustics.asn.au/conference_proceedings/AAS2009/papers/p61.pdf)，ACOUSTICS 2009。图 11 的理想化示意以肩至铣端的高为 H。钟口长、短径取 0.8H、0.6H，肩宽、深取 0.6H、0.4H，正中口沿抬高 0.2H。`profile` 让两段圆弧围成截面，在铣处小幅倒圆，内弧按各自圆心减小半径。为匹配图录比例，暂取 H 为 430 毫米，加甬后总高才是实测的 750 毫米。壁厚基值 0.019H、局部音脊、竖向收分曲线、甬和兽首的细部尺寸、斜悬角及敲点高度均属造型估计。侧点在正中通向右铣的约三分之二处，具体取模型的斜向振腹，敲点在音名字形下方。
- 同文图 4 的最低一对周向振型为对称 (2,0)S 和反对称 (2,0)A。合瓦形破坏了圆截面的旋转对称性，使两种振动分出不同的固有频率。理想轴对称时这一对频率重合。真实的圆钟仍有许多其他分音，也可能有不对称性。不能笼统说所有圆钟永远只有一个音。
- 刘玉堂、张硕，[《曾侯乙编钟与中国古代艺术和科技成就》](https://www.wujhss.whu.edu.cn/d/file/rwb/dqml/2017-09-12/f3530bf9d2b96707f6bf8dc8f580e30a.pdf#page=5)，武汉大学学报（人文科学版）59 卷 5 期，2006，第 593–598 页。文中说明正鼓、侧鼓两种激发各有四条纵向节线，另一音受到抑制，同时描述音脊、隧、错金和高低浮雕蟠龙。另参照张怀等[两处激振的有限元研究](https://doi.org/10.1007/s11434-007-0322-x)，Chinese Science Bulletin 52，2007，2167–2173，图 5–8。真实运动包含多种振动和起音瞬态。
- 采用上述公认的节线分布进行几何近似。`φ` 是按两条半轴归一后的截面极角，从正中朝右计。`h` 是铣端到肩的归一化参数。正鼓取 `cos(2φ)`，侧鼓取 `sin(2φ)`，沿截面半径方向乘 `(1−h)²(1+h/2)`。两组零点错开 45°，各自的零点是另一组的极值。肩部收至零，壁上无额外节圈。这个近似没有对原器做有限元逆推，不代表真实材料的三维应力、偏移矢量或精确节线坐标。
- 画面每次单独显示占主导的振型。以 `2πft/1000` 推进相位，两周期分别约 3.88 秒和 3.27 秒。幅度最多放大显示到 0.062H，最后半个周期收尾，三周期后停止重绘。听到的音高和衰减保持正常时间。金砂是节线标记，没有模拟砂粒的运动。`casting.test.ts` 直接解压显示用网格验证节线，`model.test.ts` 验证相位、两组节点、钟口形状和放大时的内外壁次序。

## 声音

- 原器的两个主频直接驱动一组共用的阻尼振子。`sound.ts` 将每个 `A exp(−σt) sin(2πft)` 用二阶递推累加。换敲点改变每个振子的权重。两种声音有共同的频率成分，依据 Pan 图 3–7 及 [Wu 等，Sound analysis and synthesis of Marquis Yi of Zeng’s chime-bell set](https://doi.org/10.1121/1.4800059)，2013，第 2.2.2 节。后者的声谱来自复制品。
- Jianming Tsai、Zhiqing Jiang、Thomas D. Rossing，[Vibrational Modes of a Modern Chinese Two-Tone Bell](https://acoustics.asn.au/journal/Vol20No1.pdf#page=19)，Acoustics Australia，20 卷 1 期，表 1。全息测振对象是苏州的现代双音钟，最低一对 494、587 Hz。另取其 (3,0)、(4,0)、(5,0)、(2,1)、(3,1)、(4,1)、(2,2)、(5,1)、(5,2) 九对分音，均乘 `257.7/494` 作音色近似。表中同名两模态在铣处分别为波腹和节线。
- 王栢村等，[《曾侯乙編鐘之聲音特性探討》](https://val.npust.edu.tw/wp-content/uploads/2023/08/371-%E6%9B%BE%E4%BE%AF%E4%B9%99%E7%B7%A8%E9%90%98%E4%B9%8B%E8%81%B2%E9%9F%B3%E7%89%B9%E6%80%A7%E6%8E%A2%E8%A8%8E.pdf#page=7)，2022，第 29 届振动与噪音工程学术研讨会，表 7(a)。参考同音区的长枚复制钟 d-3（257、305 Hz），将两项衰减率 0.89、1.53 用作主模态振幅指数衰减的近似参数。两项主频仍用上海博物馆实测值。
- 高分音按 Pan 所述比基音退得快。权重和具体衰减常数、两种木击共振和触碰噪声、重复敲击的音量包络、最长 4.5 秒的干声缓冲、卷积回响和限幅是本作的听感选择。`sound.test.ts` 在 44.1、48 kHz 下检查频谱主次、峰位、分音衰减和边界。没有使用录音、外部音色库或乐曲。

## 仅用于 PLAN 的核对

- 图录第 43 页说到钟内锉磨会同时改变两音，位置决定各降多少。没有八号钟各点的减薄量与频移对照表。
- 刘玉堂、张硕文中所举 **126 块** 是**中层第三组第一号**钟的范和芯的合计。没有证据表明八号钟有 126 块外范。
- 曲尺形架、六位托梁铜人、丁字形木槌和长棒的分工见[湖北省博物馆的编钟说明](https://artsandculture.google.com/asset/the-chimes-of-zeng-hou-yi-part8/EAG4eO7x1NUxPw?hl=zh-cn)。[随州市政府资料](https://www.suizhou.gov.cn/gkxx/lyfw/yzsz/202001/t20200104_588562.shtml)指出个别大钟的第二音不明显。

## 生成和许可

从仓库根目录运行 `node scripts/bianzhong/cast.mjs` 生成带遮蔽的几何，`node scripts/bianzhong/ornament.mjs` 绘制浮雕和错金两张数值图，`python3 scripts/bianzhong/hall.py` 编译 `light.cpp` 并离线渲染厅堂。模型以 meshoptimizer 压缩，资源在 `art/`。后两条分别需要仓库已有的 sharp，以及 C++17 编译器和 cwebp。建模脚本、纹样、材质、木槌、厅堂、程序声场均为本项目原创，厅堂是宴饮场景的艺术设想。无第三方图像、模型、字体文件、环境贴图、录音或扫描数据随主题分发。代码和原创素材沿用仓库 [LICENSING.md](../../../../../LICENSING.md)。

