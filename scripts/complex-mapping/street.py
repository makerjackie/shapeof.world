"""A canal at dusk. Run from the repository root with Blender in background mode."""
import os
import sys
from pathlib import Path
from math import sin, cos, pi, tau, atan2

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from atelier import (
    Matrix, batch, beam, box, face, finish, ink, lamp, lathe, line, nodes_for, oval,
    pick, rand, render, rng, scene, setup, tube, v, linear,
)

side = int(os.getenv('PLATE', 4380))
eye = 3.42
distance = 14
setup((0, -distance, eye), (0, 0, eye), side, side, samples=int(os.getenv('PROOFS', 5)), ambient=.54)
scene.view_settings.view_transform = 'Standard'
scene.cycles.max_bounces = 2
scene.cycles.diffuse_bounces = 0
scene.cycles.filter_width = 1.1
lamp('Evening sunlight', 'SUN', (-10, -6, 11), (0, 0, 0), 3.2, 'fff1da', .085)
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = linear('f6f2ef')

# Four inks. The pale areas are deliberately left as warm paper.
key, soot, navy, river, jade, mist = '111f2a', '182936', '263e4c', '405e69', '6f8f94', 'adc0b9'
ivory, milk, straw, wheat = 'fff2cd', 'fff8e2!', 'f1d49e', 'dcac69'
rust, red, fire, orange = '912c1b', 'ce3720', 'f45324!', 'ff993b!'
lilac, gray, silver = '59727f', '859a9a', 'c6c7b4'
bark, light_bark = '473732', '8a5b3e'
panels = (key, navy, soot, soot, river, lilac)
roof_tiles = [key, soot, navy, soot, navy, navy, river]
tile_lights = [jade, gray, lilac, river, lilac, gray]
ashlars = [silver, 'b5bcaf', 'c1bca8', 'e1d1ad', 'e3d9b9', mist]
wood = (key, bark, soot, soot, light_bark, wheat)


def flat(points, y, color):
    face([(x, y, z) for x, z in points], color)


def ridge(x0, x1, y, z, rise, r, color):
    def arc(x):
        return rise * abs((x-x0)/(x1-x0)*2-1) ** 5
    samples = [x0 + i*(x1-x0)/32 for i in range(33)]
    line([(x,y,z+arc(x)) for x in samples],r,color,8)


def roof(x0, x1, y, z, depth, h, rise, rows=8, hip=True):
    """Front or back slope with lifted corners, cap tiles, bargeboards and eave ends."""
    front = 1 if depth > 0 else -1
    count = max(9, round((x1-x0)/.175))
    step = (x1-x0) / count
    def pt(s, t, lift=0):
        x = x0 + s*step
        corner = abs(2*s/count-1)
        inset = (.12 if hip else .012) * (x1-x0) * t
        x += (1-2*s/count)*inset
        return (x, y + depth*t, z + h*(.45*t + .55*t*t)
                + rise*corner**5*(1-.57*t) + lift)
    for i in range(count):
        # Lacquered dark underside, then the staggered rows of pan tiles.
        box(pt(i+.5,.0,-.115), (step*1.03,.085,.144), key)
        tube(pt(i+.5,.0,-.126), pt(i+.5,.93,-.16), .058, pick([soot,key,bark]), 7)
        for j in range(rows):
            lo, hi = j/rows,(j+1)/rows
            offset = rand(-.005,.005)
            p,q,r,s = pt(i,lo,offset),pt(i+1,lo,offset),pt(i+1,hi,-.012),pt(i,hi,-.012)
            face((p,q,r,s) if front==1 else (s,r,q,p),pick(roof_tiles))
            face([p,q,pt(i+1,lo,offset-.032),pt(i,lo,offset-.032)], key)
            face([p,q,pt(i+1,lo+.012,offset),pt(i,lo+.012,offset)],pick(tile_lights))
            # Rounded seams and broken highlights running to the ridge.
            a,b = pt(i,lo,.011),pt(i,hi,.005)
            tube(a,b,.030,pick([navy,navy,soot,river]),6)
            face([pt(i-.18,lo,.015),pt(i-.1,lo,.042),pt(i-.1,hi,.037),pt(i-.18,hi,.012)],pick(tile_lights))
        if front==1:
            tube(pt(i,0,.01), pt(i,-.021,.01), .063, key,10)
            tube(pt(i,-.023,.012), pt(i,-.026,.012), .042, pick(tile_lights), 9)
            tube(pt(i,-.027,.012), pt(i,-.029,.012), .029, soot,8)
            tube(pt(i+.5,.025,-.132), pt(i+.5,-.016,-.132), .034, wheat, 7)
    for off,w,m in [(-.188,.049,soot),(-.22,.016,wheat),(-.24,.012,key)]:
        ridge(x0,x1,y+.052*front,z+off,rise,w,m)
    for s,d in ((0,-.03),(count,.03)):
        for lift,w,m in [(0,.088,key),(.064,.052,river),(.118,.014,silver)]:
            line([pt(s,t/12,lift) for t in range(13)],w,m)
        a = v(pt(s,0,.035))
        spiral = [a+v((d*i,-.006*i,.003*i*i)) for i in range(10)]
        for j in range(9):
            tube(spiral[j],spiral[j+1], .11-.011*j, key, 7, .1-.011*j)
    a,b = pt(0,1),pt(count,1)
    ridge(a[0],b[0],a[1],z+h+.06,rise*.43,.09,key)
    ridge(a[0],b[0],a[1],z+h+.155,rise*.43,.023,gray)


def pier(x, y, z0, z1, width=.16):
    box((x,y,(z0+z1)/2), (width,width,z1-z0), wood)
    box((x-width*.28,y-width*.51,(z0+z1)/2),(.019,.012,z1-z0),light_bark)
    for h, w, mat in [(.08,1.35,navy),(.18,1.25,gray),(.22,1.1,soot)]:
        box((x,y,z0+h),(width*w,width*w,.075),mat)
    for i in range(3):
        box((x,y,z1-i*.112-.05),(width*(3.6-.98*i),width*(2.5-.67*i),.106),wood)


def lattice(x, y, z, w, h, glow, cols=5, ornate=True):
    """Mortise frame, geometric transom, narrow side lights and a carved apron."""
    box((x,y,z), (w,.092,h), soot)
    box((x,y-.055,z), (w-.095,.04,h-.13), glow)
    if glow in [ivory,straw,wheat,orange]:
        for j in range(5):
            level = z - h*.432 + j*h*.17
            box((x,y-.078,level),(w-.118,.01,.009),wheat)
    for i in range(cols+1):
        xpos = x + (i/cols-.5)*(w-.11)
        box((xpos,y-.107,z), (.032 if i in [0,cols] else .022,.085,h-.08), bark if i%2 else soot)
    for row in [-.46,-.285,.236,.46]:
        box((x,y-.11,z+h*row),(w-.06,.092,.036),key)
    if ornate:
        for i in range(cols):
            xp = x + ((i+.5)/cols-.5)*(w-.11)
            for o,k in [(.347,.08),(-.375,.067)]:
                strip = [(xp+dx*(w-.11)/cols,y-.139,z+(o+dz*k)*h)
                         for dx,dz in [(0,-1),(-.5,0),(0,1),(.5,0),(0,-1)]]
                line(strip,.015,soot,4)
        for side in [-1,1]:
            box((x+side*(w/2-.027),y-.108,z),(.052,.11,h),wood)
    box((x, y-.12, z-h/2), (w+.075,.186,.074), wood)


def lantern(x,y,z,r,drop=.65):
    """Silk, bent bamboo ribs, brass caps, and the tassel under each lamp."""
    tube((x,y,z+r),(x,y,z+r+drop),r*.033,key)
    profile = [(-1.31,.38),(-1.19,.61),(-1,.79),(-.75,.9),(-.48,.972),
               (0,1),(.48,.972),(.75,.9),(1,.79),(1.19,.61),(1.31,.38)]
    lathe((x,y,z),(0,0,1),[(r*a,r*b) for a,b in profile],
          [rust,red,fire,fire,'ff682b!','ff692a!',fire,fire,red,rust],28)
    for j in range(17):
        a=pi + pi*j/16
        pts=[(x+(b+.01)*r*cos(a),y+(b+.01)*r*sin(a),z+h*r) for h,b in profile]
        line(pts,r*(.013 if j%2 else .021),pick([red,rust,red]),4)
    for s in [-1,1]:
        for off,h,w,c in [(1.18,.06,.635,straw),(1.325,.21,.5,soot),(1.418,.029,.53,wheat)]:
            tube((x,y,z+s*r*(off-h*.5)),(x,y,z+s*r*(off+h*.5)),r*w,c,20)
    for j in range(7):
        x0=x+rand(-r*.09,r*.09)
        tube((x0,y,z-1.37*r),(x0-.09*r,y,z-r*rand(2.05,2.48)),.014*r,pick([red,rust,fire]),4,.032*r)
    oval((x,y,z-1.59*r),(.12*r,.13*r,.16*r),orange,10,5)


def hung_print():
    # Camera is level. At y=0 exactly 12 units span the image, so this radius-1
    # aperture is concentric and precisely one sixth of the outer image.
    for x in [-.78,.78]:
        tube((x,.025,eye+.69),(0,.023,eye+1.51),.012,bark)
    tube((0,.03,eye+1.51),(0,-.045,eye+1.51),.046,soot)
    for r,y,m in [(1.134,.056,key),(1.107,.038,wheat),(1.098,.029,bark),
                  (1.075,.015,soot),(1.054,.005,ivory),(1.022,.002,key),(1,0,ivory)]:
        tube((0,y+.003,eye),(0,y,eye),r,m,192)
    for i in range(72):
        theta=i*tau/72
        x,z=1.087*cos(theta),eye+1.087*sin(theta)
        tube((x,.006,z),(x,-.002,z),.01,wheat,6)


def shop():
    # Back wall and the warm alcove on which the smaller print hangs.
    box((.85,1.7,3.17),(5.54,2.36,4.1),navy)
    box((.0,.36,3.58),(2.84,.46,3.65),straw)
    for i in range(18):
        box((rand(-1.22,1.22),.114,rand(2,5.03)),(rand(.026,.13),.016,.008),wheat)
    hung_print()
    for i in range(20):
        box((-1.37+i*.144,.026,1.69),(.141,.11,1.1),pick([bark,navy,soot]))
    for h in [1.31,2.07,2.23,4.94,5.07]:
        box((0,-.014,h),(2.9,.22,.081),wood)
    for x in [-1.415,1.415]:
        pier(x,-.03,1.26,5.1,.103)
    for x in [1.95,2.87]:
        lattice(x,.411,3.63,.915,2.91,ivory if x<2 else wheat,6)
    for x in [1.72,2.59,3.31]:
        box((x,.31,2.03),(.7,.31,1.46),panels)
    for i in range(23):
        box((1.54+.081*i,-.51,1.74),(.078,.18,1.22),pick([soot,navy,bark]))
    for h in [1.33,2.15,2.365]:
        box((2.455,-.62,h),(2.07,.28,.101),wood)
    # A few rolled prints and a pot of brushes below the circular frame.
    box((-.66,-.21,1.82),(1.19,.6,.12),wood)
    for i in range(6):
        tube((-.99,-.15,1.87),(-.98+rand(-.13,.15),-.22,rand(2.26,2.73)),.017,bark,7)
    lathe((-.99,-.215,1.86),(0,0,1),[(0,.12),(.33,.13),(.36,.14),(.371,.12)],navy)
    for i in range(6):
        x,y,z=rand(-.612,-.48),-.35+i%2*.125,1.96+i//2*.124
        tube((x-.23,y,z),(x+.34,y+.04,z),.068,ivory,14)
        tube((x-.269,y,z),(x-.23,y,z),.038,key,12)
    for x in [-1.77,3.4]:
        pier(x,-.77,1.2,5.3,.218)
    box((.784,-.75,5.13),(5.63,.28,.29),wood)
    for x in [-1.38,3.03]:
        beam((x+(-.38 if x<0 else .38),-.82,4.41),(x,-.82,5.19),.085,.086,bark)
    for x in [-1.56,2.99]:
        lantern(x,-1.25,4.17,.346 if x<0 else .397,.66)
    # Upper storey.
    box((.91,.9,6.66),(5.59,3.3,3.56),ivory)
    for i in range(6):
        x=-1.27+i*.881
        lattice(x,-.789,6.7,.878,1.65,pick([wheat,ivory,straw,river]),5)
        box((x,-.93,5.905),(.854,.17,.277),panels)
    for x in [-1.8,-.01,1.72,3.56]:
        pier(x,-1,5.4,7.9,.124)
    roof(-2.364,3.95,-1.87,5.217,1.073,.59,.377,6,False)
    roof(-2.69,4.42,-2.04,7.743,2.92,1.652,.595,12)
    roof(-2.69,4.42,3.8,7.743,-2.92,1.652,.595,10)
    finish('The print shop, two storeys and a round picture')


def quay():
    for row in range(5):
        x=-2.34
        while x < 8.6:
            w=rand(.46,1.28)
            y=rand(-.96,-.89)
            z=.075+row*.224
            box((x+w/2,y,z),(w-.012,1.38,.213),pick([river,navy,lilac,jade]) if row<4 else pick(ashlars))
            for _ in range(3):
                rw=rand(.055,.2)
                box((x+rand(.11,w-.11),y-.695,z+rand(-.078,.078)),(rw,.006,.014),pick([navy,jade,river]))
            x+=w
    for i in range(16):
        box((-2.1+i*.733,-.755,1.133),(.729,1.942,.195),pick(ashlars))
        box((-2.1+i*.733,-1.725,1.196),(.728,.028,.026),milk)
    for i in range(5):
        box((-2.798,-1.115+i*.315,.123+i*.228),(1.21,1.45,.23),pick(ashlars))
        box((-2.798,-1.838+i*.315,.191+i*.228),(1.215,.031,.037),ivory)
    for x in [-3.043,-2.4,.657,3.143,5.06]:
        z=rand(1.34,1.74)
        tube((x,-1.916,-.04),(x,-1.916,z),.092,key,10)
        tube((x,-1.916,z),(x,-1.916,z+.027),.089,light_bark,10)
        for j in range(5):
            h=z-.131-.037*j
            tube((x,-1.916,h),(x,-1.916,h+.032),.105,pick([light_bark,wheat,straw]),10)
    for x0 in [-1.382, .11,2.37,4.22]:
        for i in range(9):
            x=x0+rand(-.22,.22)
            y=rand(-1.64,-1.2)
            end=x+rand(-.28,.28)
            h=rand(.116,.426)
            face([(x-.052,y,1.22),(end,y,h+1.22),(x+.052,y,1.22)],pick([jade,navy,river]))
    finish('Granite landing, worn steps, mooring posts')


def nightfall():
    def back(points, depth, color):
        scale=(depth+distance)/distance
        flat([(x*scale,eye+z*scale) for x,z in points],depth,color)
    # Layered silhouettes, a reserved circle of sunset and fine broken cloud bars.
    top_colors = [('f1a664!',0),('ffd887!',.9),('ffdf9c!',1.3),
                  ('ffe9b4!',1.87),('ffefcb!',2.6),('fdebc6!',3.6),
                  ('f2dfc3!',4.2),('d6d4bd!',4.9),('b1c2bc!',5.7),('8faeb0!',6.42)]
    for i,(color,z) in enumerate(top_colors):
        high=top_colors[i+1][1] if i<len(top_colors)-1 else 10
        back([(-12,-4 if i==0 else z),(12,-4 if i==0 else z),(12,high),(-12,high)],65,color)
    cx,cz=-3.882,2.528
    back([(cx+.842*cos(i*tau/128),cz+.842*sin(i*tau/128)) for i in range(128)],61,'ff6830!')
    for i in range(72):
        x=rand(-7,1)
        z=pick([.8,1.82,2.593,3.61,4.18,5.09])+rand(-.22,.13)
        span,h=rand(.24,1.84),rand(.012,.066)
        back([(x-span,z),(x-.32*span,z+.83*h),(x+span,z+.5*h),(x,z-.28*h)],60-.003*i,
             pick([ivory,'ffe7b4!','fff0cc!','ffddad!']) if z<3.7 else pick([mist,silver,'efe4c4!']))
    for i,(color,z) in enumerate([('c7ac8d!',1.16),('af9984!',.88),('938f81!',.621),('627b79!',.36)]):
        h=z
        for j in range(175):
            x=-8+j*.076
            next_h=.82*h+.18*(z+.29*sin(x*2.5+i)+.24*cos(x*3.42-i))+rand(-.11,.11)
            back([(x,-1),(x+.076,-1),(x+.076,next_h),(x,h)],53-3*i,color)
            h=next_h
    # Swifts.
    for x,z,s in [(-2.86,3.82,.41),(-3.414,3.604,.244),(-3.71,3.67,.169),
                  (-3.812,2.681,.252),(-3.464,2.462,.154),(-4.199,2.609,.134),
                  (-2.882,2.936,.172),(-1.751,4.32,.208),(-2.224,4.61,.277)]:
        slope=rand(-.37,.44)
        shape=[(-1,.62),(-.47,.414),(-.047,.095),(.432,.28),(.894,.2),(.39,.107),
               (.021,-.124),(-.211,-.376),(-.165,-.14),(-.419,-.242),(-.167,-.022),(-.581,.345)]
        back([(x+s*u,z+s*(h+u*slope)) for u,h in shape],38,key)
    finish('Sun, hills and swifts')


def bridge():
    # An arched opening, radial voussoirs and a stair up to the keystone.
    x0,y0,r=-7.995,12.25,2.67
    def span(a, depth=0, delta=0):
        return (x0+(r+delta)*cos(a), y0+depth, .16+(r+delta)*sin(a))
    def crest(x):
        return 1.27+2.784*(1-(abs(x-x0)/7.36)**1.44)
    for i in range(42):
        a,b=pi*i/42,pi*(i+1)/42
        l,h=span(a),span(b)
        face([h, l, (l[0],y0,crest(l[0])), (h[0],y0,crest(h[0]))],pick([gray,ashlars[1],mist]))
        face([l,h,span(b,2.5),span(a,2.5)],navy)
        face([span(b,-.08),span(a,-.08),span(a,-.08,.421),span(b,-.08,.421)],pick(ashlars))
        tube(span(a,-.1),span(a,-.1,.41),.022,navy,4)
        for radius,ink_color in [(.42,river),(0,soot)]:
            tube(span(a,-.126,radius),span(b,-.126,radius),.041,ink_color,6)
    for s in [-1,1]:
        for i in range(25):
            a=x0+s*.294*i
            b=a+s*.296
            if i>=10:
                h=crest(a)-.1
                box(((a+b)/2,y0+1.1,h*.5),(.302,2.2,h),pick([gray,mist,silver]))
            box(((a+b)/2,y0+1.11,crest(a)),(.306,2.58,.19),ashlars[i%6])
            if i%3==0:
                tube((a,y0-.23,crest(a)-.22),(a,y0-.23,crest(a)+.844),.084,river,8)
                oval((a,y0-.23,crest(a)+.889),(.121,.126,.117),navy,9,5)
            for h,w in [(0,.07),(.37,.044),(.665,.074)]:
                tube((a,y0-.25,crest(a)+h),(b,y0-.25,crest(b)+h),w,navy,7)
    finish('Humpback bridge')


def town():
    # Roofs on the far bank recede into the hills.
    for i in range(8):
        x=-19.6+3.32*i
        h=rand(3.09,5.7)
        y=rand(21,26)
        box((x,y+1.5,h*.5),(3.341,3,h),pick([silver,ivory,mist]))
        roof(x-2,x+2,y-.62,h,2.418,1.115,.276,5)
        for j in [-1, 0, 1]:
            lattice(x+j*.888,y-.13,h-.89,.682,1.39,pick([river,soot,wheat]),2,False)
    # Pagoda on a ridge.
    x,y=-9.335,29
    z=4.718
    for i in range(5):
        w=2.411-.285*i
        box((x,y,z), (w*.632,w*.68,1.25),navy)
        for k in [-1,0,1]:
            box((x+k*w*.222,y-w*.348,z),(.134,.129,.562),wheat)
        roof(x-w*.69,x+w*.69,y-w*.506,z+.415,w*.5,.54,.272,3)
        z+=1.187-.064*i
    tube((x,y,z),(x,y,z+1.54),.146,navy,10,.026)
    for i in range(4):
        oval((x,y,z+.904-i*.2),(.096+.042*i,)*2+(.066,),navy,12,5)
    # A narrow run of shopfronts down the left bank.
    for j,(x,y,w,h) in enumerate([(-11.058,7.79,3.4,6.714),(-4.212,9.66,1.831,5.48),
                                  (-3.216,4.943,1.846,5.645),
                                  (5.38,.13,3.46,6.714)]):
        box((x,y+1.344,h*.5+.39), (w,2.688,h-.78),ivory)
        box((x,y+1.22,.394),(w+.346,3.466,.93),river)
        for k in [-1,0,1]:
            lattice(x+.279*w*k,y-.096,h-1.075,w*.254,1.534,pick([river,straw,soot]),3,False)
            lattice(x+.279*w*k,y-.123,2.32,w*.278,2.087,pick([navy,straw,river,wheat]),4,False)
        for k in [-1,1]:
            pier(x+k*(w/2-.05),y-.346,.864,h)
        for off in [.33,.655,.686]:
            box((x,y-.013,h*off),(w+.203,.279,.087),panels)
        roof(x-w*.62,x+w*.62,y-.742,h,1.98,.855,.314,7,False)
        roof(x-w*.589,x+w*.589,y-.861,3.354,.815,.591,.221,5,False)
        lantern(x-w*.362,y-.633,2.645,.212,.644)
    finish('Tile roofs and white walls on the far bank')


def water():
    water_mat,node,link = nodes_for('Reflected indigo')
    glossy=node('ShaderNodeBsdfAnisotropic')
    glossy.inputs['Color'].default_value=(.47,.55,.56,1)
    glossy.inputs['Roughness'].default_value=.003
    tint=node('ShaderNodeEmission')
    tint.inputs[0].default_value=linear('223947')
    add=node('ShaderNodeAddShader')
    link(glossy.outputs[0],add.inputs[0])
    link(tint.outputs[0],add.inputs[1])
    link(add.outputs[0],node('ShaderNodeOutputMaterial').inputs[0])
    # Ripples in perspective. Short irregular cuts break up the reflected buildings.
    last=None
    for j in range(315):
        y=-7.29+.0175*j+.00026*j*j
        z=.0024*sin(y*9)+.0021*cos(y*24)+rand(-.002,.002)
        row=[(x*.514,y,z+.003*sin(x*.98+j*.33)+rand(-.0016,.0016)) for x in range(-28,29)]
        if last:
            for k in range(len(row)-1):
                face([last[k],last[k+1],row[k+1],row[k]],water_mat)
        last=row
    for i in range(1140):
        x,y=rand(-7,8),rand(-6.41,12.5)
        z=rand(.011,.03)
        length=rand(.07,.56)
        mat=pick([river,jade,mist,silver,navy,navy,soot,river])
        if abs(x/(y+14)*14+3.9)<rand(.62,1.65):
            mat=pick([straw,milk,ivory,orange,silver,jade])
        if min(abs(x-3.18),abs(x+1.65))<rand(.13,.42) and y<0:
            mat=pick([red,fire,orange,ivory])
        face([(x-length,y,z),(x-.17*length,y-.024,z),(x+.6*length,y,z),(x,y+rand(.022,.063),z)],mat)
    finish('Canal and glints of light')


def child():
    """Left-facing profile, chin just above a folded sleeve on the open sill."""
    skin, shade, blush, hair = 'ffd39b', 'c47147', 'ec905e','111c29'
    # Open window: low shutters behind, elbow over the sill.
    box((2.194,-.762,2.396),(1.995,.55,.102),wood)
    box((2.194,-1.041,2.434),(2.041,.011,.016),straw)
    tube((2.07,-.534,2.737),(1.925,-.588,2.974),.127,shade,18,.157)
    oval((2.23,-.39,2.55),(.477,.301,.423),river,24,16,Matrix.Rotation(.65,3,'Y'))
    oval((2.177,-.548,2.731),(.349,.303,.251),navy,24,11)
    for c,t,r in [(ivory,.802,.194),(red,.765,.189),(jade,.711,.2)]:
        tube((2.015,-.549,2.819+t*.12),(2.076,-.563,2.789+t*.12),r,c,24)
    # The near arm bends back to the cheek, so both hands remain visible.
    for y,dx in [(-.768,-.036),(-.966,.095)]:
        oval((2.079+dx,y,2.586),(.384,.134,.157),navy,24,13)
        oval((2.266+dx,y+.111,2.692),(.186,.196,.247),navy,18,12,Matrix.Rotation(-.395,3,'Y'))
        tube((1.755+dx,y,2.593),(2.219+dx,y,2.575),.147,river,20,.164)
        for k,m in enumerate([ivory,fire,ivory,navy,jade]):
            x=1.709+k*.028+dx
            tube((x,y,2.593),(x+.028,y,2.593),.153,m,24)
        oval((1.55+dx,y-.031,2.598),(.221,.099,.072),skin,20,10)
        for j in range(4):
            start=(1.466+dx,y-.045-j*.02,2.612-j*.027)
            tube(start,(1.287+dx+.023*j,y-.049-j*.02,2.593-j*.027),.019,skin,9,.013)
        for j in range(7):
            x=1.905+.054*j+dx
            z=2.548+.065*(j%2)
            face([(x-.017,y-.175,z),(x,y-.176,z+.021),(x+.017,y-.175,z),(x,y-.176,z-.021)],silver)
    # Silhouette sections of a child's face. The profile faces slightly upwards.
    batch.transform=Matrix.Translation((1.835,-.675,3.086)) @ Matrix.Rotation(.158,4,'Y')
    profile=[(-.337,-.167,-.075,.067),(-.327,-.227,.036,.11),(-.297,-.249,.151,.172),
             (-.224,-.258,.217,.208),(-.201,-.28,.227,.23),(-.165,-.259,.27,.244),
             (-.121,-.293,.287,.268),(-.061,-.279,.308,.28),(.01,-.266,.321,.285),
             (.063,-.277,.332,.281),(.179,-.276,.298,.25),(.226,-.214,.28,.232),
             (.294,-.112,.205,.172),(.342,-.023,.114,.084)]
    def section(z,x0,x1,w):
        return [((x1+x0)/2+(x1-x0)/2*cos(i*tau/32),w*sin(i*tau/32),z) for i in range(32)]
    rows=[section(*p) for p in profile]
    for j,(a,b) in enumerate(zip(rows, rows[1:])):
        for i in range(32):
            face((a[i-1],a[i],b[i],b[i-1]),skin if i<24 else shade,True)
    # Nose, lips, upward glance, fringe and ear.
    oval((-.273,-.024,-.067),(.054,.063,.036),skin,16,9)
    oval((-.268,-.049,-.192),(.02,.067,.016),rust,15,8)
    oval((-.219,-.153,-.016),(.027,.016,.039),key,17,10)
    oval((-.232,-.17,.008),(.008,.006,.011),milk,8,5)
    line([(-.262,-.121,.023),(-.228,-.176,.021),(-.185,-.199,-.003)],.009,key,6)
    line([(-.236,-.143,.071),(-.197,-.189,.083),(-.162,-.222,.075)],.011,bark)
    oval((-.158,-.22,-.115),(.042,.018,.023),blush,12,7)
    oval((.062,.022,.116),(.346,.339,.312),hair,36,22)
    oval((.228,-.004,-.005),(.244,.322,.317),hair,30,20)
    for i in range(6):
        x=-.312+.03*i
        tube((-.115,-.06-i*.041,.327),(x,-.031-i*.042,rand(.047,.136)),.092,hair,9,.002)
    oval((.085,-.303,-.021),(.073,.041,.086),skin,17,12)
    oval((.105,-.338,-.027),(.034,.011,.053),blush)
    tube((.017,-.303,.182),(-.005,-.299,-.098),.031,hair,8,.004)
    oval((.289,.054,.323),(.077,.164,.19),fire,20,12,Matrix.Rotation(-.863,3,'Y'))
    oval((.357,.045,.428),(.183,.178,.15),hair,23,13)
    for i in range(4):
        line([(u,-.271-.014*i,h+.033*i) for u,h in
              [(-.153,.164),(-.064,.227),(.056,.263),(.127,.275)]],.005,navy)
    # A silk bow on the little topknot.
    oval((.264,-.189,.308),(.048,.064,.052),fire,16,10)
    for s in [-1,1]:
        oval((.288+.087*s,-.171,.307+.038*s),(.108,.022,.047),red,14,9,Matrix.Rotation(-.49,3,'Y'))
        line([(.271,-.21,.304),(.347+s*.052,-.231,.178),(.483+s*.068,-.21,.044),(.509+s*.06,-.14,-.082)],.017,fire if s>0 else red,6)
    finish('At the open window')


def cat(x,y,z):
    # A seated white cat with a dark saddle and a hooked tail.
    batch.transform = batch.transform @ Matrix.Translation((x,y,z))
    oval((.02,0,.266),(.205,.164,.274),milk,18,13)
    oval((-.052,-.064,.423),(.141,.112,.206),ivory,15,10)
    oval((.096,-.089,.224),(.164,.103,.211),soot,17,13)
    oval((-.056,0,.624),(.18,.16,.154),ivory,20,12)
    for s in [-1,1]:
        tube((-.08+.103*s,0,.715),(-.056+.16*s,.011,.865),.085,ivory if s>0 else soot,9,.007)
        tube((-.046+s*.057,-.105,.339),(-.111+s*.051,-.123,.048),.054,ivory,9,.038)
        oval((-.134+s*.052,-.115,.033),(.069,.074,.04),milk,13,8)
        oval((-.136+s*.049,-.153,.646),(.018,.013,.027),key,10,7)
    oval((-.167,-.149,.597),(.02,.018,.013),rust)
    tube((-.054,0,.482),(-.054,0,.535),.128,red,14)
    oval((-.109,-.14,.467),(.028,)*3,wheat)
    for dz in [-.028,.017]:
        tube((-.153,-.148,.585),(-.379,-.19,.566+dz),.009,ivory,5,.002)
    pts=[(.131,-.135,.122),(.267,-.19,.073),(.371,-.225,.073),(.484,-.255,.08),(.546,-.283,.154),(.515,-.292,.231)]
    line(pts,.046,soot,7)
    for p in pts[1:]:
        oval(p,(.048,.047,.048),soot,11,7)


def boat():
    # Oak hull with fine, raised ends. The covered sections slide over one another.
    pos=Matrix.Translation((-.904,-3.728,0)) @ Matrix.Rotation(-.137,4,'Z')
    batch.transform = pos
    def hull(t, s, h):
        return (2.612*t*(1-.115*(1-h)), s*(.72-.61*abs(t)**2.418)*(.57+.43*h),
                .594*h-.063+.325*abs(t)**3.87)
    for sign in [-1,1]:
        for i in range(72):
            a,b=i/36-1,(i+1)/36-1
            for j,(low,high,mat) in enumerate([(0,.26,soot),(.26,.316,red),(.316,.619,navy),(.619,.694,bark),
                                                (.694,.932,key),(.932,1,light_bark)]):
                face([hull(a,sign,low),hull(b,sign,low),hull(b,sign,high),hull(a,sign,high)],mat)
                if j in [2,4]:
                    tube(hull(a,sign,high),hull(b,sign,high),.009,river,5)
            tube(hull(a,sign,1),hull(b,sign,1),.035,wheat,7)
            face([hull(a,sign,.91),hull(b,sign,.91),hull(b,0,.91),hull(a,0,.91)],
                 [light_bark,bark,bark,navy][i%4])
        for end in [-1,1]:
            a=hull(end,sign,1)
            tube(a,(end*2.691,0,1.01),.045,key,9)
    # Woven mat over bamboo ribs. Open end is angled towards the viewer.
    def canopy(x,t,s=1):
        return (x, -.666*s*cos(t),.536+1.082*s*sin(t))
    for j,(a,b,scale) in enumerate([(-.864,-.16,.994),(-.2,.61,1.024),(.571,1.381,1.054)]):
        for i in range(28):
            lo,hi=pi*i/28,pi*(i+1)/28
            m=pick([soot,soot,navy,key]) if j!=1 else pick([navy,river,navy])
            face([canopy(a,lo,scale),canopy(b,lo,scale),canopy(b,hi,scale),canopy(a,hi,scale)],m)
            tube(canopy(a,hi,scale),canopy(b,hi,scale),.0068,river if i%3 else lilac,4)
        for k in range(5):
            xp=a+.023+.153*k
            for i in range(20):
                r=scale+.006
                tube(canopy(xp,pi*i/20,r),canopy(xp,pi*(i+1)/20,r),.008,soot,4)
        for x0,w,m in [(a,.043,key),(a+.056,.018,wheat),(b,.039,key),(b-.045,.012,straw)]:
            line([canopy(x0,t*pi/26,scale+.026) for t in range(27)],w,m,6)
    for sign in [-1,1]:
        for i in range(4):
            y=sign*.711
            x=-.828+i*.708
            beam((x,y,.517),(x,y,.742),.076,.064,bark)
            for j in range(4):
                tube((x,y,.715-j*.058),(x,y,.74-j*.058),.047,wheat,7)
    # Lantern hook, scull and mooring line.
    tube((1.854,.189,.518),(1.854,.189,1.737),.036,key,9)
    beam((1.735,.189,1.668),(2.436,.189,1.754),.042,.059,bark)
    lantern(2.247,.189,1.212,.216,.34)
    beam((1.454,-.55,.889),(3.818,-1.018,.017),.065,.066,light_bark)
    beam((3.154,-.891,.261),(3.875,-1.02,.013),.12,.085,bark)
    tube((-2.041,-.021,.477),(-2.044,-.021,.897),.05,bark,7)
    cat(-1.809,-.254,.545)
    batch.transform=Matrix.Identity(4)
    a=pos @ v((-2.044,-.021,.847))
    b=v((-3.043,-1.91,1.207))
    line([a.lerp(b,t/22)+v((0,0,-.389*sin(t*pi/22))) for t in range(23)],.021,bark)
    finish('Black-awning boat and cat')


def willow():
    """Backlit willow, each lanceolate leaf tapered on a curving twig."""
    for strand in range(35):
        x=rand(-6.2,-2.32)
        y=rand(-4.8,-1.5)
        z=rand(9.61,10.68)
        scale=(y+14)/14
        end=4.195+.606*sin(x*4.171)+rand(-.43,.64)
        if x<-5.22: end-=2.34
        elif x>-3.44: end+=.53
        def where(t):
            return v(((x+.312*t+.087*sin(strand+t*5))*scale, y+.24*t, eye+(z-eye-(z-eye-end)*t)*scale))
        n=29
        color=pick([key,navy,navy,river,river,soot])
        last=where(0)
        for j in range(1,n+1):
            p=where(j/n)
            if p.z < last.z:
                tube(last,p,.006,navy,4)
            last=p
            if rand(0,1)<.192:
                continue
            s=1 if j%2 else -1
            a=rand(.37,.98)*s+.241
            l=rand(.112,.292)*scale*1.29
            tip=p+v((l*sin(a),.013,-l*cos(a)))
            mid=p.lerp(tip,.426)+v((.04*s,0,.004))
            w=rand(.019,.041)*scale
            face((p,mid+v((w,0,w*.414)),tip,mid-v((w*.624,0,w*.291))),pick([color,color,navy,river]))
    finish('Trailing willow leaves')


def clothesline():
    # A lazy catenary on the top floor. Clothes are folded over the cord at the waist.
    def p(t):
        return v((-.612+4.649*t, -1.48-.144*sin(pi*t),7.36-.199*t-.321*sin(pi*t)))
    line([p(i/46) for i in range(47)],.016,bark,6)
    for i,(t,w,h,col,edge) in enumerate([(.106,.522,.977,ivory,'d8c598'),(.256,.353,.672,red,rust),
          (.449,.784,1.214,jade,river),(.671,.691,1.124,ivory,straw),(.868,.386,.812,navy,soot)]):
        def cloth(u,b):
            x,y,z=p(t+u*w/4.649)
            x += (b*.186+b*b*.086*sin(i*2.146+u*2.1))*h
            y += b*(.119*sin(t*11+u*2.0)-.06)+.04*cos(19*u+1.3*b)-.032
            z += -.987*b*h+.032*b*sin(14*u+b*.869)
            return x,y,z
        for k in range(12):
            a,b=k/12-.5,(k+1)/12-.5
            for j in range(9):
                t0,t1=j/9,(j+1)/9
                if i==2 and j>=4 and k in [5,6]:
                    continue
                m=col if k not in [1,5,9] else edge
                face([cloth(a,t0),cloth(b,t0),cloth(b,t1),cloth(a,t1)],m)
            for off in [.913,.977]:
                tube(cloth(a,off),cloth(b,off),.0065,edge,4)
        if i==3:
            for s in [-1,1]:
                face([cloth(.43*s,0),cloth(.807*s,.066),cloth(.883*s,.391),cloth(.439*s,.337)],col)
            for j in range(3):
                tube(cloth(-.07,.086*j+.12),cloth(.097,.086*j+.12),.014,bark,5)
        for u in [-.413,.406]:
            q=v(cloth(u,0))
            beam(q+v((-.008,-.041,-.117)),q+v((-.021,-.054,.075)),.035,.036,light_bark)
    finish('Linen drying in the breeze')


def sealboard():
    # Carved traditional 畫. All strokes are drawn here, no font or sign texture.
    x,y,z=-2.227,-1.357,3.735
    box((x,y,z),(.451,.092,.922),soot)
    for s in [-1,1]:
        box((x+.203*s,y-.054,z),(.012,.018,.892),wheat)
        box((x,y-.052,z+s*.433),(.409,.021,.015),wheat)
    def stroke(a,b,weight=.014):
        def point(q):
            return (x+q[0]*.17,y-.063,z+q[1]*.346)
        tube(point(a),point(b),weight,ivory,5,.72*weight)
    for h in [.764,.487,.203,-.037]:
        w=.74 if h>0 else .965
        stroke((-w,h-.032),(w,h+.029))
    stroke((.69,.795),(.62,.143))
    stroke((0,.954),(-.087,-.02),.022)
    stroke((-.96,.444),(.947,.525))
    for h in [-.21,-.441,-.658]:
        stroke((-.635,h-.012),(.706,h+.027))
    for s in [-.669,-.016,.695]:
        stroke((s,-.188),(s*.91,-.707),.017)
    stroke((-.976,-.881),(.982,-.798))
    for d in [-.13,.13]:
        tube((x+d,y,z+.46),(x+d,y,4.754),.012,key)
    beam((x-.317,y,4.741),(-1.674,y,4.741),.059,.066,bark)
    finish('Hand-cut shop sign')


def smaller_things():
    # Floating scull visible under the arch. The bank recedes behind it.
    x,y=-10.46,19.414
    flat([(x-1.69,.45),(x+.964,.425),(x+1.559,.614),(x+.843,.062),(x-1.465,.062)],y,navy)
    flat([(x-1.25,.432),(x-.913,.958),(x+.097,1.026),(x+.396,.452)],y-.015,river)
    for k in range(5):
        box((x-k*.156,y-.031,.71),(.026,.01,.481),navy)
    tube((x+.633,y,0),(x+.633,y,1.624),.03,navy,5)
    lantern(x+.935,y-.024,.86,.161,.44)
    for j in range(30):
        x0,y0,h=rand(-13,-8),rand(16.61,19.19),rand(.35,1.13)
        if x0>-12.454 and x0<-9.23: continue
        box((x0,y0,h*.5),(.237,.345,h),pick([river,gray,navy]))
    # Earthenware and chrysanthemums. Let thin sprays break the long straight sill.
    for x,y,z,r in [(3.74,-1.02,1.252,.28),(4.401,-.904,1.252,.232),(-1.348,-1.443,1.249,.133),
                    (.826,-.212,1.249,.207),(-.26,-1.143,5.636,.199)]:
        lathe((x,y,z),(0,0,1),[(0,.63*r),(.17*r,.66*r),(.941*r,.982*r),(1.23*r,.81*r),
                                 (1.44*r,.66*r),(1.63*r,.794*r),(1.688*r,.81*r)],
              [soot,navy,river,navy,ivory,river],20)
        for j in range(14):
            base=v((x+rand(-.38,.38)*r,y,z+1.55*r))
            tip=base+v((rand(-2.203,2.202)*r,rand(-.521,.153)*r,rand(1.109,3.234)*r))
            tube(base, tip,.015,navy,5,.006)
            for t in [.242,.432,.738,.836]:
                s=pick([-1,1])
                root=base.lerp(tip,t)
                middle=root+v((s*.488*r,-.021,.336*r))
                face([root,middle+v((0,0,.195*r)),middle+v((s*.39*r,0,.103*r)),
                      middle-v((0,0,.14*r))],pick([navy,river,jade]))
            if j%3==0:
                for k in range(5):
                    oval(tip+v((cos(tau*k/5)*.147*r,0,sin(tau*k/5)*.134*r)),(.108*r,)*3,orange if j==0 else ivory,6,4)
    for i in range(180):
        # Sun bleached vertical grain and flaking shellac along the rails.
        x=rand(-1.31,1.28)
        z=rand(1.37,1.943)
        face([(x-.01,-.037,z),(x,-.038,z+.17),(x+.009,-.037,z-.036)],pick([soot,river,bark]))
    for x,y,h in [(-1.77,-.884,4.98),(3.4,-.884,4.98),(-1.415,-.092,4.83)]:
        for i in range(32):
            xx=x+rand(-.07,.07)
            zz=rand(1.61,h)
            face([(xx,y,zz),(xx-.009,y,zz-.134),(xx+.003,y,zz+rand(.047,.342))],pick([key,navy,light_bark]))
    finish('Pots, worn timber and the far skiff')


def scene_plate():
    shop()
    child()
    quay()
    nightfall()
    bridge()
    town()
    boat()
    water()
    willow()
    clothesline()
    sealboard()
    smaller_things()


if __name__ == '__main__':
    scene_plate()
    render(str(Path('out/render/canal.png').resolve()))
