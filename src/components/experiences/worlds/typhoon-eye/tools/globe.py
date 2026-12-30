"""Bake the hemisphere and regional maps and measure Megi. See SOURCES.md.

Run in an empty scratch directory with Python, numpy, scipy, pillow and curl.
No global image, political overlay or third-party tiles are served to visitors.
"""
from pathlib import Path
from subprocess import run

import numpy as np
from PIL import Image
from scipy import ndimage as nd

R = 6371.
LAT, LON = 18.694, 126.833
BASE = 'https://wvs.earthdata.nasa.gov/api/v1/snapshot?REQUEST=GetSnapshot&TIME=2010-10-17'
PALETTE = 'https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_Brightness_Temp_Band31.xml'


def fetch(file, url):
    if not Path(file).is_file():
        run(['curl', '-fsSL', '--retry', '3', url, '-o', file], check=True)
    return file


def snapshot(layer, region='world'):
    box, size, file = {
        'world': ('-90,-180,90,180', '5120&HEIGHT=2560', layer + '.png'),
        'pacific': ('-6,102,42,150', '3072&HEIGHT=3072', 'local_' + layer + '.png'),
        'eye': ('10,118,28,136', '2304&HEIGHT=2304', 'inbt_Terra.png'),
    }[region]
    fetch(file, f'{BASE}&BBOX={box}&CRS=EPSG:4326&LAYERS={layer}&WRAP=day&FORMAT=image/png&WIDTH={size}')
    return file


def measure(bt):
    t, missing = bt(snapshot('MODIS_Terra_Brightness_Temp_Band31_Day', 'eye'))
    n = len(t)
    d = np.radians(18. / n)
    edges = np.radians(np.linspace(28, 10, n + 1))
    areas = R**2 * d * -np.diff(np.sin(edges))
    # Pick the annulus, not the warmer opening in the middle of it.
    row = int((28 - LAT) * n / 18) + 35
    col = int((LON - 118) * n / 18)
    for limit in (230, 235, 240):
        connected, _ = nd.label((t <= limit) & ~missing, structure=np.ones((3, 3)))
        seed = connected[row, col]
        assert seed
        shield = connected == seed
        assert not np.any(nd.binary_dilation(shield, structure=np.ones((3, 3))) & missing)
        assert not (shield[[0, -1]].any() or shield[:, [0, -1]].any())
        area = np.dot(areas, shield.sum(axis=1))
        print(f'{limit} K: {shield.sum()} pixels, {area:.2f} km^2, D = {2*np.sqrt(area/np.pi):.3f} km')


def infrared(name, tree, values, region='world'):
    # Palette matches are done in strips to bound memory.
    im = np.asarray(Image.open(snapshot(name, region)).convert('RGBA'))
    t = np.empty(im.shape[:2], np.float32)
    for start in range(0, len(t), 128):
        pixels = im[start:start+128]
        dist, index = tree.query(pixels[:, :, :3])
        t[start:start+128] = np.where((pixels[:, :, 3] > 127) & (dist <= 12), values[index], 0)
    return t


def clip(x):
    return np.clip(x, 0, 1)


def visible(satellite, tree, values, region):
    name = 'MODIS_' + satellite
    rgb = np.asarray(Image.open(snapshot(name + '_CorrectedReflectance_TrueColor', region)).convert('RGB'))
    lo, hi = rgb.min(-1).astype(np.float32), rgb.max(-1).astype(np.float32)
    temp = infrared(name + '_Brightness_Temp_Band31_Day', tree, values, region)
    # As in bake.py, start with bright, unsaturated areas. Warm, pale
    # reflections from the tropical ocean are not optically thick cloud.
    cold = clip((294 - temp) / 23)
    bright = clip((lo - 55) / 186) * clip(1.25 - 1.6*(hi - lo)/(hi + 1))
    cover = bright * (.08 + .92*np.maximum(cold,clip((lo-125)/85)))
    good = (hi > 6) & (temp > 0)
    return cover, good


def day(tree, values, background=None):
    region = 'world' if background is None else 'pacific'
    terra, t = visible('Terra', tree, values, region)
    aqua, a = visible('Aqua', tree, values, region)
    # Feather on the valid side of each seam, never blend black no-data pixels.
    inside = nd.gaussian_filter(nd.minimum_filter(t, size=13).astype(np.float32), 9)
    c = np.where(t & a, terra*inside + aqua*(1-inside), np.where(t, terra, aqua))
    valid = t | a
    # At low latitudes two daytime swaths can miss the same diamond.
    # Use only same-day MODIS thermal observations at those locations.
    weight = nd.gaussian_filter(nd.minimum_filter(valid, size=45).astype(np.float32), 12) * valid
    if background is not None:
        # A close regional pass preserves the fine cloud filaments on the
        # way down. In double gaps keep the same thermal fill as on Earth.
        lat = (42 - (np.arange(len(c))+.5)/64)[:,None]
        lon = 102 + (np.arange(len(c))+.5)/64
        u, v = np.broadcast_arrays((90-lat)*2560/180-.5, (180+lon)*5120/360-.5)
        old = nd.map_coordinates(background, (u,v), order=1)
        return weight*c + (1-weight)*old
    # The winter pole is in darkness. Lose the reflectance contribution
    # gradually over the last few degrees of usable daylight.
    lat = 90 - (np.arange(len(c))+.5)*180/len(c)
    weight *= clip((76 - lat[:, None])/9)
    for satellite in ('Terra', 'Aqua'):
        night = infrared(f'MODIS_{satellite}_Brightness_Temp_Band31_Night', tree, values)
        hole = (weight < 1) & (night > 0)
        w = weight[hole]
        c[hole] = c[hole]*w + (1-w)*clip((291-night[hole])/69)**.96
        valid |= hole
        weight[hole] = 1
    print('Unobserved, tropics:', (~valid[760:1800]).mean())
    c[~valid] = 0
    return c


def project(pixels, n):
    # Lambert azimuthal equal-area projection centred on the eye. This
    # throws away the unobservable far side and avoids a date-line seam.
    x = (2*(np.arange(n)+.5)/n - 1)*1.16
    y = x[:, None]
    s = x*x + y*y
    k = np.sqrt(np.maximum(2-s, 0))
    east, up, south = x*k, 1-s, y*k
    a = np.radians(LAT)
    lat = np.arcsin(np.clip(up*np.sin(a)-south*np.cos(a), -1, 1))
    lon = np.radians(LON) + np.arctan2(east, up*np.cos(a)+south*np.sin(a))
    h, w = pixels.shape[:2]
    uv = [(0.5 - lat/np.pi)*h - .5, ((0.5 + lon/(2*np.pi)) % 1)*w - .5]

    def channel(raw):
        image = nd.map_coordinates(raw, uv, order=1, mode='grid-wrap')
        image[s > 1.16**2] = 0
        return image

    return Image.fromarray(channel(pixels) if pixels.ndim == 2 else np.stack([channel(c) for c in pixels.transpose(2, 0, 1)], -1))


def crop_region(coverage):
    # The regional shader fades out before 2300 km. Avoid shipping the
    # four corners outside this window, but leave room for mip filtering.
    side = len(coverage)
    lat = np.radians(42 - (np.arange(side)+.5)*48/side)[:, None]
    lon = np.radians(102 + (np.arange(side)+.5)*48/side - LON)
    y = np.sin(lat)*np.sin(np.radians(LAT)) + np.cos(lat)*np.cos(np.radians(LAT))*np.cos(lon)
    r = (R+12.)*np.sqrt(1-y*y)
    return coverage * clip((2470-r)/100)


def small_storm():
    # Keep a low-resolution copy of the *existing* measured atlas with
    # the scene, for visitors who start the shot before its CDN fetch ends.
    source = fetch('storm.webp', 'https://shapeof.world/assets/typhoon-eye/v1/storm.webp')
    storm = Image.open(source).convert('L')
    assert storm.size == (3072, 1536)
    result = Image.new('L', (640, 320))
    for i in range(2):
        half = storm.crop((i*1536, 0, (i+1)*1536, 1536))
        result.paste(half.resize((320, 320), Image.Resampling.LANCZOS), (i*320, 0))
    return result


def bake():
    fetch('bt.xml', PALETTE)
    from bt import bt, T, V
    measure(bt)
    coverage = day(T, V)
    pacific = crop_region(day(T, V, coverage))
    detail = Image.fromarray((255*pacific).round().astype('uint8')).resize((1536,1536), Image.Resampling.LANCZOS)
    base = np.asarray(Image.open(snapshot('BlueMarble_NextGeneration')).convert('RGB'))
    clouds = project((255*coverage).round().astype('uint8'), 2304).resize((1408, 1408), Image.Resampling.LANCZOS)
    land = project(base, 1408)
    # Include a denser crop around the storm. Even a dive made while
    # waiting for all the other requests passes through a real cloud map.
    preview = Image.new('RGB', (960, 640))
    for i, image in enumerate((land, clouds)):
        preview.paste(image.resize((320, 320), Image.Resampling.LANCZOS), (0, i*320))
    preview.paste(detail.resize((640, 640), Image.Resampling.LANCZOS), (320, 0))
    for name, image, quality in [
        ('planet', land, 80), ('cloud-mask', clouds, 64), ('first-data', preview, 54),
        ('pacific-mask', detail, 56), ('storm-data', small_storm(), 60),
    ]:
        file = Path(name + '.webp')
        image.save(file, quality=quality, method=6)
        print(file, file.stat().st_size)


if __name__ == '__main__':
    bake()
