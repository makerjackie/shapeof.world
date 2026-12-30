"""Shared Cycles setup for the two equirectangular maps. No external art."""
import bpy
import math
import os
import sys
from mathutils import Vector
import numpy as np
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / 'out' / 'work'
WORK.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.world = bpy.data.worlds.new('Sky')
scene.world.use_nodes = True
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 2
scene.cycles.transmission_bounces = 2
scene.cycles.sample_clamp_indirect = 6
scene.cycles.use_denoising = True
scene.render.threads_mode = 'FIXED'
scene.render.threads = int(os.getenv('THREADS', 6))
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'


def render(name, size, samples, low, high, height=0):
    width = int(os.getenv('WIDTH', size))
    bpy.ops.object.camera_add(location=(0, 0, height), rotation=(math.pi/2, 0, 0))
    camera = scene.camera = bpy.context.object
    camera.data.type = 'PANO'
    camera.data.panorama_type = 'EQUIRECTANGULAR'
    if 'FOCUS' in os.environ:
        angle = math.radians(float(os.environ['FOCUS']))
        camera.data.longitude_min = -angle/2
        camera.data.longitude_max = angle/2
        width = round(width*angle/math.tau)
        high = .77
    else:
        angle = math.tau
    camera.data.latitude_min = low
    camera.data.latitude_max = high
    camera.data.clip_start = .001
    camera.data.clip_end = 200
    scene.cycles.samples = int(os.getenv('SPP', samples))
    scene.render.resolution_x = width
    scene.render.resolution_y = round(width * (high - low) / angle)
    scene.render.filepath = str(WORK / (name + '.png'))
    print(name, width, scene.render.resolution_y, 'samples', scene.cycles.samples, flush=True)
    bpy.ops.render.render(write_still=True)


def lamp(name, typ, loc, power, color, size, aim=None):
    data = bpy.data.lights.new(name, type=typ)
    light = bpy.data.objects.new(name, data)
    scene.collection.objects.link(light)
    light.location = loc
    if aim is not None:
        light.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    data.energy, data.color = power, color
    if typ == 'SUN':
        data.angle = size
    elif typ == 'AREA':
        data.size = size
    else:
        data.shadow_soft_size = size
    return light


def make_mesh(name, verts, faces, mat=None, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    if mat is not None:
        data.materials.append(mat)
    if smooth:
        data.polygons.foreach_set('use_smooth', np.ones(len(faces), dtype=np.bool_))
    return obj


class Nodes:
    """Small node constructors. RGB triples are scene-linear."""
    def __init__(self, name=None):
        if name is None:
            self.mat = scene.world
            output = 'ShaderNodeOutputWorld'
        else:
            self.mat = bpy.data.materials.new(name)
            self.mat.use_nodes = True
            output = 'ShaderNodeOutputMaterial'
        self.tree = self.mat.node_tree
        self.tree.nodes.clear()
        self.out = self.node(output)

    def node(self, kind, **attrs):
        n = self.tree.nodes.new(kind)
        for key, value in attrs.items():
            setattr(n, key, value)
        return n

    def set(self, n, key, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, n.inputs[key])
        else:
            s = n.inputs[key]
            if s.type == 'RGBA' and len(value) == 3:
                value = (*value, 1)
            s.default_value = value

    def surface(self, s):
        self.set(self.out, 'Surface', s)
        return self.mat

    def calc(self, op, a, b=0, c=0, clamp=False):
        n = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, value in enumerate([a,b,c]):
            self.set(n, i, value)
        return n.outputs[0]

    def vector(self, op, v, w):
        n = self.node('ShaderNodeVectorMath', operation=op)
        self.set(n, 0, v)
        self.set(n, 1, w)
        return n.outputs[0]

    def noise(self, pos, scale, detail=5, roughness=.65, distortion=0):
        n = self.node('ShaderNodeTexNoise')
        for key, v in zip(['Vector','Scale','Detail','Roughness','Distortion'],
                          [pos,scale,detail,roughness,distortion]):
            self.set(n, key, v)
        return n.outputs[0]

    def component(self, xyz, component='Z'):
        n = self.node('ShaderNodeSeparateXYZ')
        self.set(n, 0, xyz)
        return n.outputs[component]

    def ramp(self, a, lo, hi):
        return self.calc('MULTIPLY_ADD', a, 1/(hi-lo), -lo/(hi-lo), clamp=True)

    def blend(self, factor, a, b, operation='MIX'):
        n = self.node('ShaderNodeMixRGB', blend_type=operation)
        for i, v in enumerate([factor,a,b]):
            self.set(n, i, v)
        return n.outputs[0]

    def bump(self, value, strength, distance):
        n = self.node('ShaderNodeBump')
        self.set(n, 'Height', value)
        self.set(n, 'Strength', strength)
        self.set(n, 'Distance', distance)
        return n.outputs['Normal']

    def bsdf(self, color, rough=.7, normal=None, glow=None, strength=1):
        n = self.node('ShaderNodeBsdfPrincipled')
        self.set(n, 'Base Color', color)
        self.set(n, 'Roughness', rough)
        if normal is not None:
            self.set(n, 'Normal', normal)
        if glow is not None:
            self.set(n, 'Emission Color', glow)
            self.set(n, 'Emission Strength', strength)
        return n.outputs[0]

    def shader_mix(self, factor, a, b):
        n = self.node('ShaderNodeMixShader')
        for i, v in enumerate([factor,a,b]):
            self.set(n, i, v)
        return n.outputs[0]

    def emit(self, color, intensity):
        n = self.node('ShaderNodeEmission')
        self.set(n, 0, color)
        self.set(n, 1, intensity)
        return n.outputs[0]
