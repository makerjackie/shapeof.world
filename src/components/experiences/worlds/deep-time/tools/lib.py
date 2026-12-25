# Shared by the scripts beside it.
import numpy as np, glob, re, os, netCDF4
from scipy.ndimage import map_coordinates
W=os.environ.get('DEEP_WORK',os.path.expanduser('~/deep-time-work'))   # raw data in $DEEP_WORK/raw, results in $DEEP_WORK/out
def rotm(q):
    w,x,y,z=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def sphere(M,N):
    la=np.radians(90-(np.arange(M)+.5)/M*180); lo=np.radians((np.arange(N)+.5)/N*360-180); LA,LO=np.meshgrid(la,lo,indexing='ij'); return np.stack([np.cos(LA)*np.cos(LO),np.cos(LA)*np.sin(LO),np.sin(LA)],-1)
def samp(a,p,order=1):
    s=(a.shape[0]-1)/180; la=np.degrees(np.arcsin(np.clip(p[...,2],-1,1))); lo=np.degrees(np.arctan2(p[...,1],p[...,0])); return map_coordinates(a,[(la+90)*s,(lo+180)*s],order=order,mode='nearest')
