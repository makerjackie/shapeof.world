# 中国空间站

- 代码由本项目的影片工程整理而来。三维模型、舱内光照和 360° 视点都是自己做的，尺寸和构型的依据见 `record.js`，页面里点「资料」可以看到全部出处。
- 大文件放在 R2 的 `tiangong/v2/`，以 `/assets/tiangong/v2/` 提供。换文件要用新的版本目录，并改 `host.js`。
- 本地开发时，把同名文件放进 `public/assets/tiangong/v2/`（已在 `.gitignore` 里）。

## 绕飞构型与误差

- 主场景选取 2023 年 10 月 30 日神舟十六号离站后的三舱两船。[舱段设计论文](https://doi.org/10.34133/space.0035)和工程资料给出三舱的长度、最大直径与连接关系。舱外附件按[神舟十六号绕飞的三张照片](https://news.cctv.com/2023/11/28/ARTIPaNF0eAa0wlersdu4TiJ231128.shtml)估算，不代表官方工程模型。
- 以两实验舱的太阳翼作平面参照，在三个机位分别估算两艘飞船翼板的宽度、分缝和翼根位置。天舟翼板短边约 3 米，神舟约 2 米。测试中的像素坐标对应第三张 1778 × 1280 的照片，容差仅用于发现明显偏移。太阳翼可转动，二维投影不能证明三维尺寸精度。
- 问天上方折起的两段长杆在第三张照片中各能辨认出约 60 像素，结合[工程办公布的两臂长度](https://www.cmse.gov.cn/xwzx/202306/t20230608_53862.html)推测为大机械臂。两杆中点约在像素 (1149, 759)。视差、阴影和拍摄角度影响定位，末端连接点、关节角度和天线指向均为示意。小机械臂在该组照片中的停靠位置无法确认，主场景省略。建造阶段另用早期示意姿态。可见标识不代表全站数量。
- 梦天载荷舱有[两块展开平台和一块固定平台](https://www.cmse.gov.cn/fxrw/mengtian/mtjj/202211/t20221106_51282.html)。朝天面、对地面和挂点布局参考[2019 年科学实验资源手册图 6.2](https://www.cmse.gov.cn/gfgg/201904/P020200225328481496691.pdf#page=62)。平台边界、支撑、适配器和载荷布置均为示意。货物出舱剖面隐藏两块展开平台，便于观察舱门运动。

## 第三方素材

| 文件 | 来源 | 许可 |
| --- | --- | --- |
| `earth`、`clouds`、`canary`、`coast` | NASA Earth Observatory、NASA JSC（ISS064-E-6296） | NASA 影像，注明来源 |
| `fig*` | Wang, Zhang & Wang (2023), doi.org/10.34133/space.0035 | CC BY 4.0 |
| `aft`、`array`、`exercise`、`gathering`、`wti` | 中国载人航天工程办公室，经 Wikimedia Commons | CC BY 4.0 |
| `lab` | 中国新闻网，经 Wikimedia Commons | CC BY 3.0 |
| `thi`、`wth`、`mti`、`mtr` | 中国新闻网，经 Wikimedia Commons | CC BY 4.0 |
| `berth`、`kitchen`、`tech`、`hall` | Shujianyang，经 Wikimedia Commons | CC0 |

照片只做了缩放和格式转换。每张图的原始页面写在 `record.js` 的 `sources` 里，看图时也会显示。中国载人航天工程办公室的绕飞全景原图只提供链接，没有收入本仓库。

配乐《两圈之后》由本项目用 Suno 生成。

## 模块

`runtime.js` 是入口，`stage.html` 和 `styles/stage.css` 是界面。`host.js` 提供作用域内的 document、计时器、素材路径和英文替换，`content.en.json` 是中英对照。外形在 `hardware.js` 等文件，舱内在 `inside.js`、`racks.js`、`fittings.js`，漫游在 `roam.js` 和 `transit.js`。

改动舱内网格的顶点数会让预先计算的光照失效，控制台会提示 `Cabin layout changed`，画面退回实时光照。
