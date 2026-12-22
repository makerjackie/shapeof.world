#!/bin/bash
# Cuts the strip and the nine details out of the public-domain scan (Wikimedia Commons, File:Alongtheriver QingMing.jpg).
# usage: crops.sh <scan.jpg> <world folder>
set -e
mkdir -p "$2/scroll"
magick "$1" -crop 36780x1700+820+50 +repage -resize 2600x124! -quality 74 -define webp:method=6 "$2/scroll/strip.webp"
cut() { magick "$1" -crop "$3" +repage -resize 1100x -quality 72 -define webp:method=6 "$2/scroll/$4.webp"; }
cut "$1" "$2" 3000x1680+34300+60 country; cut "$1" "$2" 3000x1680+22900+60 wharf; cut "$1" "$2" 2900x1624+21700+80 haul; cut "$1" "$2" 3000x1680+18500+80 under; cut "$1" "$2" 3000x1680+17300+80 bridge
cut "$1" "$2" 3000x1680+15300+80 shop; cut "$1" "$2" 3000x1680+6100+60 gate; cut "$1" "$2" 3000x1680+3500+60 inn; cut "$1" "$2" 2700x1512+860+70 end
ls -la "$2/scroll"
