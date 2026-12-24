#!/bin/sh
# Outlines and heights of buildings around Sheep Meadow, from OpenStreetMap through Overpass, into src/ny.json.
q='[out:json][timeout:170];(way["building"](around:1500,40.77107,-73.97464);relation["building"](around:1500,40.77107,-73.97464);way["building"]["height"~"^(7[5-9]|[89][0-9]|[1-9][0-9][0-9])"](around:3150,40.77107,-73.97464);relation["building"]["height"~"^(7[5-9]|[89][0-9]|[1-9][0-9][0-9])"](around:3150,40.77107,-73.97464);way["building:part"]["height"~"^([89][0-9]|[1-9][0-9][0-9])"](around:1500,40.77107,-73.97464););out tags geom;'
mkdir -p src && curl -sf --max-time 200 -A 'building-outline-fetch/1.0' -o src/ny.json --data-urlencode "data=$q" https://overpass-api.de/api/interpreter
