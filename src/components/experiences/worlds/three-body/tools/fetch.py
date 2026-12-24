"""Fetches the Poly Haven materials and rocks (CC0) that the other programs read. fetch.py folder"""
import json, os, sys, urllib.request as u
os.makedirs(sys.argv[1], exist_ok=True); os.chdir(sys.argv[1])
get = lambda url: u.urlopen(u.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=120).read()
for a in ('gravelly_sand', 'mud_cracked_dry_riverbed_002'):
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
    for k in ('Diffuse', 'nor_gl', 'Displacement'): open(f'{a}_{k}.jpg', 'wb').write(get(f[k]['1k']['jpg']['url']))
for a in ('moon_rock_05', 'moon_rock_03', 'namaqualand_boulder_05', 'namaqualand_boulder_04', 'boulder_01'):
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))['gltf']['1k']['gltf']; os.makedirs(a, exist_ok=True); open(f'{a}/{a}.gltf', 'wb').write(get(f['url']))
    for p, i in f['include'].items(): os.makedirs(os.path.dirname(f'{a}/{p}') or a, exist_ok=True); open(f'{a}/{p}', 'wb').write(get(i['url']))
