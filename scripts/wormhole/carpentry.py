"""Joinery and roof courses. Coordinates are metres. +Y faces the main house."""
from math import sin, cos, tau, pi
from mathutils import Vector
from studio import make_mesh


class Workshop:
    def __init__(self):
        self.batches = {}
        self.face(0)

    def face(self, angle):
        self.c, self.s = cos(angle), sin(angle)

    def point(self, p):
        x, y, z = p
        return (x*self.c + y*self.s, -x*self.s + y*self.c, z)

    def solid(self, material, vertices, polygons, bevel=0, smooth=False):
        verts, faces = self.batches.setdefault((material,bevel,smooth),([],[]))
        offset = len(verts)
        verts.extend(self.point(p) for p in vertices)
        faces.extend(tuple(i+offset for i in face) for face in polygons)

    def finish(self):
        for (mat,bevel,smooth),(verts,faces) in self.batches.items():
            obj = make_mesh(mat.name, verts, faces, mat, smooth)
            if bevel:
                m = obj.modifiers.new('Worn edges','BEVEL')
                m.width, m.segments, m.harden_normals = bevel, 2, True
                obj.modifiers.new('Faces','WEIGHTED_NORMAL')
        self.batches.clear()

    def box(self, mat, center, size, bevel=.003):
        x,y,z = center
        w,d,h = [a*.5 for a in size]
        self.solid(mat, [(x+i*w,y+j*d,z+k*h) for k in (-1,1) for i,j in
                         ((-1,-1),(1,-1),(1,1),(-1,1))],
                   [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],bevel)

    def beam(self, mat, a, b, width, depth, bevel=.002):
        # A rail in the x,z plane.
        ax,ay,az = a
        bx,by,bz = b
        scale = width*.5 / ((ax-bx)**2+(az-bz)**2)**.5
        dx,dz = (bz-az)*scale,(ax-bx)*scale
        self.solid(mat,[(x+i*dx,y+j*depth*.5,z+i*dz) for x,y,z in (a,b)
                        for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))],
                   [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],bevel)

    def rod(self, mat, start, end, radius, sides=10, r2=None):
        a,b = Vector(start),Vector(end)
        direction = (b-a).normalized()
        u = direction.orthogonal().normalized()
        v = direction.cross(u)
        pts = [p+(u*cos(tau*i/sides)+v*sin(tau*i/sides))*r
               for p,r in [(a,radius),(b,r2 if r2 is not None else radius)] for i in range(sides)]
        faces = [(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
        faces.extend([tuple(reversed(range(sides))),tuple(range(sides,sides*2))])
        self.solid(mat,pts,faces,0,True)

    def turn(self, mat, x, y, profile, sides=24):
        pts = [(x+cos(tau*i/sides)*r,y+sin(tau*i/sides)*r,z)
               for z,r in profile for i in range(sides)]
        faces = []
        for j in range(len(profile)-1):
            for i in range(sides):
                l, r = j*sides+i,j*sides+(i+1)%sides
                faces.append((l,r,r+sides,l+sides))
        self.solid(mat,pts,faces,0,True)

    def ribbon(self, mat, left, right, smooth=True):
        pts = [p for segment in zip(left,right) for p in segment]
        self.solid(mat,pts,[(i,i+1,i+3,i+2) for i in range(0,len(pts)-2,2)],0,smooth)
