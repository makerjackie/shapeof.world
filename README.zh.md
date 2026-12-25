<h1 align="center">世界的形状</h1>

<p align="center"><b>能亲手玩的 3D 世界，看见万物怎么运行。</b><br>
钻进黑洞，剖开一颗跳动的心脏，把手表一层层拆开。免费，浏览器打开就能玩。</p>

<p align="center">
  <a href="https://shapeof.world/zh"><b>在线玩：shapeof.world</b></a>
  &nbsp;·&nbsp; <a href="https://shapeof.world/zh/worlds">全部世界</a>
  &nbsp;·&nbsp; <a href="https://shapeof.world/zh/films">短片</a>
  &nbsp;·&nbsp; <a href="./README.md">English</a>
</p>

<a href="https://shapeof.world/zh/black-hole-flyby"><img src="./.github/cover.webp" alt="在近处看一个黑洞，发光的圆盘被引力掰到了头顶" width="100%"></a>

<table>
  <tr>
    <td width="25%" align="center"><a href="https://shapeof.world/zh/scale-of-everything"><img src="./public/assets/posters/thumb/scale-of-everything.webp" alt="从原子到宇宙" width="100%"><br>从原子到宇宙</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/zh/eclipses"><img src="./public/assets/posters/thumb/eclipses.webp" alt="站进月亮的影子里" width="100%"><br>站进月亮的影子里</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/zh/watch-movement"><img src="./public/assets/posters/thumb/watch-movement.webp" alt="拆开一块机械表" width="100%"><br>拆开一块机械表</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/zh/heartbeat"><img src="./public/assets/posters/thumb/heartbeat.webp" alt="心脏跳一下" width="100%"><br>心脏跳一下</a></td>
  </tr>
  <tr>
    <td width="25%" align="center"><a href="https://shapeof.world/zh/moon-voyage"><img src="./public/assets/posters/thumb/moon-voyage.webp" alt="去月球，一路扔" width="100%"><br>去月球，一路扔</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/zh/typhoon-eye"><img src="./public/assets/posters/thumb/typhoon-eye.webp" alt="飞进台风眼" width="100%"><br>飞进台风眼</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/zh/cell-machines"><img src="./public/assets/posters/thumb/cell-machines.webp" alt="谁在你身体里走路？" width="100%"><br>谁在你身体里走路？</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/zh/aurora"><img src="./public/assets/posters/thumb/aurora.webp" alt="站在极光下面" width="100%"><br>站在极光下面</a></td>
  </tr>
</table>

每个世界都是拿来动手的：转一转，拆开，改一个数，看会发生什么。里面的数字要么是算出来的，要么来自公开的数据，每个世界都列出来源。手机和电脑都能玩，中英双语，不用安装，也不用注册。

## 在自己电脑上跑起来

需要 [Node.js](https://nodejs.org) 24 以上和 [pnpm](https://pnpm.io)。

```sh
git clone https://github.com/makerjackie/shapeof.world.git
cd shapeof.world
pnpm install
pnpm dev
```

打开 `http://localhost:3000`。英文在 `/`，中文在 `/zh`，第一次打开会跟着浏览器的语言走。

最大的模型和贴图不在 Git 里。开发服务器会在世界第一次用到时从 shapeof.world 取回来，所以每个世界在本地都能跑。

## 参与

- **有错、有毛病、翻译别扭，或者有想法**：[提 issue](https://github.com/makerjackie/shapeof.world/issues)，写上是哪个世界、你本来以为会看到什么。
- **PR** 暂时不收。项目另有商业授权，需要持有发布内容的全部权利：[CONTRIBUTING.md](./CONTRIBUTING.md)。
- **做自己的版本**：按下面的许可 fork 一份，做自己的世界。`pnpm world:new` 直接生成能跑的骨架。
- **打个招呼**：网站的[反馈页](https://shapeof.world/zh/feedback)，或 X 上的 [@maker_jackie](https://x.com/maker_jackie)。

## 许可

| 内容 | 许可 |
| --- | --- |
| 代码 | [AGPL-3.0](./LICENSE)。用在闭源产品里要另签[商业授权](./COMMERCIAL_LICENSE.md)。 |
| 我们自己的文字和画面 | [CC BY-NC 4.0](./CONTENT_LICENSE.md) |
| 第三方代码、数据、模型、字体和声音 | 各自的许可，写在每个世界旁边，汇总在 [OSS_NOTICES.md](./OSS_NOTICES.md) 和 [DATA_SOURCES.md](./DATA_SOURCES.md) |
| “Shape of the World / 世界的形状”名称和标志 | 不开放：[TRADEMARKS.md](./TRADEMARKS.md) |

完整边界见 [LICENSING.md](./LICENSING.md)。

## 给开发者

- **一个世界在哪**：`src/components/experiences/worlds/<id>/`，文字、来源和署名都在代码旁边；目录信息在 `src/data/worlds/catalog/`。怎么做一个世界见 [WORLDS.md](./WORLDS.md)。
- **用了什么**：TanStack Start、React、Three.js 和 React Three Fiber，个别世界另用 deck.gl、MapLibre、MuJoCo。跑在 Cloudflare Workers 上。
- **加载**：每个世界单独下载，带自己的样式和词典；列表只用小缩略图。打开一个世界，不用等别的世界。
- **别的文件夹**：`apps/music` 是 [music.shapeof.world](https://music.shapeof.world)；`infra/insights` 是匿名统计，`infra/press` 是短片的发布套件。`vendor/three-periodic-table` 改编自 Three.js 官方示例，改动后跑 `pnpm build:periodic-table`。
- **检查**：单个世界用 `pnpm world:check --id <world-id>`；全部用 `pnpm check`（类型、测试、生成文件、生产构建和体积上限）。没有托管的 CI。
- **部署**：`pnpm build && npx wrangler deploy`。Worker `shape-of-the-world` 服务 shapeof.world；2026-10-21 之前的旧站留在 `v2.shapeof.world`。

## 人

- [MakerJackie](https://github.com/makerjackie)：创作与维护。
- 余（[yuzerofish](https://github.com/yuzerofish)）：2026 年 7 月至 10 月参与设计与开发。

## 赞助

本项目由 叠加态社区（SUPERPOSITION）与 数耀量生（QuantSparkle）赞助。

<table>
  <tr>
    <td align="center" valign="middle">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./public/assets/sponsors/superposition-white.svg">
        <img src="./public/assets/sponsors/superposition-black.svg" alt="叠加态社区 SUPERPOSITION" width="240">
      </picture>
    </td>
    <td align="center" valign="middle">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./public/assets/sponsors/quantsparkle-white.png">
        <img src="./public/assets/sponsors/quantsparkle-black.png" alt="数耀量生 QuantSparkle" width="360">
      </picture>
    </td>
  </tr>
</table>

赞助方标识的权利说明见 [asset notice](./public/assets/sponsors/NOTICE.md)。
