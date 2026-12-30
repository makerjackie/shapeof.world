"""Noon on a glacial col. One world unit in this distant landscape is a kilometre.
Run: blender -b --python-exit-code 1 -P scripts/equation-wormhole/pass.py
Set WIDTH=2400 SPP=3 DETAIL=1 to preview.
"""
import math
from pathlib import Path
import sys
import os
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from studio import bpy, scene, lamp, Nodes, render

detail = int(os.getenv('DETAIL', 2))
rng = np.random.default_rng(17)
lattice = rng.uniform(-1, 1, (1024,1024)).astype('f')


def noise(x, y, f, seed=0):
    """Continuous value noise, including across the seam of the panorama."""
    x = x * f + 39.53 * seed
    y = y * f + 75.32 * seed
    i = np.floor(x).astype('i')
    j = np.floor(y).astype('i')
    u, v = (x-i).astype('f'), (y-j).astype('f')
    u *= u*(3-2*u)
    v *= v*(3-2*v)
    i &= 1023
    j &= 1023
    i1, j1 = (i+1)&1023, (j+1)&1023
    return ((1-v)*((1-u)*lattice[i,j]+u*lattice[i1,j]) +
            v*((1-u)*lattice[i,j1]+u*lattice[i1,j1]))


def terrain(x, y, d):
    # Distinct knife edges and fluted faces. A succession of warped, folded
    # noise octaves carves the drainage pattern into the larger relief.
    scale = np.minimum(1, .06 + d*.51)
    qx = x + scale*(.064*noise(x,y,2.4,1) + .011*noise(x,y,9,2))
    qy = y + scale*(.046*noise(x,y,2.8,3) + .012*noise(x,y,12,4))
    h = -.33 + .034*d + .16*scale*noise(x,y,.68)
    # Peak, height, width of each face, strike and prominence of spurs.
    peaks = [
        (.485,4.217,2.984,1.38,1.64,-.42,.914),
        (.09,3.934,2.458,1.31,1.42,-.337,.676),
        (-.825,4.195,2.36,1.6,1.57,-.59,.632),
        (1.865,4.22,2.107,1.32,1.52,.68,.497),
        (-.56,4.31,2.11,1.14,1.29,-.12,.58),
        (1.56,4.53,2.02,1.16,1.36,.51,.54),
        (2.1,4.74,1.93,1.79,1.38,-.43,.54),
        (-1.39,4.26,1.93,1.48,1.25,-.43,.47),
        (-2.26,4.79,1.73,1.37,1.4,-.38,.61),
        (3.68,3.34,1.88,1.27,1.64,.25,.45),
        (-3.04,2.24,1.28,.99,1.49,.56,.58),
        (2.09,1.73,.86,1.06,1.36,.55,.51),
        (-1.64,1.83,.53,1.11,1.2,.38,.38),
        (-3.85,.6,1.37,1.52,1.72,.17,.74),
        (-4.24,-2.7,2.48,1.4,1.27,-.39,.5),
        (4.46,-1.23,2.15,1.44,1.33,.23,.6),
        (-1.8,-4.55,1.54,1.55,1.2,.66,.55),
        (1.1,-3.9,2.41,1.72,1.57,-.67,.58),
        (2.11,-3.55,1.75,1.34,1.7,.45,.63),
    ]
    for i in range(28):
        a = i*math.tau/28
        peaks.append((8.5*math.cos(a), 8.5*math.sin(a), 2.66+.65*math.sin(i*4.27),1.4,1.28,a,.5))
    for cx,cy,z,sx,sy,angle,weight in peaks:
        u = (qx-cx)*math.cos(angle) - (qy-cy)*math.sin(angle)
        v = (qx-cx)*math.sin(angle) + (qy-cy)*math.cos(angle)
        base = np.maximum(np.abs(u)*sx + .34*np.abs(v), np.abs(v)*sy + .26*np.abs(u))
        rib = np.minimum(np.abs(u+.32*v)*sx, np.abs(v-.6*u)*sy)
        h = np.maximum(h, z - .70*base - weight*rib)
    # Ridge close to the pass, opening into the central glacier.
    h = np.maximum(h, .40*np.abs(qx) - .26*d - .04 + .09*noise(x,y,2.1,5))
    h = np.maximum(h, -.205*d + .05*np.sin(4*qx) - .026)
    a = np.clip((h+.25)*2.1,.2,1)
    f = 1.87
    previous = 1.
    for octv in range(10):
        p = np.abs(noise(qx + .15*h, qy*.91 - .065*h, f, octv+7))
        branch = np.maximum(0, 1 - p)
        gain = .263*scale*a/f**.87
        h += gain*((branch**2)*previous - .42)
        previous = np.clip(.14 + branch**2*1.24,0,1)
        qx,qy = .8*qx + .6*qy, -.6*qx+.8*qy
        f *= 2.05
    # Below the steep walls, soften the relief under a valley glacier.
    base = -.233*d + .044*noise(x,y,3,13) + .026*np.sin(y*7+x*1.5) - .045
    base = np.maximum(base,.107*d-.62+.058*noise(x,y,3.5,12))
    return np.maximum(h, base) - np.maximum(0, .12-d)*.7


def landscape():
    s = Nodes('Windblown snow and exposed strata')
    geo = s.node('ShaderNodeNewGeometry')
    pos = geo.outputs['Position']
    slope = s.component(geo.outputs['Normal'])
    elevation = s.component(pos)
    # Bedding planes are tilted, snow gathers on the upper sides of ledges.
    strike = s.vector('ADD', pos, s.vector('MULTIPLY',pos,(.1,0,3.4)))
    bed = s.noise(strike, 17, 7, .73, .44)
    fissures = s.noise(s.vector('MULTIPLY',pos,(6.2,4.7,.9)),21,5,.66,.12)
    ice = s.noise(pos, 117, 6, .69, .17)
    vein = s.noise(pos, 9, 7, .77, .15)
    exposure = s.calc('ADD', slope, s.calc('MULTIPLY',.124,elevation))
    exposure = s.calc('MULTIPLY_ADD', vein, .56, exposure)
    exposure = s.calc('MULTIPLY_ADD', bed, .38, exposure)
    exposure = s.calc('MULTIPLY_ADD', fissures,.33,exposure)
    cover = s.ramp(exposure, 1.135, 1.181)
    stone = s.blend(s.ramp(bed,.28,.71),(.006,.009,.015),(.091,.081,.067))
    snow = s.blend(s.ramp(vein,.29,.69),(.48,.64,.72),(.96,.98,1))
    color = s.blend(cover,stone,snow)
    rough = s.blend(cover, (.77,)*3,(.03,)*3)
    relief = s.calc('MULTIPLY',s.blend(.42, s.blend(rough,ice,bed),fissures), s.calc('MULTIPLY_ADD',cover,-.91,1))
    detail_normal = s.bump(relief,.9,.016)
    surf = s.bsdf(color,.85,detail_normal)
    dist = s.node('ShaderNodeCameraData').outputs['View Distance']
    depth = s.calc('MULTIPLY',dist,s.calc('MULTIPLY_ADD',s.ramp(elevation,.05,2.5),-.025,.035))
    wisps = s.noise(s.vector('MULTIPLY',pos,(1.45,1,3.3)),1.2,8,.72,.88)
    clouds = s.calc('MULTIPLY', s.ramp(wisps,.535,.764), s.ramp(elevation,1.32,.65))
    clouds = s.calc('MULTIPLY',clouds,s.ramp(dist,1.1,4.8))
    fog = s.blend(clouds,(.33,.59,1.17),(1.8,2.15,2.5))
    spindrift = s.noise(s.vector('MULTIPLY',pos,(.65,2.41,6.2)),2.4,7,.681,.417)
    plume = s.calc('MULTIPLY',s.ramp(spindrift,.568,.711),s.ramp(elevation,1.88,2.91))
    clouds = s.calc('ADD',clouds,s.calc('MULTIPLY',plume,.24))
    haze = s.calc('ADD', clouds,depth,clamp=True)
    haze = s.calc('MULTIPLY',haze,s.node('ShaderNodeLightPath').outputs['Is Camera Ray'])
    return s.surface(s.shader_mix(haze,surf,s.emit(fog,1.05)))


def sky():
    w = Nodes()
    ray = w.node('ShaderNodeTexCoord').outputs['Generated']
    z = w.component(ray)
    weight = w.calc('POWER',w.ramp(z,.98,-.09),5.5)
    sky_color = w.blend(weight,(.009,.075,.237),(.401,.94,1.84))
    sky_color = w.blend(w.calc('POWER',w.ramp(z,.97,-.12),2.9),sky_color,(.54,1.32,2.2))
    n = w.noise(w.vector('MULTIPLY',ray,(1.8,1,5.5)),1.8,9,.705,.62)
    cirrus = w.calc('MULTIPLY', w.ramp(n,.556,.754),w.ramp(z,.88,.332))
    sky_color = w.blend(cirrus,sky_color,(1.35,1.85,2.46))
    alto = w.noise(w.vector('MULTIPLY',ray,(1.13,5.76,2.16)),1.38,8,.698,.36)
    fringe = w.calc('MULTIPLY', w.ramp(alto,.523,.756),w.ramp(z,.22,.897))
    sky_color = w.blend(w.calc('MULTIPLY',fringe,.62),sky_color,(.376,.765,1.261))
    vis = w.node('ShaderNodeLightPath').outputs['Is Camera Ray']
    fill = w.blend(vis,(.188,.365,.794),sky_color)
    bg = w.node('ShaderNodeBackground')
    w.set(bg, 'Color',fill)
    w.surface(bg.outputs[0])
    lamp('Sun through thin cloud','SUN',(-9,-.7,5.3),11.4,(1,.936,.84),.012,(0,0,0))


def build():
    # Sample by bearing and log distance, keeping nearby terrain in focus.
    cols, rows = 2048*detail, 540*detail
    for chunk in range(8):
        if 'FOCUS' in os.environ and chunk not in (2,3,4,5):
            continue
        theta = np.linspace((chunk/8-.5)*math.tau,((chunk+1)/8-.5)*math.tau,(cols//8 if chunk not in (3,4) else int(cols/8*1.5))+1,dtype='f')
        nrows = rows
        r = np.concatenate([np.geomspace(.054,.88,nrows//6,endpoint=False),
                            np.linspace(.88,5.8,nrows*2//3,endpoint=False),
                            np.linspace(5.8,13.4,nrows-nrows//6-nrows*2//3)]).astype('f')[:,None]
        x = r*np.sin(theta)
        y = r*np.cos(theta)
        z = terrain(x,y,r)
        data = bpy.data.meshes.new('Glacier')
        n,m = x.shape
        verts = np.stack([x,y,z],axis=-1).ravel()
        indices = np.arange(n*m,dtype='i').reshape(n,m)[:-1,:-1].ravel()
        data.vertices.add(n*m)
        data.vertices.foreach_set('co',verts)
        data.loops.add(len(indices)*4)
        data.loops.foreach_set('vertex_index',np.stack([indices,indices+1,indices+1+m,indices+m],axis=-1).ravel())
        data.polygons.add(len(indices))
        data.polygons.foreach_set('loop_start',4*np.arange(len(indices),dtype='i'))
        data.polygons.foreach_set('use_smooth',np.ones(len(indices),dtype=np.bool_))
        data.update()
        obj = bpy.data.objects.new('Ridge',data)
        scene.collection.objects.link(obj)
        data.materials.append(rock)


scene.view_settings.exposure = -.33
sky()
rock = landscape()
build()
render('pass', 8192, 14, -.38, math.pi/2)
