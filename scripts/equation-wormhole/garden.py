"""A Jiangnan courtyard after a shower. Units are metres.
blender -b --python-exit-code 1 -P scripts/equation-wormhole/garden.py
For a quick preview use WIDTH=2880 SPP=4.
"""
import math
from math import pi, tau, sin, cos, sqrt
from pathlib import Path
from random import Random
import sys
sys.path.insert(0, str(Path(__file__).parent))
import bpy
from mathutils import Vector
from studio import Nodes, lamp, scene, render
from carpentry import Workshop

rng = Random(8319)
rand = rng.uniform
w = Workshop()


def weathered(name, color, rough, freq, depth, stretch=(1,1,1), wall=False):
    n = Nodes(name)
    pos = n.node('ShaderNodeNewGeometry').outputs['Position']
    along = n.vector('MULTIPLY',pos,stretch)
    streaks = n.noise(along,freq,6,.68,.42)
    grit = n.noise(along,freq*8,4,.7,.24)
    wear = n.noise(pos,1.9,7,.72,.38)
    mix = n.calc('MULTIPLY_ADD',grit,.36,n.calc('MULTIPLY_ADD',streaks,.64,0))
    tint = n.blend(n.ramp(mix,.28,.7),tuple(v*.21 for v in color),tuple(1.43*v for v in color))
    tarnish = n.ramp(wear,.52,.71)
    if wall:
        # Runoff, dusty plaster just under the tile and the rising damp line.
        z = n.component(pos)
        foot = n.ramp(n.calc('MULTIPLY_ADD',wear,-1.9,z),.34,-.48)
        top = n.ramp(n.calc('MULTIPLY_ADD',streaks,.98,z),2.69,3.41)
        tarnish = n.calc('ADD',n.calc('ADD',foot,top),n.calc('MULTIPLY',tarnish,.59),clamp=True)
        tint = n.blend(tarnish,tint,n.blend(wear,(.023,.021,.015),(.15,.156,.097)))
    else:
        tint = n.blend(tarnish,tint,tuple(v*.32 for v in color))
    roughness = n.calc('MULTIPLY_ADD',grit,.43,rough-.24)
    return n.surface(n.bsdf(tint,roughness,n.bump(mix,.48,depth)))


def paper(name, amount, hue):
    s = Nodes(name)
    pos = s.node('ShaderNodeNewGeometry').outputs['Position']
    z = s.component(pos)
    fibre = s.noise(pos,113,3)
    uneven = s.noise(pos,1.5,5,.66)
    light = s.blend(s.ramp(uneven,.25,.72),(.16,.024,.003),hue)
    if name in ('Lit paper','Paper in shadow'):
        # The lamp sits near one side of each room. Both distance to it and
        # a few indistinct shadows on the rice paper break up the rectangles.
        x = s.component(pos,'X')
        y = s.component(pos,'Y')
        edge = s.ramp(s.calc('ABSOLUTE',x),3.47,5.2)
        distance = s.calc('ABSOLUTE',s.calc('ADD',x,3.18))
        depth = s.calc('ABSOLUTE',s.calc('SUBTRACT',z,1.21))
        pool = s.calc('MULTIPLY',s.ramp(distance,1.39,.06),s.ramp(depth,1.15,.033))
        glow = s.calc('MULTIPLY',pool,s.ramp(y,0,4))
        light = s.blend(glow,light,(1,.604,.211))
        shadows = s.noise(s.vector('MULTIPLY',pos,(1,1,.43)),3.63,4,.57,.69)
        shade = s.calc('MULTIPLY',s.ramp(shadows,.58,.74),s.ramp(z,2.11,.84))
        light = s.blend(shade,light,(.436,.261,.178),'MULTIPLY')
        light = s.blend(edge,light,(.054,.047,.039),'MULTIPLY')
    light = s.blend(s.ramp(fibre,.2,.84),light,(.64,.35,.16),'MULTIPLY')
    attenuation = s.calc('ABSOLUTE',s.calc('SUBTRACT',z,1.48))
    light = s.blend(s.ramp(attenuation,.08,1.14),light,(.24,.092,.041),'MULTIPLY')
    return s.surface(s.bsdf((.16,.09,.03),.73,glow=light,strength=amount))


lime = weathered('Lime plaster',(.64,.601,.471),.85,7,.027,(2,2,.61),True)
stone = weathered('Cut granite',(.24,.23,.19),.58,10,.014)
basalt = weathered('Old blue brick',(.112,.135,.136),.53,9,.023)
edge = weathered('Ridge tiles',(.054,.062,.069),.33,3.6,.013)
tiles = [weathered('Glazed tile',(v*.88,v,v*1.15),.28,12,.005)
         for v in (.067,.056,.058,.048,.049)]
wood = weathered('Elm posts',(.112,.042,.018),.43,22,.012,(2,2,.061))
rail = weathered('Oak rails',(.094,.032,.011),.41,17,.008,(.14,.14,2.49))
dark = weathered('Smoked pine',(.054,.022,.009),.4,12,.014,(1,1,.15))
shutter = weathered('Panel wood',(.172,.075,.029),.49,32,.016,(1,1,.044))
brass = weathered('Brass',(.49,.24,.054),.27,26,.002)
wallbase = weathered('Green on stone',(.041,.054,.02),.78,13,.062)
leaf = [weathered('Leaves',c,.42,27,.004) for c in
         [(.052,.12,.026),(.115,.191,.046),(.025,.059,.019),(.015,.056,.008),(.154,.201,.052)]]
earthen = [weathered('Fish pots',c,.31,4.9,.009) for c in
           [(.033,.047,.044),(.156,.058,.028),(.049,.066,.064),(.131,.119,.072)]]
stalk = weathered('Stalks',(.107,.147,.036),.57,32,.005)
silk = paper('Ivory silk',27.6,(1,.49,.137))
hot = paper('Lit paper',3.64,(1,.398,.105))
warm = paper('Paper in shadow',.858,(.87,.296,.042))
dim = paper('Unlit paper',.073,(.14,.17,.162))


def lattice(x,y,z,b,h,mat=dark,plain=False):
    # Tall central panes, smaller interlocking rectangles above and below.
    w.box(rail,(x,y,z-h/2),(b,.062,.052))
    w.box(rail,(x,y,z+h/2),(b,.062,.052))
    for side in [-1,1]:
        w.box(wood,(x+side*b/2,y,z),(.045,.069,h))
    n = 4 if b < .71 else 5
    dx = b/n
    for i in range(1,n):
        w.box(mat,(x-b/2+dx*i,y,z),(.019,.031,h-.05),.0018)
    for side in (-1,1):
        for v in ([.25] if plain else [.29,.395]):
            w.box(mat,(x,y-.007,z+side*h*v),(b-.045,.031,.018),.0016)
        if not plain:
            for k in range(n):
                dx0 = x-b/2+(k+.5)*dx
                w.box(mat,(dx0,y-.008,z+side*h*.402),(.014,.02,.145*h),.001)
    if plain:
        w.box(mat,(x,y-.002,z),(b-.044,.03,.021))
    else:
        for v in (-.12,.12):
            w.box(mat,(x,y-.015,z+v*h),(b-.046,.021,.018),.001)


def screen(x,y,z,b,h,glow):
    w.box(glow,(x,y+.043,z),(b-.012,.016,h-.028),.001)
    lattice(x,y,z,b,h)


def panels(x,y,b,h,z,mat=wood):
    w.box(mat,(x,y,z),(b,.065,h),.005)
    w.box(shutter,(x,y-.034,z),(b-.102,.042,h-.118),.012)
    w.box(mat,(x,y-.058,z),(b-.18,.018,h-.20),.004)
    for side in (-1,1):
        w.box(rail,(x,y-.037,z+side*(h/2-.034)),(b-.006,.08,.064),.003)
        w.box(dark,(x+side*(b/2-.026),y-.044,z),(.045,.089,h-.005),.004)


def sill(center, length, y, z, levels=2):
    for k in range(levels):
        l = center-length/2
        while l < center + length/2 - .001:
            width = min(rand(.48,1.09), center+length/2-l)
            w.box(rng.choice((basalt,basalt,stone)),(l+width/2,y+rand(-.012,.012),z+.072+.144*k),
                  (width-.005,.38,rand(.137,.144)),.007)
            l += width


def bay(x, width, status, y=5.81):
    # Posts and shutters are in front of the plaster infill.
    c = 5 if width < 3.39 else 6
    step = (width-.32)/c
    w.box(dark,(x,y+.19,1.69),(width,.1,3.08))
    if status == 'wall':
        w.box(lime,(x,y,1.69),(width,.23,3.1),.011)
        sill(x,width,y-.12,.14,3)
        return
    mat = {'lit':hot,'low':warm,'shut':dim,'door':hot}[status]
    for i in range(c):
        cx = x-width/2+.16+step*(i+.5)
        pane = warm if mat == hot and (i in (0,c-1) or (i==3 and c==6)) else mat
        if status == 'shut' and i in (0,c-1):
            panels(cx,y,step-.008,2.15,1.32)
            continue
        panels(cx,y,step-.008,.663,.587)
        screen(cx,y-.058,1.656,step,1.456,pane)
        panels(cx,y,step-.008,.239,2.54)
        w.box(wood,(cx-step/2,y-.052,1.395),(.052,.111,2.38))
        if i in (c//2-1,c//2):
            bx = cx+step*(.36 if i == c//2-1 else -.36)
            w.rod(brass,(bx,y-.114,1.04),(bx,y-.154,1.04),.021)
            w.rod(brass,(bx,y-.134,.981),(bx,y-.154,1.04),.008)
    for side in (-1,1):
        w.box(wood,(x+side*(width-.16)/2,y-.03,1.45),(.174,.24,2.5),.012)
    for z,h,d in [(.23,.1,.27),(.91,.06,.15),(2.41,.068,.18),(2.66,.12,.215)]:
        w.box(rail,(x,y-.05,z),(width,d,h),.006)
    if status in ('lit','low','door'):
        light = lamp('Reflected lamplight','AREA',w.point((x,y-.215,1.64)),48 if status!='low' else 16,
                     (1,.405,.107),1.5,w.point((x,y-1.54,.41)))
        light.data.shape = 'RECTANGLE'
        light.data.size = 2.45
        light.data.size_y = 1.26


def posts(xs, y, top):
    for x in xs:
        w.box(stone,(x,y,.309),(.356,.353,.18),.016)
        w.turn(basalt,x,y,[(.38,.15),(.397,.179),(.437,.166),(.472,.129),(.491,.156),(.526,.152),(.539,.094)])
        w.rod(wood,(x,y,.524),(x,y,top),.103,24,.095)
        for z,r in [(.53,.114),(.566,.115),(top-.29,.109),(top-.26,.122)]:
            w.rod(dark,(x,y,z),(x,y,z+.027),r,24)
        for sign in [-1,1]:
            w.beam(wood,(x,y,top-.437),(x+sign*.49,y,top-.041),.101,.14,.006)
            for n in range(3):
                w.box(rail,(x+sign*(n+1)*.06,y,top-.265+n*.077),(.169+n*.165,.206,.074),.007)
        w.box(dark,(x,y-.11,top-.05),(.228,.77,.179),.01)
        w.box(rail,(x,y-.17,top-.019),(.167,.79,.079),.008)


def roof(width, y, z, depth=2.4, rise=1., wall=False):
    count = round(width/.202)
    pitch = width/count
    def height(t,x):
        return z+rise*(.405*t+.595*t*t)+(.136 if wall else .244)*abs(x/(.5*width))**6
    courses = max(2,round(depth/.231))
    # Eaves project beyond the carved timber cornice. Both the concave pan
    # tiles and the convex half-round caps have overlapping end lips.
    for i in range(count+1):
        x = (i-count/2)*pitch
        for cap in (0,1):
            if i==count and not cap: continue
            cx = x if cap else x+pitch*.5
            span = .038 if cap else pitch*.515
            if not cap:
                w.rod(rail,(cx,y+.126,height(0,cx)-.17),(cx,y+depth,height(1,cx)-.17),.047,10)
            for j in range(courses):
                t = j/courses
                mt = rng.choice(tiles)
                start = depth*t+rand(-.012,.012)-.044*cap
                length = depth/courses+.057
                fall = rand(.001,.009)
                def path(v,extra):
                    pts = []
                    for q in range(7):
                        u = q/3-1
                        zz = (.037*sqrt(1-u*u)+.044 if cap else .038*u*u)
                        pts.append((cx+span*u,y+v,height(max(v,0)/depth,cx)+zz+extra))
                    return pts
                front = path(start,fall+.018)
                w.ribbon(mt,front,path(start+length,fall))
                w.ribbon(mt,path(start,-.008+fall),front,False)
            if cap:
                ah = height(0,cx)+.033
                w.rod(edge,(cx,y-.068,ah),(cx,y+.012,ah),.052,18)
                w.rod(basalt,(cx,y-.074,ah),(cx,y-.067,ah),.033,16)
                w.rod(edge,(cx,y-.079,ah),(cx,y-.073,ah),.019,16)
        if i>0:
            xa = x-pitch
            w.ribbon(edge, [(xa,y+depth*j/courses,height(j/courses,xa)-.021) for j in range(courses+1)],
                     [(x,y+depth*j/courses,height(j/courses,x)-.021) for j in range(courses+1)])
            w.beam(rail,(xa,y+.14,height(0,xa)-.1),(x,y+.14,height(0,x)-.1),.165,.135,.004)
    w.box(edge,(0,y+depth,z+rise+.091),(width+.046,.22,.2),.024)
    for side in (-1,1):
        w.beam(edge,(side*width*.37,y+depth,z+rise+.13),
               (side*(width*.5+.116),y+depth,z+rise+.31),.195,.24,.018)


def porch(y, width=11.8):
    w.box(basalt,(0,y+.85,.082),(width,1.42,.153),.012)
    sill(0,width,y,.0,1)
    for i in range(12):
        width0 = width/12
        x = (i-5.5)*width0
        w.box(stone,(x,y+.29,.177),(width0-.006,.937,.079),.008)
        w.box(basalt,(x,y-.21,.055),(width0-.005,.355,.112),.012)
    for h,d,z in [(.09,.24,2.77),(.16,.218,2.867),(.061,.33,2.97)]:
        w.box(rail,(0,y+.26,z),(width,d,h),.01)
    for j in range(7):
        w.box(rail,(0,y+.21+j*.22,3.01+.089*j),(width,.116,.125),.004)
    w.box(dark,(0,y+1.2,3.03),(width,.43,.72))
    roof(width+.61,y-.275,3.075,2.86,1.24)


def lantern(x,y,z,scale=1.0):
    # Oiled paper wrapped around bowed splints.
    r = .134*scale
    h = .227*scale
    w.rod(dark,(x,y,z+h),(x,y,2.852),.006)
    profile = [(z+h*sin(t*pi/20), r*abs(cos(t*pi/20))**.49) for t in range(-9,10)]
    w.turn(silk,x,y,profile,32)
    for v in (-1,1):
        w.rod(rail,(x,y,z+v*h*.91),(x,y,z+v*h*1.081),r*.71,24)
        w.rod(brass,(x,y,z+v*h*1.077),(x,y,z+v*h*1.11),r*.56,20)
    for j,(tz,rr) in enumerate(profile):
        if j%2==1:
            w.turn(shutter,x,y,[(tz-.001,rr+.001),(tz+.001,rr+.001)])
    for k in range(12):
        a = k*tau/12
        w.ribbon(wood, *[[(x+cos(a+t)*(rr+.002),y+sin(a+t)*(rr+.002),tz)
                           for tz,rr in profile] for t in [-.011,.011]])
    w.rod(brass,(x,y,z-h*1.1),(x,y,z-h*1.27),.015)
    for i in range(11):
        w.rod(wood,(x+rand(-.01,.01),y,z-h*1.26),(x+rand(-.012,.018),y+rand(-.01,.01),z-h*rand(1.65,1.89)),.003,5)
    lamp('Paper lantern','POINT',w.point((x-.042,y-.198,z+.05)),29*scale,
         (1,.366,.079),.127)


def moon_gate(x, y, r, height):
    # A pierced plaster panel, with two courses of radial brick voussoirs.
    center = r+.019
    def circle(i, rad, offset):
        a = tau*i/96
        return (x+rad*cos(a),y+offset,center+rad*sin(a))
    for sign in [-1,1]:
        cy = y+sign*.153
        for a,b,dh in [(0,48,height),(48,96,0)]:
            w.ribbon(lime,[circle(i,r,sign*.153) for i in range(a,b+1)],
                     [(circle(i,r,0)[0],cy,dh) for i in range(a,b+1)],False)
    w.ribbon(basalt,[circle(i,r,-.153) for i in range(97)],[circle(i,r,.153) for i in range(97)])
    for v1,v2,d,mat in [(0,.057,.208,edge),(.055,.17,.177,basalt),(.165,.192,.194,stone)]:
        for i in range(0,96,2):
            p = [circle(t,r+v,o) for o in [-d,-.119] for v,t in
                 [(v1,i+.023),(v2,i+.023),(v2,i+1.98),(v1,i+1.98)]]
            w.solid(mat,p,[(0,1,2,3),(4,7,6,5),(0,4,5,1),(2,6,7,3),(1,5,6,2),(3,7,4,0)],.002)
    for side in [-1,1]:
        length = 5.23 - r - side*x
        cx = x+side*(r+length*.5)
        w.box(lime,(cx,y,height/2),(length,.306,height),.006)
        sill(cx,length,y-.035,0,3)
    w.box(stone,(x,y,.042),(r*1.19,.78,.088),.009)


def wall(y, gate=False):
    h = 2.96
    if gate:
        moon_gate(.56,y,1.22,h)
    else:
        w.box(lime,(0,y,1.48),(11,.36,h),.016)
        sill(0,10.62,y-.071,0,4)
        for x in (-2.7,.052,2.8):
            w.box(dark,(x,y-.19,1.63),(1.42,.032,1.065),.017)
            for sign in [-1,1]:
                lattice(x+sign*.366,y-.24,1.63,.713,1.04,stone,True)
            for sign in [-1,1]:
                w.box(basalt,(x+sign*.766,y-.221,1.63),(.12,.182,1.25),.011)
                w.box(basalt,(x,y-.232,1.63+sign*.598),(1.76,.191,.138),.015)
    w.box(edge,(0,y-.059,h-.064),(10.8,.38,.13),.009)
    w.box(stone,(0,y-.092,h+.016),(10.82,.419,.074),.009)
    w.box(dark,(0,y,h+.119),(10.96,.436,.15),.009)
    roof(11.13,y-.511,h+.228,.535,.177,True)


def blade(start, end, bend, width, mat):
    # Curvature along both axes gives a different wet highlight to each half.
    a,b = Vector(start),Vector(end)
    curve = Vector(bend)
    cross = (b-a).cross(Vector((rand(-.64,.64),rand(-.42,.42),1))).normalized()
    vein = cross.cross(b-a).normalized()
    sides = [[],[],[]]
    for i in range(6):
        f = i/5
        p = a.lerp(b,f) + curve*(4*f*(1-f))
        size = width * (.016 + max(0,sin(pi*f))**.75)
        for j in range(3):
            sides[j].append(p+cross*((j-1)*size)+vein*abs(j-1)*size*.275)
    w.ribbon(mat,sides[0],sides[1])
    w.ribbon(mat,sides[1],sides[2])


def grass(x,y,z,s,n,large=False):
    for i in range(n):
        a = i*2.4
        reach = rand(.11,.47)*s
        b = (x+cos(a)*reach,y+sin(a)*reach,z+rand(.16,.68)*s)
        blade((x,y,z),b,(0,0,rand(.03,.22)*s),rand(.022,.074 if large else .04)*s,
              rng.choice(leaf))


def bamboo(x,y,size):
    for i in range(4):
        a = Vector((x+rand(-.21,.21),y+rand(-.17,.17),0))
        b = a+Vector((rand(-.87,.87),rand(-.42,.43),rand(.6,1.3)*size))
        w.rod(stalk,a,b,.017,8,.008)
        for j in range(13):
            p = a.lerp(b,j/14+.052)
            w.rod(dark,p,p+(b-a)*.003,.020-.009*j/14,8)
            if j<4: continue
            side = -1 if j%2==0 else 1
            tip = p+Vector((side*rand(.18,.63),rand(-.47,.31),rand(.03,.47)))
            w.rod(stalk,p,tip,.004,5,.0019)
            for u in range(8):
                leafstart = p.lerp(tip,rand(.14,1))
                end = leafstart+Vector((rand(-.094,.269)*side,rand(-.183,.237),rand(-.22,.13)))
                blade(leafstart,end,(0,0,rand(.018,.067)),rand(.008,.022),rng.choice(leaf))


def pot(x,y,z,height):
    mat = rng.choice(earthen)
    w.turn(mat,x,y,[(z+v*height,r*height) for v,r in
                     [(0,.23),(.048,.316),(.18,.393),(.698,.568),(.85,.57),(.9,.531),(.92,.619),
                      (.974,.623),(1,.597),(.974,.543),(.91,.498)]],36)
    w.rod(wallbase,(x,y,z+.876*height),(x,y,z+.946*height),height*.55,28)
    grass(x,y,z+.88*height,height*1.91,33,True)


def mossy_edge(y, a, b):
    for i in range(round((b-a)*18)):
        x = rand(a,b)
        r = rand(.023,.183)
        mat = rng.choice((basalt,wallbase,stone))
        cy = y+rand(-.33,.063)
        w.turn(mat,x,cy,[(0,r*.76),(.42*r,r),(.93*r,r*.81),(1.37*r,r*.53),(r*1.43,.003)],7)
        if i%2==1:
            grass(x,cy,.046,rand(.17,.83),rng.randint(5,16))


def blind(x, y, top, width, drop):
    # Thin joined reeds, stopped at different heights. One edge has begun to curl.
    count = int(drop/.014)
    for j in range(count):
        h = top - j*.014
        roll = .05 * (j/count)**5
        mat = rng.choice((wood, rail, shutter))
        w.rod(mat,(x-width/2,y-roll,h),(x+width/2,y-roll,h-.027),.00585,6)
    w.rod(wood,(x-width/2,y-.05,top-drop),(x+width/2,y-.05,top-drop-.027),.026,12)
    for i in range(6):
        f = (i+.41)/6
        tx = x+width*(f-.5)
        w.rod(dark,(tx,y-.007,top),(tx,y-.007,top-drop*.66),.005,5)
        w.rod(dark,(tx,y-.007,top-drop*.66),(tx,y-.057,top-drop-.027*f),.005,5)
    dx = x + width*.432
    w.rod(rail,(dx,y-.074,top),(dx,y-.082,top-drop-.42),.004,6)
    w.turn(wood,dx,y-.082,[(top-drop-.48,.013),(top-drop-.45,.018),(top-drop-.42,.006)],8)


def gable(x, y, span, top, tiers):
    # A stepped whitewashed fire wall rises above the neighbouring roof.
    # Return tiles project beyond the plaster, with a broken row of end caps.
    for side in (-1,1):
        for i in range(tiers):
            dx = span/(2*tiers)
            cx = x + side*dx*(i+.5)
            z = top - i*dx*.445
            w.box(lime,(cx,y,z*.5),(dx+.001,.406,z),.006)
            w.box(stone,(cx,y-.018,z-.146),(dx,.488,.118),.011)
            w.box(edge,(cx,y-.01,z-.047),(dx+.044,.597,.073),.014)
            w.box(edge,(cx,y+.021,z+.068),(dx+.126,.684,.138),.013)
            for j in range(round(dx/.15)):
                u = cx + side*dx*((j+.5)/round(dx/.15)-.5)
                w.rod(rng.choice(tiles),(u,y-.362,z+.094),(u,y+.146,z+.188),.059,8)
            a = cx+side*dx*.37
            w.beam(edge,(a,y,z+.187),(a+side*.437,y,z+.227),.095,.245)
            w.beam(edge,(a+side*.388,y,z+.209),(a+side*.617,y,z+.321),.079,.211)
            w.box(basalt,(cx+side*(dx/2-.054),y-.173,z-.28),(.091,.16,.462),.006)
            w.box(stone,(cx+side*(dx/2-.054),y-.214,z-.399),(.188,.109,.148),.025)


def neighbours():
    w.face(0)
    gable(-7.74,10.06,7.5,7.14,3)
    gable(6.13,12.21,5.68,6.96,2)
    w.face(pi/2)
    gable(1.26,10.31,8.06,6.57,3)
    w.face(pi)
    gable(7.44,10.45,6.1,6.4,3)
    w.face(-pi/2)
    gable(-5.06,10.56,8.35,7.49,3)
    for x in [-.83,-.035,.69,4.4,5.1]:
        bamboo(x,8.76,rand(3.6,6.32))


def compound():
    # Main house. Two of the bays lit, others dark behind closed shutters.
    porch(4.84)
    posts([-5.06,-1.68,1.68,5.06],5.118,2.866)
    for x,mode in [(-4.16,'lit'),(0,'shut'),(4.16,'low')]:
        bay(x,4.92 if x else 3.39,mode)
    lantern(-1.93,4.835,2.362)
    for x,h in [(-4.07,.419),(-4.62,.59),(.95,.328),(4.217,.34)]:
        pot(x,4.914,.221,h)
    mossy_edge(4.57,-5,-3.84)
    mossy_edge(4.57,3.4,5)
    w.face(pi/2)
    wall(5.19)
    for x in (-4.4,-3,-2.3,1.91,3.16,4.02):
        bamboo(x,4.71,rand(2.73,4.63))
    mossy_edge(4.89,-4.85,4.85)
    for x in (-6,-3,0,2,4.8):
        bamboo(x,6.12,6.45)
    w.face(pi)
    porch(4.86)
    posts([-5.01,-2.1,1.25,4.82],5.12,2.866)
    bay(-3.97,3.74,'wall')
    bay(-.431,3.33,'door')
    bay(3.657,4.812,'wall')
    lantern(1.62,4.83,2.314,.87)
    bamboo(-3.7,4.14,2.76)
    for x,h in [(-3.24,.38),(-3.9,.26),(2.65,.54),(3.44,.32)]:
        pot(x,4.69,.221,h)
    mossy_edge(4.59,-4.89,-2.48)
    mossy_edge(4.59,1.78,4.89)
    w.face(-pi/2)
    wall(5.38,True)
    mossy_edge(5.03,-4.72,-.63)
    mossy_edge(5.03,1.65,4.6)
    for x in [-3.73,-3.24,2.46,3.79]:
        bamboo(x,4.96,rand(2.24,4.19))
    w.box(lime,(0,9.36,2.21),(12,.34,4.64))
    w.box(stone,(0,7.92,-.046),(14,5.6,.081))
    for x in [-3.8,-1.44,-.41,.92,2.1,3.6]:
        bamboo(x,rand(6,8.84),rand(3.48,6.79))
    pot(-.2,6.97,.0,.632)
    pot(-1.,6.58,.0,.32)
    lamp('Last sunlight','AREA',w.point((-.3,7.54,4.21)),174,(.867,.883,.92),2.7,w.point((.4,8.64,1.65)))
    w.box(basalt,(0,0,-.085),(12,12,.16),.009)
    w.face(0)
    blind(-4.65,5.257,2.772,1.72,1.481)
    blind(-2.739,5.251,2.772,1.88,.369)
    blind(2.596,5.241,2.772,1.599,.648)
    blind(4.241,5.24,2.772,1.61,.578)
    neighbours()
    w.finish()


def evening():
    n = Nodes()
    ray = n.node('ShaderNodeTexCoord').outputs['Generated']
    z = n.component(ray)
    # A belt of warm light under stratified clouds, blue overhead. Project
    # onto two cloud layers instead of stretching noise towards the zenith.
    warm = n.blend(n.ramp(n.component(ray,'Y'),.85,-.53),(.342,.237,.212),(1.65,.735,.324))
    dusk = n.blend(n.ramp(z,.41,.89),(.274,.298,.461),(.069,.134,.236))
    hue = n.blend(n.ramp(z,.293,.618),warm,dusk)
    h = n.calc('MAXIMUM',z,.034)
    flat = n.vector('DIVIDE',ray,n.vector('MULTIPLY',(1,1,1),h))
    front = n.noise(n.vector('MULTIPLY',flat,(1,3.46,.1)),.69,7,.596,.249)
    wisps = n.noise(n.vector('MULTIPLY',flat,(1,5,.1)),1.56,6,.68,.213)
    billows = n.calc('MULTIPLY_ADD',front,.789,n.calc('MULTIPLY',wisps,.211))
    bank = n.blend(n.ramp(z,.219,.563),(.299,.177,.172),(.084,.118,.212))
    hue = n.blend(n.ramp(billows,.353,.645),hue,bank)
    fill = n.blend(n.node('ShaderNodeLightPath').outputs['Is Camera Ray'],(.089,.115,.198),hue)
    sky = n.node('ShaderNodeBackground')
    n.set(sky, 'Color',fill)
    n.surface(sky.outputs[0])
    # Skylight, the little patch of a warm sky in the west, and the light
    # exerted by the other side of the mouth. It has no visible lamp mesh.
    lamp('After rain','AREA',(-3.8,-2.21,7.1),225,(1,.647,.397),5.2,(1.26,4.9,.73))
    lamp('Reflected snow','POINT',(0,0,1.33),479,(.695,.824,1),.93)


compound()
evening()
scene.view_settings.exposure = -.12
render('garden', 6144, 22, -.32, pi/2, 1.33)
