# 怎么重做这些图

需要 Python 3（numpy、scipy、pillow、tifffile）和 Blender 5.2。原始数据放在一个文件夹里，用 `SCALE_SOURCES` 指过去：哨兵二号 T51RTP、T50RQU 真彩色图，和 T51RTP 的波段、OpenStreetMap 的西湖一带、NASA 的蓝色弹珠、黑色弹珠和云、WMAP ILC 图、PDB 1KX5 和 1BNA、HYG 4.1。

1. `frame.py`：那一刻，天上的东西各在画面的哪个方向。后面都用它。
2. `prep_lake.py`，`veins.py`，然后 `blender -b -P lake.py -- p 2048 80 2600,1100,460,190,80,33,14,6,2.5,1.1,0.45,0.18,0.075,0.03,0.012`：荷塘和西湖。
3. `blender -b -P micro.py -- skin p 2048 96 8000,3300,1300,550`，`… skin … 220,90`，`… cells p 2048 110 160,68,28,12`：叶面和细胞。
4. `prep_chroma.py`，然后 `blender -b -P chroma.py -- far p 2048 96 5000,2000,800,330`，`… near … 130,52`，`… atoms … 21,8.5,3.5,1.5,0.65`：染色质到原子。
5. `ground.py`，再 `coast.py`：卫星图和地球。`make_galaxy_map.py gmap.png 3072`，`galaxy.py gmap.png`：银河系。`cosmos.py all group`：邻居星系、宇宙网和宇宙的边。
6. `stars.py 输出文件夹`，`globe.py 输出文件夹`，`pack.py 输出文件夹`：压成网页用的文件，写出 `art/plates.json`。

内存要留足：第 5 步每个脚本占几个 GB，一次只跑一个。
