# 潮湾街面与画面采样

本页补记这次改动。原有的断面尺寸、地层次序、供排水、潮位、地铁运营与出处见 [SOURCE.md](./SOURCE.md)。城市和车辆均为虚构。下面的数字用于校核比例，资料访问日期均为 2026-12-31（北京时间）。

## 同一条街上的尺度

长、宽、高、轴距以毫米计。参考车是量级样本，表中模型数值是设计尺寸。车身尺寸不含外伸的后视镜、号牌和顶灯。各组车身曲线、涂装、车灯和标识由本项目独立设计。

| 对象 | 查到的尺寸或限制 | 采用的模型值与取舍 |
| --- | --- | --- |
| 轿车、出租车 | [比亚迪 SEAL 参数表，第 2 页](https://www.byd.com/material/byd-site/america-public/flyer/seal-flyer-en-20230626.pdf#page=2) 4800 × 1875 × 1460，轴距 2920 | 溜背和三厢车共用 4760 × 1880 × 1470 的标称尺寸，轴距 2860。出租车缩至 4650 × 1810 × 1490，轴距 2720 |
| SUV | [比亚迪 ATTO 3 用户手册，第 191 页](https://www.byd.com/material/byd-site/th/support/byd-atto3-owner-s-manual-right-1227.pdf#page=191) 4455 × 1875 × 1615，轴距 2720 | 4480 × 1880 × 1620，轴距 2730 |
| 面包车 | [上汽通用五菱宏光 V 参数表](https://www.sgmw.com.cn/carDetail?id=34) 4425 × 1670 × 1860，轴距 2850 | 4430 × 1690 × 1880，轴距 2850，侧面加滑门导轨 |
| 小货车 | [上汽通用五菱荣光小卡参数表](https://www.sgmw.com.cn/carDetail?id=36) 单排短厢版 4535 × 1595 × 1870，轴距 3050，货厢长 2710 | 4580 × 1640 × 1910，轴距 3050。单排座，货箱和后轮独立于驾驶室 |
| 公交车 | [宇通 U10，LF 低地板版](https://en.yutong.com/products/U10-param.shtml) 10570 × 2550 × 3190 | 10560 × 2540 × 3190，轴距 5810 为造型取值。把乘降门放在人行道一侧 |
| 电动自行车 | [GB 17761—2024，第 12 页](https://www.wlmq.gov.cn/wlmqs/c119339/202501/2bed807bf95d48e88212e084258719c2/files/%E9%99%84%E4%BB%B6GB17761-2024%E7%94%B5%E5%8A%A8%E8%87%AA%E8%A1%8C%E8%BD%A6%E5%AE%89%E5%85%A8%E6%8A%80%E6%9C%AF%E8%A7%84%E8%8C%83.pdf#page=12) 前后轮中心距上限 1250。[工信部标准问答，问题一](https://wap.miit.gov.cn/jgsj/xfpgys/qg/art/2025/art_a0e9e4209a104768b58b96192b779b03.html) 最高设计车速 25 公里/小时 | 轴距取 1110，轮胎外径 480。含车把及骑手的外包框约 1620 × 620 × 1690。未减速时每秒移动 9.1 × 0.43 米，即约 14.1 公里/小时 |

车速比例、车流间隔、轮辋、轮拱间隙及车内剪影都是画面取值。轴位和轮胎半径在 [vehicle-body.ts](./vehicle-body.ts) 与 [car-motion.ts](./car-motion.ts)，轮转角取有符号的路程除以半径。在 [rendering.test.ts](./rendering.test.ts) 用实际顶点检验接地点、车身量级和有限数值。停车层使用简模，车道上除溜背车外的乘员用有视差的车窗着色表现。

## 表面与采样

- 路面仍在模型高度 9.600 米。将下方路基顶面退至 9.594 米，6 毫米仅为分开原本重叠的表面，与道路结构规范无关。路面骨料、幕墙反射和剖面内的砂砾、裂隙为程序纹理，纹理尺度按屏幕辨识度取舍，不代表地质采样。
- [Three.js 贴图文档](https://threejs.org/docs/pages/Texture.html) 说明缩小时的三线性过滤、多级纹理和各向异性。[Khronos 的 WebGL 各向异性过滤扩展](https://registry.khronos.org/webgl/extensions/EXT_texture_filter_anisotropic/) 定义了硬件上限的查询方法。细部贴图申请 8 倍，实际值受设备限制。
- 透视投影以仓库安装的 Three.js 的 Matrix4.makePerspective 和 PerspectiveCamera.updateProjectionMatrix 为准。距相机沿视线深度为 z 的横截面每米所占像素为画布像素高乘投影矩阵纵向尺度再除以 2z。普通 b 位透视深度在该处每级约跨 z² × (1/近面 − 1/远面) / (2ᵇ − 1) 米，由投影式求导。场景按实际屏幕宽度在 0.91 到 2.45 像素间渐换细杆表示，阈值是本场景的测试结果。
- 阴影核的屏幕坐标旋转见仓库安装的 Three.js 的 src/renderers/shaders/ShaderChunk/shadowmap_pars_fragment.glsl.js。这里仅对本场景接收阴影的材质固定核方向。太阳和阴影相机固定，原点对齐纹素中心。多重采样数、深度位数及帧差由实际 WebGL 上下文与逐帧画面测得，不假定所有设备相同。

## 出处与许可

上述网页只作事实核对。未复制车厂图片、模型、图标、商标、字形、贴图或声音。车辆、骑手、材质和远景立面均由本目录的 TypeScript、Canvas 2D 和着色器生成，无外部二进制模型或新增媒体下载。沿用仓库的 Three.js（MIT）以及原站字体和控件。原创代码与内容的许可按仓库 [LICENSING.md](../../../../../LICENSING.md) 执行。
