# The breakfast table of fluid-sim, straight from above. One unit is the radius of the liquid in a cup.
# blender -b -P scene.py -- OUT_DIR TEX_DIR layout(wide|tall|spoon) px_per_unit samples
import bpy, sys, math
from mathutils import Vector
out, tex, layout, ppu, samples = sys.argv[sys.argv.index('--') + 1:]
ppu = float(ppu); samples = int(samples)
LIQ = 1.2                       # height of the liquid above the table
EYE = 11.0                      # eye above the liquid
SUN_AZ, SUN_EL = math.radians(30), math.radians(33)
LAYOUT = {
  # x0, x1, y0, y1 of the picture (at the height of the liquid); coffee; honey; jug (x, y, turn); lit window
  'wide': dict(box=(-5.6, 4.6, -3.1, 3.1), coffee=(-1.5, 0), honey=(1.5, 0), jug=(-3.3, -1.2, 20), hc=163, hh=-38,
               o=(-1.5, 0), u=(-3.6, 5.6), v=(-4.6, 1.72), mu=(.1,), mv=(-3.45,)),
  'tall': dict(box=(-2.9, 2.9, -4.4, 5.0), coffee=(-.42, 1.3), honey=(.42, -1.3), jug=(-1.5, -2.72, 200), hc=-46, hh=-32,
               o=(-.42, 1.3), u=(-3.6, 3.7), v=(-5.4, 1.62), mu=(1.62,), mv=(-1.8,)),
  'spoon': dict(box=(-1.7, 1.3, -.6, 2.6)),
}[layout]
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'CYCLES'
p = bpy.context.preferences.addons['cycles'].preferences
p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = d.type == 'METAL'
S.cycles.device = 'GPU'; S.cycles.samples = samples; S.cycles.use_denoising = True
S.cycles.max_bounces = 8; S.cycles.sample_clamp_indirect = 4
S.view_settings.view_transform = 'AgX'
S.view_settings.look = 'AgX - Medium High Contrast'
S.view_settings.exposure = 0.38

def mat(name, **kw):
  m = bpy.data.materials.new(name); m.use_nodes = True
  b = m.node_tree.nodes['Principled BSDF']
  for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
  return m, b, m.node_tree
def obj(name, verts, faces, m, smooth=True, sub=0):
  me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
  o = bpy.data.objects.new(name, me); S.collection.objects.link(o); me.materials.append(m)
  if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
  if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
  return o
def lathe(name, prof, m, n=96, sub=2, at=(0, 0), spout=0, turn=0):
  vs, fs = [], []
  for r, z in prof:
    for i in range(n):
      a = 2 * math.pi * i / n
      k = 1 + spout * max(0, z - .55) / .5 * math.exp(-((math.atan2(math.sin(a), math.cos(a))) / .24) ** 2)
      vs.append((r * k * math.cos(a), r * k * math.sin(a), z))
  for j in range(len(prof) - 1):
    for i in range(n): fs.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
  o = obj(name, vs, fs, m, sub=sub); o.location = (*at, 0); o.rotation_euler[2] = math.radians(turn)
  return o
def disc(name, r, z, m, at, n=192, rings=24, lift=.012):
  vs, fs = [(0, 0, z)], []
  for j in range(1, rings + 1):
    q = j / rings
    for i in range(n):
      a = 2 * math.pi * i / n; vs.append((r * q * math.cos(a), r * q * math.sin(a), z + lift * max(0, (q - .93) / .07) ** 2))
  for i in range(n): fs.append((0, 1 + i, 1 + (i + 1) % n))
  for j in range(rings - 1):
    for i in range(n): a, b = 1 + j * n, 1 + (j + 1) * n; fs.append((a + i, b + i, b + (i + 1) % n, a + (i + 1) % n))
  o = obj(name, vs, fs, m); o.location = (*at, 0); return o

# ---- light
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); S.collection.objects.link(sun)
sun.data.energy = 7.5; sun.data.angle = math.radians(1.1); sun.data.color = (1, .80, .56)
to_sun = Vector((math.cos(SUN_AZ) * math.cos(SUN_EL), math.sin(SUN_AZ) * math.cos(SUN_EL), math.sin(SUN_EL)))
sun.rotation_euler = to_sun.to_track_quat('Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; nt = w.node_tree
geo = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); ramp = nt.nodes.new('ShaderNodeValToRGB')
nt.links.new(geo.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs[0], ramp.inputs[0])
ramp.color_ramp.elements[0].position = .0; ramp.color_ramp.elements[0].color = (.20, .19, .20, 1)
ramp.color_ramp.elements[1].position = 1.; ramp.color_ramp.elements[1].color = (.95, .98, 1.1, 1)
nt.links.new(ramp.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = .62

black, _, _ = mat('black', Base_Color=(.02, .02, .02, 1), Roughness=1)
if layout != 'spoon':
  # The window: everything outside the lit panes is held back high above the table.
  L = LAYOUT; H = 12
  U = Vector((math.cos(SUN_AZ), math.sin(SUN_AZ))); V = Vector((math.sin(math.radians(12)), math.cos(math.radians(12))))
  O = Vector(L['o']); shift = Vector((math.cos(SUN_AZ), math.sin(SUN_AZ))) * H / math.tan(SUN_EL)
  def block(u0, u1, v0, v1, z=H):
    q = [O + U * a + V * b + shift for a, b in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]
    o = obj('gobo', [(c.x, c.y, z) for c in q], [(0, 1, 2, 3)], black, smooth=False); o.visible_camera = o.visible_diffuse = o.visible_glossy = False
  (u0, u1), (v0, v1), B = L['u'], L['v'], 40
  block(-B, u0, -B, B); block(u1, B, -B, B); block(u0, u1, v1, B); block(u0, u1, -B, v0)
  for m in L['mu']: block(m - .13, m + .13, v0, v1, H + .01)
  for m in L['mv']: block(u0, u1, m - .11, m + .11, H + .02)

  # ---- table
  wood, wb, wt = mat('wood', Roughness=.5)
  tc = wt.nodes.new('ShaderNodeTexCoord'); mp = wt.nodes.new('ShaderNodeMapping')
  mp.inputs['Scale'].default_value = (1 / 17, 1 / 17, 1); mp.inputs['Rotation'].default_value[2] = math.radians(4); mp.inputs['Location'].default_value = (.33, .18, 0)
  wt.links.new(tc.outputs['Object'], mp.inputs[0])
  def im(f, data):
    n = wt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f'{tex}/oak_wood_planks_{f}_4k.jpg'); n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    n.interpolation = 'Cubic'; wt.links.new(mp.outputs[0], n.inputs[0]); return n
  hsv = wt.nodes.new('ShaderNodeHueSaturation'); hsv.inputs['Saturation'].default_value = 1.04; hsv.inputs['Value'].default_value = .8
  wt.links.new(im('diff', 0).outputs[0], hsv.inputs['Color']); wt.links.new(hsv.outputs[0], wb.inputs['Base Color'])
  wt.links.new(im('rough', 1).outputs[0], wb.inputs['Roughness'])
  nm = wt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = .9; wt.links.new(im('nor_gl', 1).outputs[0], nm.inputs['Color']); wt.links.new(nm.outputs[0], wb.inputs['Normal'])
  obj('table', [(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [(0, 1, 2, 3)], wood, smooth=False)

  # ---- cups
  china, cb, _ = mat('china', Base_Color=(.83, .81, .77, 1), Roughness=.24, Coat_Weight=.7, Coat_Roughness=.06, Subsurface_Weight=.12, Subsurface_Scale=.08)
  CUP = [(.02, .03), (.5, .03), (.53, 0), (.6, 0), (.63, .05), (.72, .16), (.9, .48), (1.03, .86), (1.115, 1.24), (1.165, 1.47), (1.17, 1.515), (1.145, 1.545), (1.11, 1.545), (1.08, 1.515), (1.055, 1.42), (1.015, 1.2), (.95, .88), (.8, .5), (.5, .22), (.02, .17)]
  def handle(at, turn, k=1., z=0., r0=1.06):
    c = bpy.data.curves.new('h', 'CURVE'); c.dimensions = '3D'; c.resolution_u = 24
    pts = [(r0, 1.28), (r0 + .34, 1.33), (r0 + .60, 1.13), (r0 + .50, .78), (r0 + .02, .5), (r0 - .16, .44)]
    s = c.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = 4
    for q, (x, zz) in zip(s.points, pts): q.co = (x, 0, zz, 1)
    e = bpy.data.curves.new('e', 'CURVE'); e.dimensions = '2D'; es = e.splines.new('NURBS'); es.points.add(7); es.use_cyclic_u = True; es.order_u = 4
    for i, q in enumerate(es.points): a = i * math.pi / 4; q.co = (.082 * math.cos(a) * 1.15, .125 * math.sin(a) * 1.15, 0, 1)
    eo = bpy.data.objects.new('e', e); S.collection.objects.link(eo); eo.hide_render = True
    c.bevel_mode = 'OBJECT'; c.bevel_object = eo; c.materials.append(china)
    o = bpy.data.objects.new('h', c); S.collection.objects.link(o); o.location = (*at, z); o.scale = (k, k, k); o.rotation_euler[2] = math.radians(turn)
  for who, turn in (('coffee', L['hc']), ('honey', L['hh'])):
    lathe(who, CUP, china, at=L[who]); handle(L[who], turn)

  # ---- jug of milk
  jx, jy, jt = L['jug']
  JUG = [(.02, .03), (.42, .03), (.45, 0), (.5, .02), (.57, .2), (.6, .42), (.55, .7), (.485, .9), (.5, 1.03), (.545, 1.12), (.545, 1.145), (.52, 1.15), (.49, 1.13), (.455, 1.03), (.44, .9), (.5, .7), (.55, .42), (.4, .1), (.02, .08)]
  lathe('jug', JUG, china, at=(jx, jy), spout=.34, turn=jt)
  handle((jx, jy), jt + 180, k=.72, z=.02, r0=.66)
  milkm, _, _ = mat('jugmilk', Base_Color=(.86, .82, .74, 1), Roughness=.2, Coat_Weight=.5, Subsurface_Weight=.2)
  disc('jugmilk', .47, .84, milkm, (jx, jy))

  # ---- what is in the cups: darker where it is deeper, like any clear drink in a white cup
  def drink(name, mid, rim, edge):
    m, b, t = mat(name, Roughness=.12, Coat_Weight=1., Coat_Roughness=.04)
    c = t.nodes.new('ShaderNodeTexCoord'); l = t.nodes.new('ShaderNodeVectorMath'); l.operation = 'LENGTH'; r = t.nodes.new('ShaderNodeValToRGB')
    f = t.nodes.new('ShaderNodeVectorMath'); f.operation = 'MULTIPLY'; f.inputs[1].default_value = (1, 1, 0)
    t.links.new(c.outputs['Object'], f.inputs[0]); t.links.new(f.outputs[0], l.inputs[0]); t.links.new(l.outputs['Value'], r.inputs[0])
    e = r.color_ramp.elements; e[0].position = .1; e[0].color = (*mid, 1); e[1].position = 1; e[1].color = (*edge, 1); n = e.new(.82); n.color = (*rim, 1)
    r.color_ramp.interpolation = 'EASE'; t.links.new(r.outputs[0], b.inputs['Base Color'])
    return m
  coffee = drink('coffee', (.0075, .0026, .0011), (.012, .0040, .0015), (.12, .036, .009))
  honey = drink('honey', (.36, .105, .003), (.50, .165, .006), (.84, .43, .05))
  white, _, _ = mat('milk', Base_Color=(.90, .88, .84, 1), Roughness=.2, Coat_Weight=1., Coat_Roughness=.04)
  dc, dh = disc('dc', 1.018, LIQ, coffee, L['coffee']), disc('dh', 1.018, LIQ, honey, L['honey'])

  # A window seen in the surface of each drink: only shiny things see these panes.
  glow, _, gt = mat('glow'); em = gt.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (1, .93, .82, 1); em.inputs[1].default_value = 3.6
  gt.links.new(em.outputs[0], gt.nodes['Material Output'].inputs[0])
  hh = 9.; k = (EYE + hh) / EYE; ex, ey = (LAYOUT['box'][0] + LAYOUT['box'][1]) / 2, (LAYOUT['box'][2] + LAYOUT['box'][3]) / 2
  for who in ('coffee', 'honey'):
    cx, cy = L[who]
    for a0, a1, b0, b1 in ((.18, .40, .34, .62), (.44, .66, .34, .62), (.18, .40, .05, .30), (.44, .66, .05, .30)):
      q = [(cx + a0, cy + b0), (cx + a1, cy + b0 + .06), (cx + a1 + .03, cy + b1 + .06), (cx + a0 + .03, cy + b1)]
      o = obj('pane', [(ex + (x - ex) * k, ey + (y - ey) * k, LIQ + hh) for x, y in q], [(0, 1, 2, 3)], glow, smooth=False)
      o.visible_camera = o.visible_diffuse = o.visible_shadow = False
else:
  # ---- teaspoon, bowl at the origin, handle up and away to the right
  steel, _, _ = mat('steel', Base_Color=(.93, .90, .85, 1), Metallic=1., Roughness=.2)
  LEN, BL, n, m = 2.62, .74, 90, 16
  def width(s):
    if s < BL: t = s / BL; return .245 * math.sin(math.pi * min(1, .04 + t * .96) ** .82) ** .62 if t < .62 else None
    return None
  def half(s):
    t = s / BL
    bowl = .245 * max(0, 1 - ((t - .46) / (.46 if t < .46 else .58)) ** 2) ** .5
    neck = .052 + .062 * max(0, (s - BL) / (LEN - BL)) ** 1.5
    end = max(0, 1 - max(0, (s - LEN + .1) / .1) ** 2) ** .5
    k = min(1, max(0, (s - BL * .86) / (BL * .34))); k = k * k * (3 - 2 * k)
    return max(.004, (bowl * (1 - k) + neck * k) * (end if s > LEN - .1 else 1))
  vs, fs = [], []
  for j in range(n + 1):
    s = LEN * (j / n) ** 1.15; hw = half(s); t = s / BL
    deep = .15 * max(0, 1 - ((t - .46) / (.46 if t < .46 else .6)) ** 2)
    lift = .06 * math.exp(-((s - BL * 1.15) / .22) ** 2)
    for i in range(m + 1):
      a = -1 + 2 * i / m; vs.append((s - BL * .46, hw * a, -deep * (1 - a * a) + lift + (.022 * (1 - a * a) if t > 1.1 else 0)))
  for j in range(n):
    for i in range(m): q = j * (m + 1) + i; fs.append((q, q + m + 1, q + m + 2, q + 1))
  o = obj('spoon', vs, fs, steel); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .028; so.offset = 0
  b = o.modifiers.new('b', 'SUBSURF'); b.levels = b.render_levels = 2
  o.rotation_mode = 'ZYX'; o.rotation_euler = (0, math.radians(-29), math.radians(68)); o.location = (0, 0, LIQ + .1)
  # something for the steel to reflect
  room, _, rt = mat('room'); em = rt.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (1, .92, .8, 1); em.inputs[1].default_value = 6.5; rt.links.new(em.outputs[0], rt.nodes['Material Output'].inputs[0])
  for x, y, wd in ((-3.5, 5, 1.6), (1.2, 7, 1.1), (6, 3, 1.4)):
    q = obj('card', [(x - wd, y - 4, 13), (x + wd, y - 4, 13), (x + wd, y + 4, 13), (x - wd, y + 4, 13)], [(0, 1, 2, 3)], room, smooth=False); q.visible_camera = q.visible_diffuse = q.visible_shadow = False
  floor, _, _ = mat('floor', Base_Color=(.8, .8, .8, 1), Roughness=1); under = obj('under', [(-30, -30, LIQ - .02), (30, -30, LIQ - .02), (30, 30, LIQ - .02), (-30, 30, LIQ - .02)], [(0, 1, 2, 3)], floor, smooth=False)

# ---- eye
x0, x1, y0, y1 = LAYOUT['box']; W, HH = x1 - x0, y1 - y0
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam
cam.location = ((x0 + x1) / 2, (y0 + y1) / 2, LIQ + EYE); cam.data.sensor_fit = 'HORIZONTAL'; cam.data.sensor_width = 36; cam.data.lens = 36 * EYE / W
cam.data.clip_end = 100
S.render.resolution_x, S.render.resolution_y = round(W * ppu), round(HH * ppu)
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA' if layout == 'spoon' else 'RGB'
def shoot(name): S.render.filepath = f'{out}/{name}.png'; bpy.ops.render.render(write_still=True)
if layout == 'spoon':
  S.render.film_transparent = True; under.visible_camera = False; under.hide_render = True; shoot('spoon')
  under.hide_render = False; under.visible_camera = True; o.visible_camera = False
  S.view_settings.view_transform = 'Raw'; S.view_settings.look = 'None'; S.view_settings.exposure = -2.2; shoot('shadow')
else:
  shoot(layout)
  for d in (dc, dh): d.data.materials.clear(); d.data.materials.append(white)
  S.cycles.samples = max(32, samples // 2); S.render.resolution_percentage = 50; shoot(layout + '-milk')
