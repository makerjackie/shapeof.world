"""
A billowing puff of smoke or steam: a short burst from a ball thrown outward and a little up,
left to roll, expand and thin out (Mantaflow gas, no fire). Rendered as a one-shot flipbook that
each smoke or steam particle on the page plays over its life.

Usage (M1 mini):
  nice -n 15 ~/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
    --threads 4 --python sim_puff.py -- --out ~/code/sow-machines/scratch/rocket-vfx/puff --res 128
Writes <out>/cache and <out>/puff.blend. Domain: 10 m cube, centre (0, 0, 5); every side open.
"""

import argparse
import os
import sys
import time

import bpy


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--out', required=True)
    p.add_argument('--res', type=int, default=128)
    p.add_argument('--end', type=int, default=132)
    p.add_argument('--fps', type=int, default=24)
    p.add_argument('--size', type=float, default=10.0, help='domain edge, m')
    p.add_argument('--burst', type=int, default=6, help='frames the source emits')
    p.add_argument('--radius', type=float, default=1.1)
    p.add_argument('--out-speed', type=float, default=5.5, help='outward speed of the burst, m/s')
    p.add_argument('--up-speed', type=float, default=1.5)
    p.add_argument('--vort', type=float, default=0.45)
    p.add_argument('--beta', type=float, default=0.35)
    p.add_argument('--noise', type=int, default=2)
    p.add_argument('--dissolve', type=int, default=110)
    return p.parse_args(argv)


def main():
    a = parse()
    out = os.path.abspath(os.path.expanduser(a.out))
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = a.fps
    scene.frame_start = 1
    scene.frame_end = a.end
    scene.gravity = (0.0, 0.0, -9.81)
    half = a.size / 2
    bpy.ops.mesh.primitive_cube_add(size=2.0, location=(0.0, 0.0, half))
    domain = bpy.context.active_object
    domain.name = 'Domain'
    domain.scale = (half, half, half)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = domain.modifiers.new('Fluid', 'FLUID')
    mod.fluid_type = 'DOMAIN'
    ds = mod.domain_settings
    ds.domain_type = 'GAS'
    ds.resolution_max = a.res
    ds.use_adaptive_timesteps = True
    ds.cfl_condition = 3.0
    ds.timesteps_max = 8
    for side in ('front', 'back', 'left', 'right', 'top', 'bottom'):
        setattr(ds, f'use_collision_border_{side}', False)
    ds.alpha = 0.0
    ds.beta = a.beta
    ds.vorticity = a.vort
    ds.use_dissolve_smoke = True
    ds.dissolve_speed = a.dissolve
    ds.use_dissolve_smoke_log = True
    ds.use_noise = a.noise > 0
    if a.noise > 0:
        ds.noise_scale = a.noise
        ds.noise_strength = 1.4
        ds.noise_pos_scale = 2.0
        ds.noise_time_anim = 0.2
    ds.cache_directory = os.path.join(out, 'cache')
    ds.cache_type = 'ALL'
    ds.cache_frame_start = 1
    ds.cache_frame_end = a.end
    ds.cache_data_format = 'OPENVDB'
    ds.openvdb_data_depth = '16'

    # The burst: a lumpy ball, emitting for a few frames, then moved out of the domain.
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=a.radius, location=(0.0, 0.0, 2.6))
    src = bpy.context.active_object
    src.name = 'Burst'
    src.scale = (1.0, 0.85, 0.75)
    fm = src.modifiers.new('Fluid', 'FLUID')
    fm.fluid_type = 'FLOW'
    fs = fm.flow_settings
    fs.flow_type = 'SMOKE'
    fs.flow_behavior = 'INFLOW'
    fs.flow_source = 'MESH'
    fs.use_initial_velocity = True
    fs.velocity_factor = 0.0
    fs.velocity_normal = a.out_speed
    fs.velocity_coord = (0.6, 0.0, a.up_speed)
    fs.density = 1.0
    fs.temperature = 1.2
    fs.smoke_color = (0.8, 0.8, 0.8)
    fs.surface_distance = 0.4
    fs.volume_density = 1.0
    fs.subframes = 0
    src.hide_render = True
    src.location = (0.0, 0.0, 2.6)
    src.keyframe_insert('location', frame=a.burst)
    src.location = (0.0, 0.0, -100.0)
    src.keyframe_insert('location', frame=a.burst + 1)
    action = src.animation_data.action
    try:
        curves = list(action.fcurves)
    except AttributeError:  # slotted actions (Blender 5)
        curves = [fc for layer in action.layers for strip in layer.strips for bag in strip.channelbags for fc in bag.fcurves]
    for fc in curves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'CONSTANT'

    bpy.context.view_layer.objects.active = domain
    for ob in bpy.context.view_layer.objects:
        ob.select_set(ob == domain)
    print(f'[sim] puff res {a.res}, frames 1-{a.end} at {a.fps} fps', flush=True)
    started = time.time()
    with bpy.context.temp_override(object=domain, active_object=domain, selected_objects=[domain]):
        result = bpy.ops.fluid.bake_all()
    print(f'[sim] bake_all {result} in {time.time() - started:.1f} s', flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'puff.blend'))
    print('[sim] saved', os.path.join(out, 'puff.blend'), flush=True)


main()
