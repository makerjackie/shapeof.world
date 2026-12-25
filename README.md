<h1 align="center">Shape of the World</h1>

<p align="center"><b>Interactive 3D worlds that show how things work.</b><br>
Fall toward a black hole, open a beating heart, take a watch apart. Free, in your browser.</p>

<p align="center">
  <a href="https://shapeof.world"><b>Play online at shapeof.world</b></a>
  &nbsp;·&nbsp; <a href="https://shapeof.world/worlds">All worlds</a>
  &nbsp;·&nbsp; <a href="https://shapeof.world/films">Films</a>
  &nbsp;·&nbsp; <a href="./README.zh.md">中文</a>
</p>

<a href="https://shapeof.world/black-hole-flyby"><img src="./.github/cover.webp" alt="A black hole seen from close by, its glowing disc bent over the top by gravity" width="100%"></a>

<table>
  <tr>
    <td width="25%" align="center"><a href="https://shapeof.world/scale-of-everything"><img src="./public/assets/posters/thumb/scale-of-everything.webp" alt="From atom to universe" width="100%"><br>From atom to universe</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/eclipses"><img src="./public/assets/posters/thumb/eclipses.webp" alt="Inside the Moon’s shadow" width="100%"><br>Inside the Moon’s shadow</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/watch-movement"><img src="./public/assets/posters/thumb/watch-movement.webp" alt="Inside a mechanical watch" width="100%"><br>Inside a mechanical watch</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/heartbeat"><img src="./public/assets/posters/thumb/heartbeat.webp" alt="One heartbeat" width="100%"><br>One heartbeat</a></td>
  </tr>
  <tr>
    <td width="25%" align="center"><a href="https://shapeof.world/moon-voyage"><img src="./public/assets/posters/thumb/moon-voyage.webp" alt="To the Moon, piece by piece" width="100%"><br>To the Moon, piece by piece</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/typhoon-eye"><img src="./public/assets/posters/thumb/typhoon-eye.webp" alt="Into the eye of a typhoon" width="100%"><br>Into the eye of a typhoon</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/cell-machines"><img src="./public/assets/posters/thumb/cell-machines.webp" alt="Who is walking inside you?" width="100%"><br>Who is walking inside you?</a></td>
    <td width="25%" align="center"><a href="https://shapeof.world/aurora"><img src="./public/assets/posters/thumb/aurora.webp" alt="Under the northern lights" width="100%"><br>Under the northern lights</a></td>
  </tr>
</table>

Every world is something to do, not something to read. Turn it, take it apart, change a value and watch what happens. The numbers are calculated or come from published data, and each world lists its sources. It all runs on phones and computers, in English and Chinese, with nothing to install and no sign-up.

## Run it on your computer

You need [Node.js](https://nodejs.org) 24 or newer and [pnpm](https://pnpm.io).

```sh
git clone https://github.com/makerjackie/shapeof.world.git
cd shapeof.world
pnpm install
pnpm dev
```

Open `http://localhost:3000`. English is at `/`, Chinese at `/zh`; the first visit follows the language of your browser.

The largest models and textures are not in Git. The dev server fetches them from shapeof.world the first time a world asks for them, so every world works locally.

## Take part

- **Something wrong, broken or badly translated? Have an idea?** [Open an issue](https://github.com/makerjackie/shapeof.world/issues). It helps to name the world and what you expected to see.
- **Pull requests** are not accepted for now. The project also offers a commercial licence, so it has to hold the rights to everything it ships: [CONTRIBUTING.md](./CONTRIBUTING.md).
- **Your own version**: fork it and build your own worlds under the licences below. `pnpm world:new` writes a working skeleton.
- **Say hello**: [@maker_jackie](https://x.com/maker_jackie) on X, or the [feedback page](https://shapeof.world/feedback).

## Licences

| What | Licence |
| --- | --- |
| Code | [AGPL-3.0](./LICENSE). For use in a closed product there is a separate [commercial licence](./COMMERCIAL_LICENSE.md). |
| Our own text and visual work | [CC BY-NC 4.0](./CONTENT_LICENSE.md) |
| Third-party code, data, models, fonts and sound | Their own licences, listed beside each world and in [OSS_NOTICES.md](./OSS_NOTICES.md) and [DATA_SOURCES.md](./DATA_SOURCES.md) |
| The name “Shape of the World / 世界的形状” and the logo | Not licensed: [TRADEMARKS.md](./TRADEMARKS.md) |

The exact boundaries are in [LICENSING.md](./LICENSING.md).

## For developers

- **Where a world lives**: `src/components/experiences/worlds/<id>/`, with its texts, sources and credits next to the code. Its entry in the catalogue is in `src/data/worlds/catalog/`. [WORLDS.md](./WORLDS.md) (in Chinese) describes how one is made.
- **Built with** TanStack Start, React, Three.js and React Three Fiber, plus deck.gl, MapLibre and MuJoCo where a world needs them. It runs on Cloudflare Workers.
- **Loading**: each world is a separate download with its own styles and dictionary, and lists use small thumbnails, so opening one world never pays for the others.
- **Other folders**: `apps/music` is [music.shapeof.world](https://music.shapeof.world); `infra/insights` holds the anonymous statistics, `infra/press` the press kits of the films. `vendor/three-periodic-table` adapts the official Three.js example; run `pnpm build:periodic-table` after changing it.
- **Checks**: `pnpm world:check --id <world-id>` for one world; `pnpm check` for everything (types, tests, generated files, a production build and size limits). There is no hosted CI.
- **Deploy**: `pnpm build && npx wrangler deploy`. The Worker `shape-of-the-world` serves shapeof.world; the site as it was before 21 October 2026 stays at `v2.shapeof.world`.

## People

- [MakerJackie](https://github.com/makerjackie): creator and maintainer.
- Yu ([yuzerofish](https://github.com/yuzerofish)): design and development, July to October 2026.

## Sponsors

This project is sponsored by 叠加态社区 (SUPERPOSITION) and 数耀量生 (QuantSparkle).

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

Rights for sponsor logos: [asset notice](./public/assets/sponsors/NOTICE.md).
