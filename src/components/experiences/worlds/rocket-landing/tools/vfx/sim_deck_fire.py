"""
Deck fire: a hot, fast jet of burning gas from a 0.9 m nozzle straight down onto a steel plate.

Mantaflow (Blender's gas solver), fire + smoke. The domain floor is the deck (a closed border);
the other five sides are open. The jet leaves an inflow cylinder at --nozzle metres above the
plate, turns at the plate and spreads as a low sheet of flame with curling tongues at its rim;
smoke and heat rise above it. Everything is in metres and seconds.

This is an offline tool (Blender is GPL; we use it as an application, nothing of it ships). The
rendered frames are packed into flipbooks by render_flipbook.py and pack_flipbook.py.

Usage (M1 mini):
  nice -n 15 ~/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
    --threads 4 --python sim_deck_fire.py -- --out ~/code/sow-machines/scratch/rocket-vfx/deck \
    --res 192 --end 140
Writes <out>/cache (OpenVDB) and <out>/deck_fire.blend (the scene, ready for rendering).
"""

import argparse
import math
import os
import sys
import time

import bpy


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--out', required=True)
    p.add_argument('--res', type=int, default=192, help='cells along the longest domain side')
    p.add_argument('--end', type=int, default=140, help='last frame to simulate')
    p.add_argument('--fps', type=int, default=30)
    p.add_argument('--half', type=float, default=12.0, help='half width of the domain, m')
    p.add_argument('--height', type=float, default=6.0, help='domain height, m')
    p.add_argument('--nozzle', type=float, default=4.0, help='nozzle exit height above the plate, m')
    p.add_argument('--radius', type=float, default=0.45, help='nozzle exit radius, m')
    p.add_argument('--speed', type=float, default=70.0, help='jet speed at the inflow, m/s')
    p.add_argument('--noise', type=int, default=0, help='noise upres factor (0 = off)')
    p.add_argument('--turb', type=float, default=25.0, help='turbulence field strength (0 = none)')
    p.add_argument('--vort', type=float, default=0.3)
    p.add_argument('--burn', type=float, default=0.75, help='burning rate')
    p.add_argument('--dissolve', type=int, default=20, help='smoke dissolve time, frames (0 = never)')
    p.add_argument('--beta', type=float, default=0.6, help='heat buoyancy')
    p.add_argument('--flamesmoke', type=float, default=0.6, help='smoke made by burning')
    p.add_argument('--fuel', type=float, default=1.6)
    p.add_argument('--smoke', type=float, default=0.15, help='smoke density in the jet')
    p.add_argument('--temp', type=float, default=2.5, help='jet temperature')
    p.add_argument('--cfl', type=float, default=3.0)
    p.add_argument('--flamevort', type=float, default=1.0)
    p.add_argument('--ignition', type=float, default=1.2)
    p.add_argument('--maxtemp', type=float, default=3.0)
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
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0
    scene.gravity = (0.0, 0.0, -9.81)

    # Domain: [-half, half]^2 x [0, height]. The floor is the deck.
    bpy.ops.mesh.primitive_cube_add(size=2.0, location=(0.0, 0.0, a.height / 2))
    domain = bpy.context.active_object
    domain.name = 'Domain'
    domain.scale = (a.half, a.half, a.height / 2)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = domain.modifiers.new('Fluid', 'FLUID')
    mod.fluid_type = 'DOMAIN'
    ds = mod.domain_settings
    ds.domain_type = 'GAS'
    ds.resolution_max = a.res
    ds.use_adaptive_timesteps = True
    ds.cfl_condition = a.cfl
    ds.timesteps_max = 16
    ds.timesteps_min = 1
    ds.time_scale = 1.0
    ds.use_collision_border_bottom = True
    ds.use_collision_border_top = False
    ds.use_collision_border_front = False
    ds.use_collision_border_back = False
    ds.use_collision_border_left = False
    ds.use_collision_border_right = False
    # Buoyancy: smoke barely sinks or rises by density; heat lifts it.
    ds.alpha = 0.0
    ds.beta = a.beta
    ds.vorticity = a.vort
    ds.use_dissolve_smoke = a.dissolve > 0
    if a.dissolve > 0:
        ds.dissolve_speed = a.dissolve
        ds.use_dissolve_smoke_log = True
    # Fire.
    ds.burning_rate = a.burn
    ds.flame_smoke = a.flamesmoke
    ds.flame_vorticity = a.flamevort
    ds.flame_ignition = a.ignition
    ds.flame_max_temp = a.maxtemp
    ds.flame_smoke_color = (0.32, 0.27, 0.23)
    ds.use_noise = a.noise > 0
    if a.noise > 0:
        ds.noise_scale = a.noise
        ds.noise_strength = 1.6
        ds.noise_pos_scale = 2.2
        ds.noise_time_anim = 0.3
    ds.cache_directory = os.path.join(out, 'cache')
    ds.cache_type = 'ALL'
    ds.cache_frame_start = 1
    ds.cache_frame_end = a.end
    ds.cache_data_format = 'OPENVDB'
    ds.openvdb_data_depth = '16'
    ds.use_adaptive_domain = False

    # Nozzle: an inflow cylinder pointing down.
    bpy.ops.mesh.primitive_cylinder_add(radius=a.radius, depth=0.8, vertices=32, location=(0.0, 0.0, a.nozzle + 0.4))
    nozzle = bpy.context.active_object
    nozzle.name = 'Nozzle'
    fm = nozzle.modifiers.new('Fluid', 'FLUID')
    fm.fluid_type = 'FLOW'
    fs = fm.flow_settings
    fs.flow_type = 'BOTH'
    fs.flow_behavior = 'INFLOW'
    fs.flow_source = 'MESH'
    fs.use_initial_velocity = True
    fs.velocity_factor = 0.0
    fs.velocity_normal = 0.0
    fs.velocity_coord = (0.0, 0.0, -a.speed)
    fs.fuel_amount = a.fuel
    fs.temperature = a.temp
    fs.density = a.smoke
    fs.smoke_color = (0.3, 0.26, 0.22)
    fs.surface_distance = 0.6
    fs.volume_density = 1.0
    fs.use_plane_init = False
    nozzle.hide_render = True

    # Turbulence: the jet is far more turbulent than this grid can resolve; a turbulence field of
    # 1-2 m eddies near the plate stands in for it.
    if a.turb > 0:
        bpy.ops.object.effector_add(type='TURBULENCE', location=(0.0, 0.0, 1.0))
        turb = bpy.context.active_object
        turb.name = 'Turbulence'
        turb.field.strength = a.turb
        turb.field.size = 1.6
        turb.field.noise = 0.0
        turb.field.flow = 0.0
        turb.field.use_max_distance = True
        turb.field.distance_max = a.half * 1.5
        turb.field.falloff_type = 'SPHERE'

    bpy.context.view_layer.objects.active = domain
    for ob in bpy.context.view_layer.objects:
        ob.select_set(ob == domain)
    print(f'[sim] domain res {a.res}, frames 1-{a.end} at {a.fps} fps, cache {ds.cache_directory}', flush=True)
    started = time.time()
    with bpy.context.temp_override(object=domain, active_object=domain, selected_objects=[domain]):
        result = bpy.ops.fluid.bake_all()
    print(f'[sim] bake_all {result} in {time.time() - started:.1f} s', flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'deck_fire.blend'))
    print('[sim] saved', os.path.join(out, 'deck_fire.blend'), flush=True)


main()
