"""Short-range occlusion in the mesh colours, no external textures.

Work within each assembly so a removed panel never leaves a dark silhouette
on the parts below it. Tint the base colour, leaving the top coat and highlights intact.
"""

from math import cos, sin, sqrt
from mathutils.bvhtree import BVHTree
from surface import basis

SKIP = {'Glass', 'Cover', 'Smoke', 'Led', 'RedLed', 'Mirror'}
SETS = [
    (['Shell', 'Liners'], 0.132),
    (['Hood', 'Hatch', 'Canopy'], 0.074),
    (['DoorR'], 0.096),
    (['DoorL'], 0.096),
    (['Cell', 'Cabin'], 0.19),
    (['Suspension'], 0.14),
    (['Transmission', 'Steering', 'Mounts'], 0.10),
    (['Electrical'], 0.078),
    (['Wheel'], 0.19),
    (['DiscFront'], 0.095),
    (['DiscRear'], 0.09),
]


def hemisphere(samples):
    for i in range(samples):
        t = i * 2.399963229728653
        r = sqrt((i + 0.5) / samples)
        yield cos(t) * r, sin(t) * r, sqrt(1 - r * r)


def bake(meshes):
    directions = list(hemisphere(32))
    for names, radius in SETS:
        positions, faces, mats = [], [], []
        for name in names:
            data = meshes[name]
            base = len(positions)
            positions += [v.co.copy() for v in data.vertices]
            mats += [''] * len(data.vertices)
            finish = [m.name for m in data.materials]
            for f in data.polygons:
                mat = finish[f.material_index]
                if mat in SKIP:
                    continue
                face = tuple(base + i for i in f.vertices)
                faces.append(face)
                for i in face:
                    mats[i] = mat
        space = BVHTree.FromPolygons(positions, faces)
        cache = {}
        base = 0
        for name in names:
            data = meshes[name]
            channel = data.color_attributes.new(name='Contact', type='FLOAT_COLOR', domain='POINT')
            data.color_attributes.active_color = channel
            data.color_attributes.render_color_index = 0
            pixels = []
            for v in data.vertices:
                position = positions[base + v.index]
                mat = mats[base + v.index]
                if not mat or v.normal.length_squared < 0.75:
                    pixels.extend([1, 1, 1, 1])
                    continue
                normal = v.normal
                key = (*position, *normal)
                if key not in cache:
                    u, w, n = basis(normal)
                    p = position + n * 0.0011
                    blocked = 0
                    for x, y, z in directions:
                        hit = space.ray_cast(p, u * x + w * y + n * z, radius)[3]
                        if hit is not None:
                            blocked += (1 - hit / radius) ** 2
                    # Do not black out through-panel returns whose back
                    # faces see into the solid. The key light is dynamic.
                    amount = min(0.92, blocked / len(directions))
                    strength = 0.54 if mat in ('Paint', 'Jamb') else 0.86
                    cache[key] = (1 - strength * amount) ** 1.4
                a = round(cache[key] * 31) / 31
                pixels.extend([a, a, a, 1])
            channel.data.foreach_set('color', pixels)
            base += len(data.vertices)
