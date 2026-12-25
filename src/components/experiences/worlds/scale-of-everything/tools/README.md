# 怎么重做这些图

需要 Python 3（numpy、scipy、pillow、tifffile）和 Blender 5.2。原始数据放在一个文件夹里，用 `SCALE_SOURCES` 指过去：哨兵二号 T51RTP、T50RQU 真彩色图，和 T51RTP 的波段、OpenStreetMap 的西湖一带、NASA 的蓝色弹珠、黑色弹珠和云、WMAP ILC 图、PDB 1KX5 和 1BNA、HYG 4.1。

1. `frame.py`：那一刻，天上的东西各在画面的哪个方向。后面都用它。
2. `prep_lake.py`，`veins.py`，然后 `blender -b -P lake.py -- p 2048 80 2600,1100,460,190,80,33,14,6,2.5,1.1,0.45,0.18,0.075,0.03,0.012`：荷塘和西湖。
3. `blender -b -P micro.py -- skin p 2048 96 8000,3300,1300,550`，`… skin … 220,90`，`… cells p 2048 110 160,68,28,12`：叶面和细胞。
4. `prep_chroma.py`，然后 `blender -b -P chroma.py -- far p 2048 96 5000,2000,800,330`，`… near … 130,52`，`… atoms … 21,8.5,3.5,1.5,0.65`：染色质到原子。
5. `density.py 1kx5数据 输出 第4步的图 2048 21 8.5 3.5 1.5 0.65`：把 25 纳米以内的五张换成按电子云画的。
6. `ground.py`，再 `coast.py`：卫星图和地球。
7. 银河系以外。用的是本站短片《从夸克到宇宙》的银河系模型和宇宙模拟，那些文件不在这个仓库里，用 `SCALE_FILM` 指过去。`milkyway.mjs`（打开 `milkyway.html`，用显卡画）和 `milkyway_colour.py`：银河系；`web.py … plates`：近处的星系、宇宙网和宇宙的边；`web.py … live`：`galaxies.bin`；`disc.mjs`：银河系里的散星。
8. `stars.py 输出文件夹`，`stars_small.py`，`globe.py 输出文件夹`，`pack.py 输出文件夹`，`pack_ends.py`：压成网页用的文件，写出 `art/plates.json`。

内存要留足：第 6、7 步每个脚本占几个 GB，一次只跑一个。

`blend_leaf.py` runs last: it puts the two sets together and gives every leaf picture between 8 mm and 0.1 mm the broad light and dark of the wider one, so the veins run on and no patch shows in the middle.
