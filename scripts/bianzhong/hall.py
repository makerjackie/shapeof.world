"""Offline timber hall. From the repo root run python3 scripts/bianzhong/hall.py.
Pass --draft for a lighting proof. Needs a C++17 compiler and cwebp."""
import math
import random
import subprocess
import sys
from pathlib import Path

random.seed(62)
draft = '--draft' in sys.argv
here = Path(__file__).resolve().parent
root = here.parents[1]
out = root / 'out' / 'build'
out.mkdir(parents=True, exist_ok=True)
scene = (out / 'hall.txt').open('w')


def material(name, color, metallic=0, rough=.5, glow=0, wood=None):
    return (*color, metallic, rough, glow, *(wood or (0,0,0)))


def mesh(verts, faces, mat):
    print('m', *mat, file=scene)
    for a,b,c,d in faces:
        print('q', *verts[a], *verts[b], *verts[c], *verts[d], file=scene)


def box(x, y, z, w, d, h, mat, bevel=.006):
    if bevel<=.008:
        mesh([(x+i*w/2, y+j*d/2, z+k*h/2) for k in (-1,1) for j in (-1,1) for i in (-1,1)],
             [(0,2,3,1), (4,5,7,6), (0,1,5,4), (2,6,7,3), (0,4,6,2), (1,3,7,5)],mat)
        return
    # A clipped corner catches the window in the polished edge.
    r = min(bevel, w*.35, h*.35, d*.35)
    def ring(dy, inset):
        a,b = w/2-inset,h/2-inset
        i = max(.00001,r-inset)
        return [(x+u,y+dy,z+v) for u,v in
                ((a-i,-b),(a,-b+i),(a,b-i),(a-i,b),(-a+i,b),(-a,b-i),(-a,-b+i),(-a+i,-b))]
    verts = ring(-d/2,r) + ring(-d/2+r,0) + ring(d/2-r,0) + ring(d/2,r)
    faces=[]
    for k in (0,8,16):
        for i in range(8):
            a,b = i+k,(i+1)%8+k
            faces.append((a,b,b+8,a+8))
    for j in (0,24):
        faces.extend((j,j+i,j+i+1,j+i+2) for i in (1,3,5))
    mesh(verts, faces, mat)


def lathe(x, y, z, profile, mat, size=1, lean=0):
    n = 18
    verts, faces = [], []
    for k, (r, h) in enumerate(profile):
        for i in range(n):
            a = math.tau*i/n
            verts.append((size*(r*math.cos(a)+lean*h*h), size*r*math.sin(a), size*h))
            if k:
                a0, b0 = (k-1)*n+i, (k-1)*n+(i+1)%n
                faces.append((a0,b0,b0+n,a0+n))
    mesh([(u+x,v+y,w+z) for u,v,w in verts],faces,mat)


def light(kind, xyz, power, color, radius, target=None):
    print('l', *xyz, *color, power, radius if kind=='POINT' else radius/2, file=scene)


red = material('Cinnabar lacquer', (.235,.012,.006), .18,.36, wood=(11,11,1))
black = material('Black lacquer', (.025,.009,.004), .16,.28, wood=(1,14,16))
wood = material('Nanmu boards', (.192,.062,.024), .09,.37, wood=(.65,16,14))
beam = material('Dark beam', (.074,.013,.004), .12,.38, wood=(.88,10,9))
plinth = material('Stone', (.052,.035,.022), .035,.67)
tin = material('Bronze', (.31,.19,.083), .84,.31)
dark_tin = material('Umber', (.19,.118,.05), .8,.41)
trim = material('Gilt edge', (.42,.219,.086), .69,.32)
bamboo = material('Split bamboo', (.056,.026,.009), .07,.55)
flame = material('Hemp wick', (1,.36,.055), glow=15)
heart = material('Bright heart', (1,.61,.21), glow=53)
dusk = material('Sky through silk', (1,.42,.16), glow=.98)
screen = material('Woven screen', (.21,.058,.018), glow=.18)
cloth = material('Wine silk', (.149,.009,.004), .1,.62)
soil = material('Earth', (.012,.005,.002))

# The boards run across the hall. A low step leads onto the dais.
for i in range(48):
    y = -4.1+i*.244
    split = random.uniform(-4,4)
    for a,b in [(-8,split),(split,8)]:
        box((a+b)/2, y, -.046, b-a-.003, .241, .092, wood)
box(0,4.8,.085,16,3.4,.17,beam)
for i in range(13):
    box(0,3.2+i*.24,.18,16,.237,.028,wood,.004)
for h in (.022,.123):
    box(0,3.093,h,16,.026,.019,black)
box(0,5.9,2.4,18,.12,6,soil)
box(0,2,4.35,16,12,.16,beam)
for i in range(15):
    box(i-7,2,4.12,.17,12,.32,black,.012)

# Back-lit openings in the timber wall. Two layers of slats put stripes of
# late daylight on the floor without introducing anything in front of the bell.
def wall(x, w, shade):
    y = 5.25
    box(x,y+.13,2.05,w,.045,3.7,shade)
    for k in range(round(w/.31)+1):
        xx=x-w/2+k*w/round(w/.31)
        box(xx,y,2.10,.081,.103,3.62,black)
        box(xx+.105,y+.025,2.10,.015,.045,3.62,bamboo,.003)
    for z in (.59,.70,1.04,1.41,2.40,2.74,2.91,3.42):
        box(x,y-.04,z,w,.097,.065,beam)
    box(x,y-.05,.42,w,.11,.71,red)
    box(x,y-.09,3.48,w,.16,.095,black)
    box(x,y-.09,1.015,w,.16,.042,black)
    # The lowered reed blind.
    for j in range(36):
        box(x,y-.20,3.86-j*.036,w,.032,.029,bamboo,.004)


wall(-5.25,3.48,screen)
wall(-1.99,3.02,beam)
wall(.61,2.04,screen)
wall(3.19,3.20,dusk)
wall(5.95,2.62,screen)
for h in (2.91,3.70,4.01):
    box(0,3.45,h,16,.28,.22,beam,.018)
    box(0,3.29,h-.09,16,.041,.048,black)
    box(0,3.265,h-.04,16,.008,.012,trim,.002)


def column(x,y,r):
    lathe(x,y,0,[(r*1.52,.01),(r*1.59,.04),(r*1.56,.10),(r*1.34,.13),
                 (r*1.25,.17),(r,.179)],plinth)
    lathe(x,y,0,[(r,.158),(r,.35),(r*.96,3.3),(r*.88,4.2)],red)
    for z,h in ((.18,.28),(2.77,.14),(3.39,.25)):
        lathe(x,y,z,[(r*1.09,0),(r*1.11,.026),(r*1.063,.041),
                      (r*1.05,h-.027),(r*1.08,h)],black)
        for dz in (.023,h-.016):
            lathe(x,y,z+dz,[(r*1.11,0),(r*1.11,.008)],trim)
    for i in range(3):
        box(x,y,2.84+i*.14,.52+i*.32,.44+.13*i,.15,red if i==0 else black,.012)


for x in (-5.12,-3.36,-.62,1.34,4.15,5.92):
    column(x,3.38,.18)
column(-2.75,.69,.236)
column(2.95,1.10,.19)
box(-1.25,1.04,3.51,10,.36,.27,black)
box(-1.25,.84,3.39,10,.04,.082,red)
box(-1.25,.82,3.45,10,.02,.017,trim)
for side in (-1,1):
    verts, faces = [],[]
    for j in range(17):
        t=j/16
        for i in range(81):
            a=i/80
            verts.append((side*(3.58+a*1.21-t*.21+.23*math.sin(t*3.4)),
                          2.65+.067*math.sin(a*48+t*1.5)+.035*math.sin(a*25+t),
                          .06+t*3.35+.044*math.sin(a*7)))
            k=j*81+i
            if j*i: faces.append((k-82,k-81,k,k-1))
    mesh(verts,faces,cloth)


def table(x,y,w,z):
    box(x,y,z-.044,w,.72,.088,black,.012)
    box(x,y,z-.06,w+.005,.724,.019,red)
    box(x,y,z-.024,w+.008,.724,.006,trim)
    for side in (-1,1):
        box(x+side*(w/2-.18),y,z/2-.05,.097,.63,z-.10,beam)
        box(x+side*(w/2-.18),y,.034,.26,.73,.065,red)


def lamp(x,y,z,scale):
    # Wide shallow oil dish on a central stem with a flared bronze foot.
    lathe(x,y,z,[(0,0),(.103,.001),(.117,.014),(.117,.022),(.111,.032),
          (.066,.056),(.042,.079),(.035,.116),(.023,.13),(.018,.28),(.037,.302),
          (.041,.319),(.038,.338),(.023,.35),(.015,.48),(.021,.55),(.04,.579),
          (.051,.60),(.116,.615),(.138,.649),(.147,.681),(.148,.696),(.139,.702),
          (.128,.659),(.086,.63),(.02,.626),(0,.626)],tin,scale)
    for h,r in ((.112,.037),(.337,.039),(.57,.046),(.667,.149),(.701,.155)):
        lathe(x,y,z,[(r-.014,h-.009),(r,h-.005),(r,h+.003),(r-.014,h+.007)],trim,scale)
    base=z+.70*scale
    lathe(x,y,base,[(.002,-.012),(.021,.022),(.017,.059),(.006,.105),(.001,.144)],
          flame,scale,random.uniform(-.7,.5))
    lathe(x,y-.017*scale,base,[(.001,.01),(.015,.029),(.001,.081)],heart,scale)
    light('POINT',(x,y-.01,base+.063*scale),32*scale**2,(1,.355,.087),.105*scale)


def vessel(x,y,z,size):
    lathe(x,y,z,[(.1,.0),(.1,.028),(.07,.05),(.155,.102),(.181,.21),
          (.156,.29),(.09,.35),(.068,.4),(.074,.465),(.095,.48),
          (.095,.50),(.071,.5),(.062,.42)],dark_tin,size)
    for r,h in ((.184,.205),(.181,.224),(.117,.328),(.083,.454)):
        lathe(x,y,z,[(r-.012,h-.008),(r,h-.005),(r,h+.005),(r-.012,h+.01)],tin,size)


table(-2.65,1.78,3.88,.41)
vessel(-2.29,1.69,.41,1.45)
vessel(-1.98,1.87,.41,.76)
lamp(-2.48,1.57,.41,1.07)
lamp(-1.63,1.81,.41,.72)
lamp(.20,2.91,.18,1.16)
vessel(-.91,2.75,.18,.77)
table(2.72,1.39,2,.48)
lamp(2.40,1.36,.48,1.05)
lamp(2.68,1.46,.48,1.87)
vessel(2.05,1.42,.48,.84)
vessel(2.97,1.26,.48,.97)
lamp(1.60,2.55,.18,1.26)
for i in range(7):
    x=-3.7+i*.404
    lathe(x,1.53,.41,[(.058,.003),(.073,.01),(.085,.043),(.13,.083),(.122,.091),(.0,.031)],red,.88)

light('AREA',(3.2,4.64,2.6),210,(1,.47,.22),2,(1.24,0,.31))
light('AREA',(-4,-1.48,3.5),425,(1,.60,.35),2.6,(.58,1.4,.21))
light('AREA',(.3,-2,3.7),37,(.77,.83,1),4,(1,3,.16))

scene.close()
subprocess.run(['c++','-std=c++17','-O3','-ffast-math',str(here / 'light.cpp'),'-o',str(out / 'light')],check=True)
with (out / 'hall.txt').open() as geometry:
    subprocess.run([str(out / 'light'), 'draft' if draft else 'full'], stdin=geometry, cwd=out,check=True)
dest = out / 'study.webp' if draft else root / 'src/components/experiences/worlds/bianzhong/art/hall.webp'
dest.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(['cwebp','-quiet','-m','6','-sharp_yuv','-q','81',str(out/'hall.ppm'),'-o',str(dest)],check=True)
