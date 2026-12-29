# 太阳系短导览的计算

下列资料于 2026-12-29 核对。原有图像、模型、授权与全部实验见 [SOURCES.md](./SOURCES.md)。本次没有新增媒体。

## 从一颗地球量到月球

- [JPL 行星物理参数](https://ssd.jpl.nasa.gov/planets/phys_par.html)给出赤道半径。按水、金、地、火、木、土、天王、海王的顺序，模型取 2440.5、6051.8、6378.1、3396.2、71492、60268、25559、24764 公里，小数最多保留一位。[JPL 卫星物理参数](https://ssd.jpl.nasa.gov/sats/phys_par/)给出月球平均半径 1737.4 公里。
- [NASA 月球资料](https://science.nasa.gov/moon/facts/)给出平均中心距 384400 公里。减去地球和月球各一个半径，球面之间空出 376284.5 公里。[NASA 超级月亮](https://science.nasa.gov/moon/supermoons/)给出的近地点和远地点代表值为 363300 和 405500 公里，每月会变。
- 土星是扁的。把它横过来沿两极量，按 [NASA 土星参数](https://nssdc.gsfc.nasa.gov/planetary/factsheet/saturnfact.html)的扁率 0.09796，宽度为 2 × 60268 × (1 − 0.09796) 公里。其余六颗用赤道直径。按这一摆法，七颗总宽约 376135.3 公里，平均月距富余约 149 公里，典型近地点还差约 20951 公里。七颗都用赤道直径时，平均月距也不够。忽略光环、引力和大气，近地点把月球沿等距圆弧移开以免穿插。计算见 `model.ts` 与 `comparison.test.ts`。
- 木星赤道直径约为地球的 11.2 倍。[NASA 土星环表](https://nssdc.gsfc.nasa.gov/planetary/factsheet/satringfact.html)列出 A 环外缘半径 136780 公里，主环横跨约 27 万公里。[NASA 土星资料](https://science.nasa.gov/saturn/facts/)给出主环典型厚度约 10 米。

## 从一束光量到旅行者 1 号

- [NASA 任务记录](https://science.nasa.gov/mission/voyager/voyager-1/)记载 1977-09-05 发射、1979-03-05 飞掠木星。出发镜头从本地轨道首个时刻 14:00 UTC 起，已在升空之后。
- [轨道数据及许可](../../../../../public/assets/solar-system/voyager/SOURCES.md)记录了 NASA/JPL NAIF 数据和取样误差。原轨道截至 2026-09-18 00:00 UTC。旧链接保留原始时间轴。新导览进入结尾时按浏览器时钟取 UTC，分享链接记录这次估算时刻。超出轨道覆盖后按末端日心速度匀速外推飞船，以 [JPL 行星近似位置](https://ssd.jpl.nasa.gov/planets/approx_pos.html)计算同一时刻的地月质心近似地心。将两个位置统一到黄道 J2000 坐标后取差向量长度。没有实时遥测，忽略飞船后续加减速、站址和传播过程中的相对运动。
- 取 [JPL 天文常数](https://ssd.jpl.nasa.gov/astro_par.html)的真空光速 299792.458 公里每秒，按同时刻几何距离除以光速估计单程时间。平均地月中心距约需 1.282 秒。[JPL Horizons 复核](https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=%27-31%27&CENTER=%27500%40399%27&EPHEM_TYPE=VECTORS&VEC_TABLE=3&TIME_TYPE=UT&START_TIME=%272026-12-29+00%3A00%27&STOP_TIME=%272026-12-30+00%3A00%27&STEP_SIZE=%271+d%27&OUT_UNITS=KM-S&CSV_FORMAT=YES)以地心为原点，2026-12-29 00:00 UT 到飞船的距离为 25961372103 公里，光时 86597.816 秒。该值只用于 `voyager/voyager.test.ts` 的独立对照，界面从轨道计算。
