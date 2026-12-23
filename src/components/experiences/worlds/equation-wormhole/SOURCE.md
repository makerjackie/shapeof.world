# 公式虫洞

## 第三方图片

五幅肖像都是公有领域，存在 `equation-wormhole-portraits.ts` 里，只剩 80×100 的亮度格子，用来排粒子的位置。

| 肖像 | 作者 | 原始页面 |
| --- | --- | --- |
| 牛顿 | Godfrey Kneller 绘，1689 年 | [Commons](https://commons.wikimedia.org/wiki/File:Portrait_of_Sir_Isaac_Newton,_1689_(head_shot_crop).jpg) |
| 麦克斯韦 | G. J. Stodart 版画，依据 Fergus 拍的照片，1882 年出版 | [Commons](https://commons.wikimedia.org/wiki/File:James_Clerk_Maxwell_big.jpg) |
| 爱因斯坦 | 诺贝尔奖官方照片，约 1921 年，可能由 Herman Mishkin 拍摄 | [Commons](https://commons.wikimedia.org/wiki/File:Albert_Einstein_(Nobel).png) |
| 玻尔 | AB Lagrelius & Westphal 拍摄，约 1922 年 | [Commons](https://commons.wikimedia.org/wiki/File:Niels_Bohr.jpg) |
| 欧拉 | Jakob Emanuel Handmann 绘，1753 年，巴塞尔美术馆藏 | [Commons](https://commons.wikimedia.org/wiki/File:Leonhard_Euler.jpg) |

改动：裁剪，转成灰度，拉开对比，缩到 80×100，稍微锐化，边缘淡出。麦克斯韦那幅还反了黑白。脚本是 `bake-portraits.mjs`，原图的 SHA-256 记在生成的文件里。爱因斯坦那幅用的是 Commons 上 2011 年的版本，后来换成了更大的扫描，是同一张照片。

其余画面都由代码生成。
