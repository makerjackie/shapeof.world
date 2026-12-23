# 中国空间站

- 代码由本项目的影片工程整理而来。三维模型、舱内光照和 360° 视点都是自己做的，尺寸和构型的依据见 `record.js`，页面里点「资料」可以看到全部出处。
- 大文件放在 R2 的 `tiangong/v2/`，以 `/assets/tiangong/v2/` 提供。换文件要用新的版本目录，并改 `host.js`。
- 本地开发时，把同名文件放进 `public/assets/tiangong/v2/`（已在 `.gitignore` 里）。

## 第三方素材

| 文件 | 画面 | 作者 | 许可 | 原始页面 |
| --- | --- | --- | --- | --- |
| `aft` | 从后方看空间站 | 中国载人航天工程办公室 | CC BY 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Rear_view_of_Tiangong_Space_Station.jpg) |
| `array` | 问天舱的柔性太阳翼 | 中国载人航天工程办公室 | CC BY 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Wentian_solar_array.jpg) |
| `exercise` | 聂海胜在跑台上锻炼 | 中国载人航天工程办公室 | CC BY 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Exercise_on_Tiangong.jpg) |
| `gathering` | 两个乘组在轨会师 | 中国载人航天工程办公室 | CC BY 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:First_gathering_on_Tiangong.jpg) |
| `wti` | 问天舱内 | 中国载人航天工程办公室 | CC BY 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Interior_of_Wentian.jpg) |
| `berth` | 天和模拟舱的睡眠区 | Shujianyang，摄于中国国家博物馆 | CC0 | [Commons](https://commons.wikimedia.org/wiki/File:Tianhe_core_module_mockup_interior_at_NMC_04.jpg) |
| `kitchen` | 太空厨房展品 | Shujianyang，摄于中国国家博物馆 | CC0 | [Commons](https://commons.wikimedia.org/wiki/File:Tianhe_core_module_interior_at_NMC_03.jpg) |
| `tech` | 人系统研究机柜展品 | Shujianyang，摄于中国国家博物馆 | CC0 | [Commons](https://commons.wikimedia.org/wiki/File:Tianhe_core_module_interior_at_NMC_02.jpg) |
| `hall` | 天和显示屏展品 | Shujianyang，摄于中国国家博物馆 | CC0 | [Commons](https://commons.wikimedia.org/wiki/File:Tianhe_core_module_interior_at_NMC_01.jpg) |
| `lab` | 天和舱在地面 | 中国新闻社（YouTube 视频截图） | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Review_the_wonderful_moments_of_Tianhe_core_cabin_mission_in_120_seconds.webm) |
| `thi` | 神舟十二号乘组进入天和 | 中国新闻社（YouTube 视频截图） | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:%E7%A5%9E%E8%88%9F%E5%8D%81%E4%BA%8C%E5%8F%B73%E5%90%8D%E8%88%AA%E5%A4%A9%E5%91%98%E9%A1%BA%E5%88%A9%E8%BF%9B%E9%A9%BB%E5%A4%A9%E5%92%8C%E6%A0%B8%E5%BF%83%E8%88%B11.png) |
| `wth` | 神舟十四号乘组进入问天 | 中国新闻社（YouTube 视频截图） | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:%E7%A5%9E%E8%88%9F%E5%8D%81%E5%9B%9B%E5%8F%B7%E8%88%AA%E5%A4%A9%E5%91%98%E4%B9%98%E7%BB%84%E9%A1%BA%E5%88%A9%E8%BF%9B%E5%85%A5%E9%97%AE%E5%A4%A9%E5%AE%9E%E9%AA%8C%E8%88%B12.png) |
| `mti` | 神舟十四号乘组进入梦天 | 中国新闻社（YouTube 视频截图） | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:%E2%80%9C%E6%A2%A6%E5%A4%A9%E3%80%81%E9%97%AE%E5%A4%A9%EF%BC%8C%E5%A4%A9%E5%AE%AB%E6%A2%A6%E5%9C%86%EF%BC%81%E2%80%9D%E7%82%B9%E8%B5%9E%E7%A5%9D%E8%B4%BA%E7%A5%9E%E8%88%9F%E5%8D%81%E5%9B%9B%E5%8F%B7%E8%88%AA%E5%A4%A9%E5%91%98%E8%BF%9B%E5%85%A5%E6%A2%A6%E5%A4%A9%E8%88%B1%EF%BC%812.png) |
| `mtr` | 梦天舱内资料画面 | 中国新闻社（YouTube 视频截图） | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:%E2%80%9C%E6%A2%A6%E5%A4%A9%E2%80%9D%E6%9D%A5%E5%95%A6%EF%BC%81%E9%99%A4%E4%BA%86%E5%AE%9E%E9%AA%8C%E6%9F%9C%E8%BF%98%E5%B8%A6%E4%BA%86%E2%80%9C%E5%88%92%E8%88%B9%E6%9C%BA%E2%80%9D1.png) |
| `fig1–5、8、10–12、17` | 论文里的构型图和照片 | Wang、Zhang、Wang（2023） | CC BY 4.0 | [论文](https://doi.org/10.34133/space.0035) |
| `earth` | 地球表面，2004 年 7 月 | NASA 地球观测站，Reto Stöckli | NASA 影像，注明来源 | [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) |
| `clouds` | 全球云图，2002 年 | NASA 戈达德航天中心，Reto Stöckli、Robert Simmon | NASA 影像，注明来源 | [Blue Marble](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) |
| `canary` | 加那利群岛的云涡 | NASA 地球观测站，Allison Nussbaum，VIIRS 数据 | NASA 影像，注明来源 | [原页面](https://science.nasa.gov/earth/earth-observatory/swirly-clouds-in-the-canaries-151216/) |
| `coast` | 红海海岸，照片 ISS064-E-6296 | NASA 约翰逊航天中心 | NASA 影像，注明来源 | [原页面](https://science.nasa.gov/earth/earth-observatory/red-sea-rainforests-148104/) |

照片只缩小、转成 WebP，论文配图只转成 WebP。看图时会显示作者、许可和原始页面，链接写在 `record.js` 的 `sources` 里。

`lab`、`thi`、`wth`、`mti`、`mtr` 取自中国新闻社在 YouTube 上的视频，视频页标明“知识共享署名许可”。Commons 把后四张写成 4.0，但视频发布在 2021 和 2022 年，YouTube 当时用的是 3.0，所以这里写 3.0。`mtr` 的画面上标有中国载人航天工程办公室。

中国载人航天工程办公室的绕飞全景原图只提供链接，没有收入本仓库。

`room*`、`look*`、`detail*`、`orbital` 是本项目自己渲染的图，不是照片。

配乐《两圈之后》由本项目用 Suno 生成。

## 模块

`runtime.js` 是入口，`stage.html` 和 `styles/stage.css` 是界面。`host.js` 提供作用域内的 document、计时器、素材路径和英文替换，`content.en.json` 是中英对照。外形在 `hardware.js` 等文件，舱内在 `inside.js`、`racks.js`、`fittings.js`，漫游在 `roam.js` 和 `transit.js`。

改动舱内网格的顶点数会让预先计算的光照失效，控制台会提示 `Cabin layout changed`，画面退回实时光照。
