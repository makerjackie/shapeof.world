"""Bake the hemisphere and regional maps and measure Megi. See SOURCES.md.

Run in an empty scratch directory with Python, numpy, scipy, pillow, h5py and curl.
No global image, political overlay or third-party tiles are served to visitors.
"""
from pathlib import Path
from subprocess import run

import h5py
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
        if limit == 235:
            eye = row - 35
            line = np.flatnonzero(shield[eye])
            span = (line[-1]-line[0]+1)*R*d*np.cos(edges[eye]-d/2)
            print(f'Width on parallel through eye, row {eye}: {span:.2f} km')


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


def ramp(x):
    u = clip(x)
    return u*u*(3-2*u)


def confidence(valid, density, width):
    # The same angular feather in both products, starting *inside* each
    # swath. A single poor palette match must not punch a hole 300 km wide.
    gap = nd.binary_opening(~valid, structure=np.ones((3, 3)))
    distance = nd.distance_transform_edt(~gap).astype(np.float32)
    return valid * ramp((distance/density - .12)/width)


def feather(under, over, weight):
    # Across an overlap, follow the measured filaments. A bright ridge
    # survives farther into its neighbour than nearby clear sky. The two
    # ends of the ramp stay flat, and no missing RGB value ever enters it.
    contrast = over-under
    follow = weight + .92*weight*(1-weight)*contrast
    return under + follow*contrast


def geostationary(night, observed, world):
    # At Philippine longitudes use a pass closer in time to the daylight
    # mosaic. The same fixed-time field also spans the date line.
    file = 'GRIDSAT-B1.2010.10.17.03.v02r01.nc'
    base = 'https://www.ncei.noaa.gov/data/geostationary-ir-channel-brightness-temperature-gridsat-b1/access/2010/'
    with h5py.File(fetch(file, base + file)) as nc:
        channel = nc['irwin_cdr']
        raw = channel[0]
        valid = raw != channel.attrs['_FillValue']
        # Near a swath edge GridSat can substitute a second satellite for
        # isolated scan lines. Its different view splits single cloud cells.
        sensor = nc['satid_ir'][0]
        valid &= sensor == nd.median_filter(sensor, size=(9, 1))
        temp = raw * channel.attrs['scale_factor'] + channel.attrs['add_offset']
    # Some scan lines have missing samples. Interpolate short gaps only,
    # normalising by the weight of actual observations on either side.
    valid &= (temp >= 140) & (temp <= 375)
    across = (1.8, .75)
    support = nd.gaussian_filter(valid.astype(np.float32), across, mode='wrap')
    local = nd.gaussian_filter(temp*valid, across, mode='wrap') / np.maximum(.001, support)
    temp = np.where(valid, temp, local)
    # A rendering curve fitted to the daytime MODIS overlap. Cold opaque
    # cloud is white. A warm ocean and thin cirrus are not the same grey.
    c = np.interp(temp, [200, 222, 242, 267, 272, 277, 282, 292],
                  [1., .90, .78, .62, .51, .30, .13, 0.]).astype(np.float32)
    h, w = night.shape
    y = (np.arange(h, dtype=np.float32)+.5)/h
    x = (np.arange(w, dtype=np.float32)+.5)/w
    lat = (90-y*180 if world else 42-y*48)[:, None]
    lon = x*360-180 if world else 102+x*48
    # GridSat cell centres start at 70 S, 180 W, with 0.07 degree spacing.
    coords = np.broadcast_arrays((lat+70)/.07, (lon+180)/.07)
    value = nd.map_coordinates(c, coords, order=1, mode='grid-wrap')
    good = nd.map_coordinates(support, coords, order=1, mode='grid-wrap')
    weight = ramp((good-.08)/.40)
    if world:
        weight *= ramp((66-np.abs(lat))/12)*ramp((64-np.abs((lon-145+180)%360-180))/14)
    # Where neither night pass exists only a supported GridSat sample
    # can take its place. Do not blend against an invalid night value.
    inside = weight >= .999
    return feather(night, value, np.where(observed, weight, inside)), observed | inside


def day(tree, values, region='world'):
    world = region == 'world'
    density = 5120/360 if world else 64
    # At the dateline *both* daytime products jump between overpasses.
    # The night tracks run continuously across the cut in this scene.
    def thermal(satellite):
        t = infrared(f'MODIS_{satellite}_Brightness_Temp_Band31_Night', tree, values, region)
        return clip((293-t)/65)**.93, t > 0

    night, nt = thermal('Terra')
    other, na = thermal('Aqua')
    w = confidence(nt, density, 2.8)
    night = feather(other, night, np.where(na, w, nt))
    observed = nt | na
    del other, nt, na, w
    night, observed = geostationary(night, observed, world)

    # Work from the fallback towards the preferred pass. The close view
    # now has its own high-resolution night data in gaps common to both
    # daylight tracks, rather than a magnified piece of the world map.
    if world:
        h, width = night.shape
        lat = 90 - (np.arange(h, dtype=np.float32)+.5)/density
        seam = np.minimum(np.arange(width), np.arange(width)[::-1]).astype(np.float32)
        sunlight = ramp((76-lat[:, None])/9) * ramp((seam/density-.40)/8.5)
        sunlight[~observed] = 1.
    image = night
    for satellite in ('Aqua', 'Terra'):
        cover, valid = visible(satellite, tree, values, region)
        width = 3.5
        if satellite == 'Terra':
            # The two daytime swaths overlap at Megi. Keep the same
            # Terra filaments as the local atlas as far as possible.
            lat = (90 if world else 42) - (np.arange(len(night), dtype=np.float32)+.5)/density
            lon = (-180 if world else 102) + (np.arange(night.shape[1], dtype=np.float32)+.5)/density
            offset = np.hypot((lon-LON)*np.cos(np.radians(LAT)), (lat-LAT)[:, None])
            width = .75 + 2.1*ramp((offset-5.3)/3.5)
        weight = confidence(valid, density, width)
        image = feather(image, cover, np.where(observed, weight, valid))
        observed |= valid
    if world:
        image = feather(night, image, sunlight)
    assert np.all(observed[760:1800] if world else observed)
    return np.where(observed, image, 0.)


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
    pacific = crop_region(day(T, V, 'pacific'))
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
