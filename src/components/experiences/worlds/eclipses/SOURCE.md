# 本影与半影中的日食和月食

## 第三方图片

都是 NASA 影像，注明来源即可使用。路径从 `public/assets/` 算起。

| 文件 | 画面 | 作者 | 原始页面 | 改动 |
| --- | --- | --- | --- | --- |
| `earth-blue-marble.webp` | 地球昼面，2002 年 | Reto Stöckli、Robert Simmon，NASA 戈达德航天中心 | [Blue Marble](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) | 见下 |
| `tides/earth-night-black-marble.webp` | 夜晚灯光，2016 年 | Joshua Stevens，NASA 地球观测站；数据由戈达德航天中心 Miguel Román 提供 | [Black Marble](https://science.nasa.gov/earth/earth-observatory/night-light-maps-open-up-new-applications-90008/) | 缩小 |
| `solar-system/moon-lroc-2k.webp` | 月面 | Ernie Wright（USRA），NASA 科学可视化工作室；数据来自亚利桑那州立大学 LROC 团队 | [CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/) | 加深颜色和对比 |

`earth-blue-marble.webp` 不是直接从 NASA 下载的，取自 three.js 的示例文件 [earth_atmos_2048.jpg](https://github.com/mrdoob/three.js/blob/dev/examples/textures/planets/earth_atmos_2048.jpg)。那份文件的底图是 NASA 的，颜色和海冰被改过，three.js 没有写是谁改的，没查到。

## AI 生成的图片

`eclipses/ground-*.webp` 六张城市天际线由 AI 生成，不是实拍，见 `public/assets/eclipses/NOTICE.md`。

太阳、月亮、影锥和天空由代码生成。
