# 人物和牲口的制作脚本

做出 `public/assets/qingming-scroll/v1-models/` 的 4 个文件。用 Blender 4.5 无界面运行，另需 numpy、scipy、Pillow（放在 `$QINGMING_WORK/pylib`）。

1. 从 [MakeHuman 仓库](https://github.com/makehumancommunity/makehuman) 的 `makehuman/data/` 取 `3dobjs/base.obj`、`rigs/default.mhskel`、`rigs/default_weights.mhw` 和 `targets/`，放到 `$QINGMING_WORK/mhd/`。这些素材是 CC0；它的程序代码是 AGPL，这里没有用。
2. 依次运行：

```sh
export QINGMING_WORK=/path/to/work
blender -b --python-exit-code 1 -P outfits.py -- short lady wife monk tunic robe boy vest gown top   # 衣服
blender -b --python-exit-code 1 -P hats.py -- all                                                    # 帽子和胡子
blender -b --python-exit-code 1 -P pack.py                                                           # 打包人物
blender -b --python-exit-code 1 -P beasts.py                                                         # 牲口
```

中间结果存在 `$QINGMING_WORK/cache/`，改了形状要先删掉对应的缓存。输出目录可用 `QINGMING_OUT` 改。
