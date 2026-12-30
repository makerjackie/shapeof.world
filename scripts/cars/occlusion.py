"""Short-range occlusion in the mesh colours, no external textures.

Work within each assembly so a removed panel never leaves a dark silhouette
on the parts below it. Tint the base colour, leaving the top coat and highlights intact.
"""

from math import cos, sin, sqrt
from mathutils.bvhtree import BVHTree
from surface import basis

# Millimetre-wide seams have their own dark finish. Treating them as
# occluders would stamp dots on much coarser neighbouring leather vertices.
SKIP = {'Glass', 'Cover', 'Smoke', 'Led', 'RedLed', 'Mirror', 'Signal', 'Stitch', 'Welt'}
SETS = [
    (['Shell', 'Liners', 'HeadlampR', 'HeadlampL', 'TaillampR', 'TaillampL'], 0.132),
    (['Hood', 'Hatch', 'Canopy', 'Pillars', 'Windshield', 'Backlight', 'QuarterGlass', 'WiperL', 'WiperR'], 0.074),
    (['DoorR', 'DoorGlassR', 'MirrorR'], 0.096),
    (['DoorL', 'DoorGlassL', 'MirrorL'], 0.096),
    (['Cell', 'Underpan', 'Cabin', 'Seats', 'FloorMats', 'Dashboard', 'Accelerator', 'BrakePedal'], 0.19),
    (['Suspension'], 0.14),
    (['Transmission', 'Steering', 'Handwheel', 'Mounts'], 0.10),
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


def bake(meshes, groups=None):
    directions = list(hemisphere(32))
    for names, radius in groups or SETS:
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


def paint_edges(meshes, transform):
    """Distance to the nearest physical panel edge in the spare green
    channel. Only outer panels need it. Reflect the query about the midplane
    so the two sides still have identical contours after Draco compression."""
    from surface import V, ZERO, shut_lines

    verts, faces = [], []
    for line in shut_lines:
        start = len(verts)
        for p in line:
            a = V(transform('Shell', p, ZERO)[0])
            verts.extend((a, a + V((0.00001, 0.00001, 0.00001))))
        for i in range(start, len(verts) - 2, 2):
            faces.append((i, i + 1, i + 3, i + 2))
    cuts = BVHTree.FromPolygons(verts, faces)
    for data in meshes.values():
        index = data.materials.find('Paint')
        if index < 0:
            continue
        channel = data.color_attributes.active_color
        if not channel:
            channel = data.color_attributes.new(name='Contact', type='FLOAT_COLOR', domain='POINT')
            data.color_attributes.active_color = channel
            data.color_attributes.render_color_index = 0
            channel.data.foreach_set('color', [1.0] * (4 * len(data.vertices)))
        painted = {v for f in data.polygons if f.material_index == index for v in f.vertices}
        for i in painted:
            p = data.vertices[i].co.copy()
            p.y = -abs(p.y)
            distance = cuts.find_nearest(p, 0.13)[3]
            channel.data[i].color[1] = min(1.0, distance / 0.13) if distance is not None else 1.0
