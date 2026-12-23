"""Corrected geomagnetic (AACGM) position -> centred dipole position, as a small polynomial. Both as (cos lat cos lon, cos lat sin lon)."""
import numpy as np, datetime as dt, aacgmv2, warnings
warnings.filterwarnings('ignore')
from geopack import geopack
when=dt.datetime(2024,5,10,20); geopack.recalc((when-dt.datetime(1970,1,1)).total_seconds())
A=[];D=[]
for la in np.arange(34,90,3.):
    for lo in np.arange(-180,180,12.):
        g=aacgmv2.convert_latlon(la,lo,110,when,method_code='A2G')
        if not np.isfinite(g[0]): continue
        c=np.radians(g[0]),np.radians(g[1])
        x,y,z=geopack.geomag(np.cos(c[0])*np.cos(c[1]),np.cos(c[0])*np.sin(c[1]),np.sin(c[0]),1)
        A.append((np.cos(np.radians(la))*np.cos(np.radians(lo)),np.cos(np.radians(la))*np.sin(np.radians(lo)))); D.append((x,y))
A=np.array(A);D=np.array(D)
powers=[(i,j) for n in range(6) for i in range(n+1) for j in [n-i]]
M=np.stack([A[:,0]**i*A[:,1]**j for i,j in powers],1)
w=np.linalg.lstsq(M,D,rcond=None)[0]; e=np.linalg.norm(M@w-D,axis=1); print(len(A),'err deg mean %.2f max %.2f'%(np.degrees(e.mean()),np.degrees(e.max())))
print(powers); print(np.round(w[:,0],4).tolist()); print(np.round(w[:,1],4).tolist())
M=np.stack([D[:,0]**i*D[:,1]**j for i,j in powers],1); w=np.linalg.lstsq(M,A,rcond=None)[0]; e=np.linalg.norm(M@w-A,axis=1); print('back: err deg mean %.2f max %.2f'%(np.degrees(e.mean()),np.degrees(e.max()))); print(np.round(w[:,0],4).tolist()); print(np.round(w[:,1],4).tolist())
# rotation dipole->geographic
print([[round(float(v),6) for v in geopack.geomag(*np.eye(3)[k],-1)] for k in range(3)])
