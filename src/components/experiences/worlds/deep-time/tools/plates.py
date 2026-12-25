# Plates of the PALEOMAP model: which plate every spot of today's Earth belongs to, and how each plate turned.
import pygplates as g, numpy as np, sys, glob, json, os
W=os.environ.get('DEEP_WORK',os.path.expanduser('~/deep-time-work')); which=sys.argv[1]
rot=g.RotationModel(glob.glob(f'{W}/raw/{which}/x/*.rot')[0]); fc=g.FeatureCollection(glob.glob(f'{W}/raw/{which}/x/*.gpml')[0])
N=720; M=360; lon=(np.arange(N)+.5)/N*360-180; lat=90-(np.arange(M)+.5)/M*180
pts=g.MultiPointOnSphere([(la,lo) for la in lat for lo in lon])
ids=np.zeros(N*M,int); born=np.zeros(N*M,np.float32); area=np.full(N*M,9e9); n=0; types={}
for f in fc:
    t0,t1=f.get_valid_time(); p=f.get_reconstruction_plate_id(); types[f.get_feature_type().get_name()]=types.get(f.get_feature_type().get_name(),0)+1
    if t1>0: continue
    t0=2000. if t0==float('inf') else t0
    for geo in f.get_geometries():
        if not isinstance(geo,g.PolygonOnSphere): geo=g.PolygonOnSphere(geo)
        a=geo.get_area(); inside=[]
        import math
        # points in polygon: quick bounding test by the cap round the polygon
        c=geo.get_interior_centroid().to_xyz_array()[0]; P=PTS if 'PTS' in globals() else None
        if P is None: PTS=P=pts.to_xyz_array()
        r=min((geo.to_xyz_array()@c).min(),1)-1e-3; k=np.where(P@c>=r)[0]
        for i in k:
            if a<area[i] and geo.is_point_in_polygon(g.PointOnSphere(*P[i])): ids[i]=p; born[i]=t0; area[i]=a
    n+=1
print(which,n,types,'covered',(area<9e9).mean(),'plates',len(set(ids)))
np.savez(f'{W}/{which}-today.npz',ids=ids.reshape(M,N),born=born.reshape(M,N),has=(area<9e9).reshape(M,N))
P=sorted(set(ids[area<9e9])); T=list(range(0,541,1))+list(range(545,1101,5)); Q=np.zeros((len(P),len(T),4))
for a,p in enumerate(P):
    for b,t in enumerate(T):
        r=rot.get_rotation(float(t),int(p),anchor_plate_id=0)
        la,lo,an=r.get_lat_lon_euler_pole_and_angle_degrees() if not r.represents_identity_rotation() else (90,0,0); la,lo,an=np.radians([la,lo,an]); s=np.sin(an/2)
        q=np.array([np.cos(an/2),s*np.cos(la)*np.cos(lo),s*np.cos(la)*np.sin(lo),s*np.sin(la)])
        if b and q@Q[a,b-1]<0: q=-q
        Q[a,b]=q
np.savez(f'{W}/{which}-turns.npz',plates=np.array(P),times=np.array(T),q=Q); print(len(P))
