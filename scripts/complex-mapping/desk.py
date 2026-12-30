"""The printmaker's table. Two camera crops, with tools put to the side of the paper."""
import os
import sys
from pathlib import Path
from math import cos, sin, pi, tau, sqrt

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from atelier import (
    Matrix, batch, box, face, finish, lamp, lathe, line, linear, nodes_for, oval,
    pick, rand, render, scene, setup, tube, v,
)

portrait = os.getenv('TALL') == '1'
width, height, center = (4.22, 5.6, (0, .151)) if portrait else (5.6, 5.17, (-.744, 0))
res = int(os.getenv('RES', 366 if portrait else 400))
setup((*center, 6.5), (*center, 0), round(res*width), round(res*height),
      ortho=max(width,height), samples=int(os.getenv('SAMPLES', 11 if portrait else 13)), ambient=.205)
scene.cycles.use_denoising=True
scene.cycles.max_bounces=5
scene.cycles.transmission_bounces=4
scene.cycles.sample_clamp_indirect=3
scene.cycles.sample_clamp_direct=12
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=.05


def material(name, color, metal=0, rough=.42, bumps=.0, scale=88, coat=.0, glass=False):
    m,node,link=nodes_for(name)
    bsdf=node('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Metallic'].default_value=metal
    bsdf.inputs['Roughness'].default_value=rough
    bsdf.inputs['Base Color'].default_value=linear(color)
    bsdf.inputs['Coat Weight'].default_value=coat
    bsdf.inputs['Coat Roughness'].default_value=.19
    if glass:
        bsdf.inputs['Transmission Weight'].default_value=1.
        bsdf.inputs['IOR'].default_value=1.53
        # Let light traverse the lens instead of casting a black Cycles shadow.
        path=node('ShaderNodeLightPath')
        trans=node('ShaderNodeBsdfTransparent')
        trans.inputs[0].default_value=linear('ecebe3')
        mix=node('ShaderNodeMixShader')
        link(path.outputs['Is Shadow Ray'],mix.inputs[0])
        link(bsdf.outputs[0],mix.inputs[1])
        link(trans.outputs[0],mix.inputs[2])
        link(mix.outputs[0],node('ShaderNodeOutputMaterial').inputs[0])
    else:
        link(bsdf.outputs[0],node('ShaderNodeOutputMaterial').inputs[0])
    if bumps:
        tex=node('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value=scale
        tex.inputs['Detail'].default_value=3.
        link(node('ShaderNodeNewGeometry').outputs['Position'],tex.inputs[0])
        bump=node('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.0006
        bump.inputs['Strength'].default_value=bumps
        link(tex.outputs['Fac'],bump.inputs['Height'])
        link(bump.outputs[0],bsdf.inputs['Normal'])
        vary=node('ShaderNodeMapRange')
        vary.inputs['To Min'].default_value=max(.044,rough-.227)
        vary.inputs['To Max'].default_value=rough+.239
        link(tex.outputs[0],vary.inputs['Value'])
        link(vary.outputs[0],bsdf.inputs['Roughness'])
    return m


def walnut():
    m,node,link=nodes_for('Quarter sawn walnut')
    bsdf=node('ShaderNodeBsdfPrincipled')
    link(bsdf.outputs[0],node('ShaderNodeOutputMaterial').inputs[0])
    coords=node('ShaderNodeNewGeometry').outputs['Position']
    def scale(vector, factors, offset=(0,0,0)):
        scaled=node('ShaderNodeVectorMath')
        scaled.operation='MULTIPLY_ADD'
        link(vector,scaled.inputs[0])
        scaled.inputs[1].default_value=factors
        scaled.inputs[2].default_value=offset
        return scaled.outputs[0]
    def noise(vec,s,d=5,r=.53):
        n=node('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value=s
        n.inputs['Detail'].default_value=d
        n.inputs['Roughness'].default_value=r
        link(vec,n.inputs[0])
        return n
    def mix(a,b,strength,mode='MIX'):
        n=node('ShaderNodeMixRGB')
        n.blend_type=mode
        n.inputs[0].default_value=strength
        link(a,n.inputs[1])
        link(b,n.inputs[2])
        return n.outputs[0]
    # Growth rings, warped in object space, with longer straight pores and darker knots.
    p=scale(coords,(.394,1,1),(-.37,.532,.216))
    deform=noise(p,1.6,4,.485).outputs['Color']
    grain=mix(p,deform,.382,'ADD')
    # The saw crosses the growth cylinders at a shallow angle.
    rings=scale(grain,(.224,.85,1.13),(.0,-.26,-.26))
    skew=node('ShaderNodeVectorRotate')
    skew.rotation_type='Y_AXIS'
    skew.inputs['Angle'].default_value=.472
    link(rings,skew.inputs['Vector'])
    wave=node('ShaderNodeTexWave')
    wave.wave_type='RINGS'
    wave.rings_direction='X'
    wave.inputs['Scale'].default_value=12.835
    wave.inputs['Distortion'].default_value=5.72
    wave.inputs['Detail'].default_value=5
    wave.inputs['Detail Scale'].default_value=.73
    link(skew.outputs[0],wave.inputs['Vector'])
    streak=mix(p,deform,.182,'ADD')
    fiber=noise(scale(streak,(.11,1,1.1)),86,3,.58).outputs['Fac']
    wisp=noise(scale(streak,(.199,1,1.22)),14.4,6).outputs['Fac']
    flecks=noise(scale(coords,(.128,1,1.91)),247,2.4,.53).outputs['Fac']
    # Only the narrow band of dense, late-season wood carries the dark line.
    dark=node('ShaderNodeMath')
    dark.operation='POWER'
    link(wave.outputs[0],dark.inputs[0])
    dark.inputs[1].default_value=5.91
    rings_tone=node('ShaderNodeMapRange')
    link(dark.outputs[0],rings_tone.inputs[0])
    rings_tone.inputs['To Min'].default_value=.61
    rings_tone.inputs['To Max'].default_value=.18
    tone=mix(mix(mix(wisp,fiber,.408),flecks,.126),rings_tone.outputs[0],.183)
    ramp=node('ShaderNodeValToRGB')
    patina=[(.196,'20100a'),(.359,'482a19'),(.489,'623a24'),(.639,'885835'),(.767,'ab7449')]
    for i,(t,col) in enumerate(patina):
        el=ramp.color_ramp.elements[i] if i<2 else ramp.color_ramp.elements.new(t)
        el.position=t
        el.color=linear(col)
    link(tone,ramp.inputs[0])
    link(ramp.outputs[0],bsdf.inputs['Base Color'])
    rough=node('ShaderNodeMapRange')
    rough.inputs['To Min'].default_value=.296
    rough.inputs['To Max'].default_value=.673
    link(mix(wisp,deform,.4),rough.inputs[0])
    link(rough.outputs[0],bsdf.inputs['Roughness'])
    bump=node('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.44
    bump.inputs['Distance'].default_value=.0028
    link(mix(tone, flecks,.52),bump.inputs['Height'])
    link(bump.outputs[0],bsdf.inputs['Normal'])
    return m


brass=material('Old brass','bf8f4b',.951,.31,.5)
buff=material('Polished edges','f5c276',.944,.176,.22)
patina=material('Deep cut brass','705039',.946,.482,.627)
ebony=material('Black enamel','19302e',.251,.275,.11,143,.431)
black=material('Lacquer','251613',.06,.323,.247,246,.427)
cedar=material('Pencil cedar','e8b16c',0,.59,.721,167)
paint=material('Pencil lacquer','a2381c',.07,.295,.094,248,.79)
jade=material('Serpentine','1d3935',.158,.275,.214,124,.42)
lead=material('Graphite','282929',.603,.311,.211)
glass=material('Optical glass','fbfffe',0,.011,glass=True)
up=(0,0,1)


def place(center,angle=0):
    batch.transform=Matrix.Translation(center) @ Matrix.Rotation(angle,4,'Z')


def board():
    m=walnut()
    for i in range(-4,5):
        box((0,i*.991+.064,-.133),(9.9,.9906,.266),m)
    finish('Walnut planks',.0014)


def loupe():
    origin=(.448,-1.645,.057) if portrait else (-1.523,-.673,.057)
    angle=-2.764 if portrait else -2.63
    # Rolled rim, an exposed retaining ring, a scored band and a double convex lens.
    place(origin,angle)
    rim=[(-.054,.296),(-.052,.304),(-.049,.311),(-.042,.314),(-.032,.314),
         (-.028,.309),(.024,.309),(.027,.314),(.033,.316),(.041,.312),
         (.045,.303),(.048,.298),(.047,.289),(.042,.287),(.027,.286),
         (.023,.282),(.018,.282),(.016,.274),(-.029,.278),(-.042,.282),(-.054,.296)]
    lathe((0,0,0),up,rim,[patina,brass,buff,brass,buff,patina,buff,brass,buff,
          brass,buff,brass,buff,patina,buff,brass,ebony,patina,brass,brass],176,cap=False)
    for i in range(236):
        theta=tau*i/236
        tube((.308*cos(theta),.308*sin(theta),-.026),(.308*cos(theta+.015),.308*sin(theta+.015),.024),.00256,brass,5)
    lens=[(s*(.0411-r*r*.442),r) for s in [-1,1] for r in
          ([.279*i/42 for i in range(43)] if s<0 else [.279*i/42 for i in range(42,-1,-1)])]
    lathe((0,0,0),up,lens,glass,136,cap=False)
    for i in range(3):
        a=tau*(i/3+.217)
        box((.294*cos(a),.294*sin(a),.047),(.016,.0033,.002),patina,Matrix.Rotation(a,3,'Z'))
    # Turned rosewood handle and worn brass ferrules.
    axis=(1,0,0)
    def parts(outline,m):
        lathe((0,0,0),axis,outline,m,56)
    parts([(.293,.077),(.312,.074),(.318,.064),(.333,.063),(.338,.04),
           (.41,.033),(.459,.042),(.464,.061),(.495,.057),(.51,.051)],brass)
    parts([(.489,.05),(.506,.056),(.532,.056),(.541,.051),(.593,.047),
           (.683,.043),(.874,.044),(.992,.054),(1.067,.056),(1.096,.051)],black)
    for x in [.32,.357,.381,.411,.445,.497,.519,1.05,1.083]:
        r=.041 if .34<x<.46 else .059
        parts([(x-.007,r-.003),(x-.005,r),(x+.003,r),(x+.007,r-.003)],buff)
    parts([(1.088,.052),(1.109,.055),(1.137,.048),(1.153,.029),(1.158,.01)],brass)
    finish('Brass reading lens',weld=True)


def pencil():
    # Different facets expose alternating paint, cedar and the rubbed graphite lead.
    pos=(.11,-1.188,.022) if portrait else (1.27,.139,.022)
    place(pos, .106 if portrait else -1.746)
    def part(path, mat, seg=6):
        lathe((0,0,0),(1,0,0),path,mat,seg,seg>6,turn=pi/6)
    part([(-.66,.025),(.478,.025)],paint)
    part([(-.703,.025),(-.660,.025)],ebony)
    for x in [-.679,-.658,-.64]:
        part([(x-.004,.0253),(x+.004,.0253)],buff)
    part([(.462,.0249),(.476,.0253),(.579,.006)],cedar,24)
    part([(.579,.00622),(.602,.0006)],lead,14)
    # A stamped double rule in gold leaf on the barrel.
    for i in range(2):
        box((-.39,.012*i-.006,.022),(.273,.00165,.0007),buff)
    for i in range(5):
        box((-.573+i*.007,0,.022),(.0037,.012,.0008),brass)
    finish('Hexagonal pencil',.00069)


def weight():
    center=(-.27,1.246,.059) if portrait else (-.345,1.219,.059)
    angle=.075
    place(center,angle)
    box((0,0,0),(.812,.166,.103),jade)
    box((0,0,-.046),(.828,.173,.024),brass)
    box((0,0,.047),(.805,.163,.013),brass)
    box((0,0,.053),(.785,.143,.004),jade)
    finish('Polished stone paperweight',.008)
    place(center,angle)
    # Inlaid plum twig and blossom.
    for side in [-1,1]:
        for i in range(2):
            x=side*(.32+.026*i)
            box((x,0,.056),(.007,.139,.003),buff)
        path=[(side*x,y,.056) for x,y in [(.283,-.06),(.187,-.033),(.156,.007),(.08,.024),(.04,.047)]]
        line(path,.0042,brass,8)
        for x,y in [(.186,-.019),(.136,.012),(.234,.006),(.079,.03)]:
            for i in range(5):
                phi=tau*i/5
                oval((side*x+.014*cos(phi),y+.014*sin(phi),.056),(.008,.008,.0029),buff,8,5)
    finish('Gold inlay')


def shade():
    # A black metal desk lamp with the mouth tilted towards the middle of the table.
    base=(1.126,1.444,1.93) if portrait else (-1.516,1.414,1.98)
    toward=v((-.7 if portrait else .821,-.637,-1.162)).normalized()
    axis=-toward
    edge=[(0,.474),(.008,.481),(.026,.477),(.03,.466),(.07,.457),
          (.144,.442),(.256,.398),(.348,.351),(.439,.274),(.51,.179),
          (.54,.143),(.62,.132),(.64,.086),(.66,.024),(.66,0)]
    lathe(base,axis,edge,[buff,brass,buff]+[ebony]*7+[brass,ebony,brass,ebony],104,cap=False)
    rim=material('Warm lamp lining','fbddb4',.16,.29)
    lathe(base,axis,[(h,r-.012) for h,r in reversed(edge[:11])],rim,104,cap=False)
    for h,r in [(.047,.465),(.558,.144),(.572,.141),(.603,.138)]:
        lathe(base,axis,[(h-.005,r-.007),(h-.002,r),(h+.003,r),(h+.005,r-.006)],brass,104,cap=False)
    finish('Lamp shade',weld=True)
    light=lamp('Desk lamp','AREA',v(base)+toward*.25,(.23,-.19,0),164,'ffddb5',.582)
    light.data.spread=2.39
    window=lamp('Late skylight','AREA',(-5.48 if not portrait else 5.2,-1.289,4.09),base,109,'cfdeff',2.54)
    window.data.shape='RECTANGLE'
    window.data.size_y=1.42
    window.visible_glossy=False
    window.data.specular_factor=0
    # A rectangular reflection card makes the soft strip on the glass and lacquer.
    card,node,link=nodes_for('Reflection of the window')
    em=node('ShaderNodeEmission')
    em.inputs[0].default_value=linear('fff0d7')
    em.inputs[1].default_value=3.6
    link(em.outputs[0],node('ShaderNodeOutputMaterial').inputs[0])
    center_x,center_y=((1.36,-.719) if portrait else (-2.406,.241))
    rot=Matrix.Rotation(.323,3,'Z')
    for i in range(3):
        for j in range(2):
            p=v((center_x,center_y,5.515))+rot @ v(((i-1)*.973,j*1.26,0))
            box(p,(.803,1.057,.003),card,rot)
    card_ob=finish('Reflection only')
    card_ob.visible_camera=False
    card_ob.visible_shadow=False
    card_ob.visible_diffuse=False
    card_ob.visible_transmission=False
    card.cycles.emission_sampling='NONE'


board()
shade()
weight()
pencil()
loupe()
render(str(Path('out/render/' + ('portrait' if portrait else 'table') + '.png').resolve()))
