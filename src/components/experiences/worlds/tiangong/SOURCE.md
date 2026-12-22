# 中国空间站

- 代码由本项目的影片工程整理而来。三维模型、舱内光照和 360° 视点都是自己做的，尺寸和构型的依据见 `record.js`，页面里点「资料」可以看到全部出处。
- 大文件放在 R2 的 `tiangong/v1/`，以 `/assets/tiangong/v1/` 提供。换文件要用新的版本目录，并改 `host.js` 和 `src/worker/world-assets.ts`。
- 本地开发时，把同名文件放进 `public/assets/tiangong/v1/`（已在 `.gitignore` 里）。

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
