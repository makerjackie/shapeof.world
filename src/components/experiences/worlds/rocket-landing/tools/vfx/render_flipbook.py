"""
Render flipbook frames of a baked Mantaflow sim (deck_fire.blend or puff.blend) with Cycles.

Passes (one EXR per frame, linear, premultiplied, film transparent):
  A  three sun lamps, pure red / green / blue, from the camera's +X (right), +Y (up) and +Z (toward
     the viewer). The smoke is grey, so each channel is the smoke lit from one direction alone:
     one render gives three of the six "six-way" light maps. Alpha is the smoke's coverage.
  B  the same from -X, -Y, -Z.
  E  no lamps: the flame's own light, white, seen through the smoke (the shader colours it).
  P  preview: a warm low sun, sky fill and blackbody fire (for looking at, not for packing).

Usage:
  Blender --background <scene.blend> --factory-startup --threads 4 --python render_flipbook.py -- \
    --view side --pass A --frames 61:125 --size 512x128 --out <dir>
Views: side (orthographic, 8 degrees above the deck, 30 m wide), top (looking straight down),
puff (orthographic, level). Masks remove the incoming jet column above --colz metres (the page
draws that column itself) and everything above --zmax.
"""

import argparse
import math
import os
import sys
import time

import bpy
from mathutils import Euler, Matrix, Vector


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--view', default='side', choices=['side', 'top', 'puff'])
    p.add_argument('--pass', dest='pass_', default='A', choices=['A', 'B', 'E', 'P'])
    p.add_argument('--frames', default='1:2:1', help='start:end(exclusive):step')
    p.add_argument('--size', default='512x128')
    p.add_argument('--width', type=float, default=30.0, help='orthographic width, m')
    p.add_argument('--elev', type=float, default=8.0, help='camera elevation for the side view, degrees')
    p.add_argument('--below', type=float, default=1.9, help='side view: frame bottom below the deck centre, m (screen units)')
    p.add_argument('--center', default='0,0,0', help='puff view: frame centre, m')
    p.add_argument('--out', required=True)
    p.add_argument('--samples', type=int, default=48)
    p.add_argument('--dens', type=float, default=1.0, help='density gain')
    p.add_argument('--emit', type=float, default=1.0, help='flame emission gain')
    p.add_argument('--zmax', type=float, default=100.0, help='fade out everything above this height, m')
    p.add_argument('--colz', type=float, default=-1.0, help='remove the jet column above this height (<0: keep)')
    p.add_argument('--colr', type=float, default=1.3, help='radius of the removed column, m')
    p.add_argument('--albedo', type=float, default=0.85)
    p.add_argument('--aniso', type=float, default=0.55)
    p.add_argument('--bounces', type=int, default=3)
    p.add_argument('--light', type=float, default=3.0, help='sun lamp strength, W/m^2')
    p.add_argument('--denoise', type=int, default=0)
    p.add_argument('--steprate', type=float, default=1.0)
    p.add_argument('--prefix', default='')
    p.add_argument('--base', type=int, default=0, help='1: render the base grids, not the noise upres')
    p.add_argument('--cubic', type=int, default=1, help='cubic interpolation of the voxels')
    p.add_argument('--squash', type=float, default=1.0, help='side view: image compressed vertically by this (pixel aspect)')
    p.add_argument('--zfade', type=float, default=0.0, help='flame light falls off as exp(-(z - zfade0) / zfade) above zfade0 (0 = off)')
    p.add_argument('--zfade0', type=float, default=0.8)
    return p.parse_args(argv)


def domain_object():
    for ob in bpy.data.objects:
        for m in ob.modifiers:
            if m.type == 'FLUID' and m.fluid_type == 'DOMAIN':
                return ob, m
    raise RuntimeError('no fluid domain in this file')


def node(nt, kind, **props):
    n = nt.nodes.new(kind)
    for k, v in props.items():
        setattr(n, k, v)
    return n


def math_node(nt, op, a=None, b=None, clamp=False):
    n = nt.nodes.new('ShaderNodeMath')
    n.operation = op
    n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            nt.links.new(v, n.inputs[i])
    return n.outputs[0]


def smoothstep(nt, x, lo, hi):
    """1 at lo, 0 at hi when lo > hi, smooth in between (Map Range, smoothstep)."""
    n = nt.nodes.new('ShaderNodeMapRange')
    n.data_type = 'FLOAT'
    n.interpolation_type = 'SMOOTHSTEP'
    n.clamp = True
    nt.links.new(x, n.inputs['Value'])
    n.inputs['From Min'].default_value = lo
    n.inputs['From Max'].default_value = hi
    n.inputs['To Min'].default_value = 0.0
    n.inputs['To Max'].default_value = 1.0
    return n.outputs['Result']


def build_material(a, domain):
    mat = bpy.data.materials.new('FlipbookVolume')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = node(nt, 'ShaderNodeOutputMaterial')
    pv = node(nt, 'ShaderNodeVolumePrincipled')
    geo = node(nt, 'ShaderNodeNewGeometry')
    sep = node(nt, 'ShaderNodeSeparateXYZ')
    nt.links.new(geo.outputs['Position'], sep.inputs[0])
    z = sep.outputs['Z']
    rx = math_node(nt, 'MULTIPLY', sep.outputs['X'], sep.outputs['X'])
    ry = math_node(nt, 'MULTIPLY', sep.outputs['Y'], sep.outputs['Y'])
    r = math_node(nt, 'SQRT', math_node(nt, 'ADD', rx, ry))
    # Masks: everything above zmax fades over 1.5 m; the jet column above colz fades.
    mask = smoothstep(nt, z, a.zmax, a.zmax - 1.5)
    if a.colz >= 0:
        inside = smoothstep(nt, r, a.colr + 0.6, a.colr)  # 1 inside the column
        above = smoothstep(nt, z, a.colz, a.colz + 0.8)   # 1 above colz
        col = math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'MULTIPLY', inside, above))
        mask = math_node(nt, 'MULTIPLY', mask, col)
    dens = node(nt, 'ShaderNodeAttribute', attribute_name='density')
    flame = node(nt, 'ShaderNodeAttribute', attribute_name='flame')
    d = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', dens.outputs['Fac'], a.dens), mask)
    nt.links.new(d, pv.inputs['Density'])
    pv.inputs['Color'].default_value = (a.albedo, a.albedo, a.albedo, 1.0)
    pv.inputs['Anisotropy'].default_value = a.aniso
    pv.inputs['Absorption Color'].default_value = (0.0, 0.0, 0.0, 1.0)
    f = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', flame.outputs['Fac'], a.emit), mask)
    if a.zfade > 0:
        # The hottest flame lies on the deck; what the wall jet lifts is cooler and dimmer.
        over = math_node(nt, 'MAXIMUM', math_node(nt, 'SUBTRACT', z, a.zfade0), 0.0)
        f = math_node(nt, 'MULTIPLY', f, math_node(nt, 'EXPONENT', math_node(nt, 'DIVIDE', over, -a.zfade)))
    if a.pass_ == 'E':
        nt.links.new(f, pv.inputs['Emission Strength'])
        pv.inputs['Emission Color'].default_value = (1.0, 1.0, 1.0, 1.0)
        pv.inputs['Blackbody Intensity'].default_value = 0.0
    elif a.pass_ == 'P':
        # Preview: blackbody-ish ramp from the flame value.
        ramp = node(nt, 'ShaderNodeValToRGB')
        cr = ramp.color_ramp
        cr.elements[0].position = 0.0
        cr.elements[0].color = (0.5, 0.06, 0.01, 1.0)
        cr.elements[1].position = 1.0
        cr.elements[1].color = (1.0, 0.95, 0.8, 1.0)
        mid = cr.elements.new(0.45)
        mid.color = (1.0, 0.45, 0.08, 1.0)
        nt.links.new(flame.outputs['Fac'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], pv.inputs['Emission Color'])
        nt.links.new(math_node(nt, 'MULTIPLY', f, 4.0), pv.inputs['Emission Strength'])
        pv.inputs['Blackbody Intensity'].default_value = 0.0
    else:
        pv.inputs['Emission Strength'].default_value = 0.0
        pv.inputs['Blackbody Intensity'].default_value = 0.0
    nt.links.new(pv.outputs['Volume'], out.inputs['Volume'])
    mat.cycles.volume_interpolation = 'CUBIC' if a.cubic else 'LINEAR'
    domain.data.materials.clear()
    domain.data.materials.append(mat)
    return mat


def setup_camera(a, w, h):
    cam_data = bpy.data.cameras.new('FlipCam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = a.width
    cam_data.clip_start = 0.1
    cam_data.clip_end = 1000.0
    cam = bpy.data.objects.new('FlipCam', cam_data)
    bpy.context.scene.collection.objects.link(cam)
    if a.view == 'side':
        e = math.radians(a.elev)
        # Looking along +Y, tipped down by e. Screen-up u = (0, sin e, cos e). The frame spans
        # [-below, height - below] in screen units around the deck centre.
        frame_h = a.width * h * a.squash / w
        mid = frame_h / 2 - a.below  # screen offset of the frame centre from the deck centre
        d = Vector((0.0, math.cos(e), -math.sin(e)))
        u = Vector((0.0, math.sin(e), math.cos(e)))
        target = u * mid
        cam.location = target - d * 80.0
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    elif a.view == 'top':
        cam.location = (0.0, 0.0, 80.0)
        cam.rotation_euler = (0.0, 0.0, 0.0)
    else:
        c = Vector(tuple(float(v) for v in a.center.split(',')))
        cam.location = c + Vector((0.0, -80.0, 0.0))
        cam.rotation_euler = Vector((0.0, 1.0, 0.0)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam
    bpy.context.view_layer.update()
    return cam


def sun(name, direction_from, color, strength, angle_deg=1.0):
    """A sun lamp whose light comes from `direction_from` (world vector)."""
    data = bpy.data.lights.new(name, 'SUN')
    data.energy = strength
    data.color = color
    data.angle = math.radians(angle_deg)
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    # The lamp shines along its local -Z: point local +Z at the source direction.
    ob.rotation_euler = Vector(direction_from).normalized().to_track_quat('Z', 'Y').to_euler()
    return ob


def setup_lights(a, cam):
    m = cam.matrix_world.to_3x3()
    right = m.col[0].normalized()
    up = m.col[1].normalized()
    back = m.col[2].normalized()  # toward the viewer
    s = a.light
    if a.pass_ == 'A':
        sun('L_px', right, (1, 0, 0), s)
        sun('L_py', up, (0, 1, 0), s)
        sun('L_pz', back, (0, 0, 1), s)
    elif a.pass_ == 'B':
        sun('L_nx', -right, (1, 0, 0), s)
        sun('L_ny', -up, (0, 1, 0), s)
        sun('L_nz', -back, (0, 0, 1), s)
    elif a.pass_ == 'P':
        # A low warm sun from behind-left and a dim sky from above.
        sun('L_sun', (-0.6, 0.75, 0.18), (1.0, 0.8, 0.6), 4.0, 0.6)
        sun('L_sky', (0.0, -0.2, 1.0), (0.55, 0.65, 0.85), 0.8, 30.0)


def setup_render(a, w, h):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    cy = scene.cycles
    cy.device = 'CPU'
    cy.samples = a.samples
    cy.use_adaptive_sampling = False
    cy.use_denoising = bool(a.denoise)
    cy.max_bounces = max(4, a.bounces)
    cy.volume_bounces = a.bounces if a.pass_ in ('A', 'B', 'P') else 0
    cy.diffuse_bounces = 0
    cy.glossy_bounces = 0
    cy.transmission_bounces = 0
    cy.transparent_max_bounces = 8
    cy.volume_step_rate = a.steprate
    cy.volume_max_steps = 1024
    cy.caustics_reflective = False
    cy.caustics_refractive = False
    cy.seed = 7
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 4
    scene.render.film_transparent = True
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.pixel_aspect_x = 1.0
    scene.render.pixel_aspect_y = a.squash if a.view == 'side' else 1.0
    scene.render.use_motion_blur = False
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    world = bpy.data.worlds.new('Black')
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (0, 0, 0, 1)
    bg.inputs['Strength'].default_value = 0.0
    scene.world = world
    im = scene.render.image_settings
    if a.pass_ == 'P':
        # Opaque over a dusk-blue sky, for looking at.
        scene.render.film_transparent = False
        bg.inputs['Color'].default_value = (0.06, 0.09, 0.16, 1)
        bg.inputs['Strength'].default_value = 1.0
        im.file_format = 'PNG'
        im.color_mode = 'RGB'
        im.color_depth = '8'
        scene.view_settings.view_transform = 'AgX'
    else:
        im.file_format = 'OPEN_EXR'
        im.color_mode = 'RGBA'
        im.color_depth = '16'
        im.exr_codec = 'ZIP'


def main():
    a = parse()
    w, h = (int(v) for v in a.size.split('x'))
    out = os.path.abspath(os.path.expanduser(a.out))
    os.makedirs(out, exist_ok=True)
    domain, mod = domain_object()
    if a.base:
        # The noise upres of the flame came out sparse and speckled (wavelet noise on a fast jet):
        # render the simulation's own grids.
        mod.domain_settings.use_noise = False
    for ob in bpy.data.objects:
        if ob != domain and ob.type == 'MESH':
            ob.hide_render = True
    build_material(a, domain)
    setup_render(a, w, h)
    cam = setup_camera(a, w, h)
    setup_lights(a, cam)
    start, end, step = (int(v) for v in a.frames.split(':'))
    scene = bpy.context.scene
    ext = 'png' if a.pass_ == 'P' else 'exr'
    for i, f in enumerate(range(start, end, step)):
        t0 = time.time()
        scene.frame_set(f)
        scene.render.filepath = os.path.join(out, f'{a.prefix}{a.pass_}_{f:04d}.{ext}')
        bpy.ops.render.render(write_still=True)
        print(f'[render] {a.view} {a.pass_} frame {f} in {time.time() - t0:.1f} s', flush=True)


main()
