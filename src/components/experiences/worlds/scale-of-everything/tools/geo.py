"""Places on the ground around HOME: metres east and north, seen from straight above (orthographic)."""
import json, math
import numpy as np
from pyproj import Transformer
import tifffile
from scipy.ndimage import map_coordinates
LAT, LON = 30.24065, 120.13987
R = 6371008.8
SRC = __import__('os').environ.get('SCALE_SOURCES', 'sources/')
def lonlat(x, y):
    """Straight down from far above: a point x, y metres from the axis lies on the globe here."""
    r = np.sqrt(np.maximum(R * R - x * x - y * y, 0)) / R; e, n = x / R, y / R
    la, lo = math.radians(LAT), math.radians(LON)
    up = np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)]); east = np.array([-math.sin(lo), math.cos(lo), 0]); north = np.cross(up, east)
    p = [r * up[k] + e * east[k] + n * north[k] for k in range(3)]
    return np.degrees(np.arctan2(p[1], p[0])), np.degrees(np.arcsin(np.clip(p[2], -1, 1)))
def xy(lat, lon):
    la, lo = math.radians(LAT), math.radians(LON); a, o = np.radians(lat), np.radians(lon) - lo
    return R * np.cos(a) * np.sin(o), R * (np.sin(a) * math.cos(la) - np.cos(a) * math.sin(la) * np.cos(o))
_tiles = {}
def tile(name):
    if name not in _tiles:
        f = SRC + name
        with tifffile.TiffFile(f) as t:
            pg = t.pages[0]; tie = pg.tags['ModelTiepointTag'].value; sc = pg.tags['ModelPixelScaleTag'].value; im = pg.asarray()
        _tiles[name] = (im, tie, sc, Transformer.from_crs(4326, 32651 if '51' in name[:7] else 32650, always_xy=True))
    return _tiles[name]
def sentinel(lon, lat, order=1, shrink=1):
    out = None; have = None
    for name in ('tci_51RTP_20250916.tif', 'tci_50RQU_20250916.tif'):
        im, tie, sc, T = tile(name); e, n = T.transform(lon, lat); c = (e - tie[3]) / sc[0] - .5; r = (tie[4] - n) / sc[1] - .5
        src = im
        if shrink > 1:
            h, w = im.shape[0] // shrink, im.shape[1] // shrink; src = im[:h * shrink, :w * shrink].reshape(h, shrink, w, shrink, 3).mean((1, 3)); c = (c + .5) / shrink - .5; r = (r + .5) / shrink - .5
        ok = (c > 2) & (r > 2) & (c < src.shape[1] - 3) & (r < src.shape[0] - 3)
        v = np.stack([map_coordinates(src[..., k].astype(np.float32), [r, c], order=order, mode='nearest') for k in range(3)], -1); ok &= v.sum(-1) > 3
        if out is None: out, have = v * ok[..., None], ok
        else: put = ok & ~have; out[put] = v[put]; have |= ok
    return out, have
def grid(size, n):
    a = (np.arange(n) + .5) / n * size - size / 2; return np.meshgrid(a, -a)
def elements(): return json.load(open('osm/w.json'))['elements']
