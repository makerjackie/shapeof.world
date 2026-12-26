#!/bin/zsh
# make.sh WORK : the skins, their pictures and the cut face. WORK holds venv/, parts/, b0/ (what build.py and second.py left), heart.pkl,
# node_modules/ and a copy of this folder as skin/. Results go to WORK/v2. Blender takes most of the time: about half an hour on an M4.
set -e
W=${1:?work folder}; B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}; P=$W/venv/bin/python; cd $W/skin; mkdir -p out/in ../v2
# outside: one surface for muscle, fat and vessels; unwrap; small vessels; paint; light
$P shape.py ../parts ../b0/stage1.pkl out; $P unwrap.py out 4096; $P net.py out; $P paint.py out 4096; $P maps.py out 4096
$B -b -P bake.py -- out 4096 200 lit; $B -b -P bake.py -- out 1024 64 ao
$P pack_outer.py out raw; node pack.mjs raw ../v2/skin.bin; $P tex.py out ../v2
# inside: rooms with their muscle ridges, the wall between the two skins, paint, the cut face, light for each of the two cuts
$P rooms.py ../parts out; $P inner.py out; $P solid.py out; $P unwrap.py out/in 4096; $P paint_in.py out 4096; $P maps.py out/in 4096; $P section.py out ../v2
for k in rooms outlet; do $B -b -P bake_in.py -- out 2048 72 $k; done; $B -b -P bake.py -- out/in 1024 48 ao
$P pack_inner.py out rawin ../heart.pkl; node pack.mjs rawin ../v2/inside.bin; $P tex_in.py out/in ../v2
