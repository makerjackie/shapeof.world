# 太阳系贴图来源与授权（public/assets/solar-system/）

> 2026-12 起，「太阳系」世界改用 `v2/` 里的贴图，来源、许可和处理见
> `src/components/experiences/worlds/solar-system/SOURCES.md`。它仍共用这里的 `earth-bmng-4k.webp` 和
> `earth-night.webp`；下表其余文件供别的世界使用。旧的行星贴图已经删掉。

全部为等距圆柱投影（equirectangular 2:1）表面图，收敛到 ≤2048px 宽、每张 ≤1.5MB；例外是 moon-voyage 专用的 4K 文件（earth-bmng-4k.webp 4096px、moon-lroc-4k.jpg 4096px），为近景清晰度保留更高分辨率。
全部是 NASA 公有领域（Public domain）。

| 文件 | 内容 | 来源（作者/任务） | 授权 | 原始文件 URL | 本地处理 |
|---|---|---|---|---|---|
| sun.webp | 太阳全日面图 | NASA SDO/AIA，Wikimedia Commons「Map of the full sun」 | Public domain (NASA) | https://commons.wikimedia.org/wiki/File:Map_of_the_full_sun.jpg | 3000×1500 → 2048×1024 JPEG |
| earth-day.webp | 地球白昼 Blue Marble | NASA Visible Earth「Blue Marble」(2002, R. Stöckli) | Public domain (NASA) | 复用仓库已有 public/assets/earth-blue-marble.webp（2048×1024）；原始出处 https://visibleearth.nasa.gov/collection/1484/blue-marble | 复制后 +32% 饱和度、轻微压高光（-modulate 97,132,100）；2026-07 再 +18% 饱和度（屏幕直出偏灰） |
| earth-night.webp | 地球夜景 Black Marble 2016 | NASA Earth Observatory / NOAA VIIRS DNB，Wikimedia Commons「BlackMarble20161km」 | Public domain (NASA/NOAA) | https://commons.wikimedia.org/wiki/File:BlackMarble20161km.jpg | 43200×21600 → 2048×1024 JPEG |
| moon-lroc-2k.webp | 月球全球彩色图（LROC WAC 合成，CGI Moon Kit 2025） | NASA/GSFC/Arizona State University，Scientific Visualization Studio #4720 | Public domain (NASA) | https://svs.gsfc.nasa.gov/4720 （原始文件 lroc_color_2k.jpg，2048×1024） | -modulate 99,118,100 + sigmoidal-contrast 4（原图屏幕直出偏灰） |
| earth-bmng-4k.webp | 地球白昼 Blue Marble（陆地+浅水+地形晕渲，4K 版，moon-voyage 用） | NASA Visible Earth #57752「Blue Marble: Land Surface, Shallow Water, and Shaded Topography」(R. Stöckli) | Public domain (NASA) | https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57752/land_shallow_topo_8192.tif （8192×4096） | → 4096×2048 JPEG q84 |
| moon-lroc-4k.jpg | 月球全球彩色图 4K 版（LROC WAC 16bit sRGB，moon-voyage 用） | NASA/GSFC/Arizona State University，Scientific Visualization Studio #4720 | Public domain (NASA) | https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_16bit_srgb_4k.tif （4096×2048 16bit） | → 8bit JPEG q86，-modulate 99,118,100 + sigmoidal-contrast 4 |
| moon-ldem-bump.jpg | 月球高程灰度图（LRO LOLA，bumpMap 用） | NASA/GSFC，Scientific Visualization Studio #4720 | Public domain (NASA) | https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/ldem_4_uint.tif （1440×720 16bit uint） | → 8bit 灰度 JPEG |
