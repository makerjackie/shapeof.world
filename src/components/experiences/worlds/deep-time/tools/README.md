# 烘图的程序

先把原始数据放进 `$DEEP_WORK/raw/`：

| 文件夹 | 从哪下 |
|---|---|
| `dem6/x/` | <https://zenodo.org/records/5460860> 的 `Scotese_Wright_2018_Maps_1-88_6minX6min_PaleoDEMS_nc.zip`，解开 |
| `rot19/x/` | <https://zenodo.org/records/7994000> 里 v19o_r1c 那一包，解开 |
| `clim/clim.nc` | Li 等 2022 的月平均数据：<https://ndownloader.figshare.com/files/35396138> |
| `tiles/{x}-{y}.png` | `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/4/{x}/{y}.png`，x、y 各 0 到 15 |
| `day.jpg` | NASA Blue Marble Next Generation，`world.topo.200407.3x5400x2700.jpg` |

再依次运行：

```
python plates.py rot19   # 今天每个地方属于哪块板，每块板怎么转
python bake.py           # 109 张时代图、今天的高低和颜色、板块图；放进 out/ 和 world/
python cities.py         # 看几个城市在各个年代的纬度、高低、冷热
```

`out/` 里的放素材桶，`world/` 里的放 `../art/`。
