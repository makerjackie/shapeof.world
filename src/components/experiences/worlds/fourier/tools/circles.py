# Offline helper, not part of the site. Needs numpy, scipy, pillow, soundfile. See ../SOURCE.md.
# Choose how fast the pen goes along the line so that few circles draw it well, then take it apart into circles.
import numpy as np, json, sys
from crane import D,at,marks,Z
from scipy.ndimage import gaussian_filter1d
from PIL import Image, ImageDraw
M=8192
s=np.concatenate([[0],np.cumsum(np.abs(np.roll(Z,-1)-Z))]); L=s[-1]; ZZ=np.append(Z,Z[0])
grid=np.linspace(0,L,M,endpoint=False)          # places along the line
w=np.ones(M)                                     # time spent at each place
def times(w): c=np.concatenate([[0],np.cumsum(w)]); return c/c[-1]
def place(w): return np.interp(np.arange(M)/M,times(w),np.append(grid,L))
def draw(w):
    p=place(w); return np.interp(p,s,ZZ.real)+1j*np.interp(p,s,ZZ.imag),p
def cut(z,n):
    c=np.fft.fft(z)/M; k=np.fft.fftfreq(M,1/M).astype(int); o=np.argsort(-np.abs(c)*(k!=0))[:n]; keep=np.zeros(M,bool); keep[o]=1; keep[0]=1
    return np.fft.ifft(np.where(keep,c,0))*M,c,k,o
from scipy.spatial import cKDTree
def dist(a,b): return cKDTree(np.c_[b.real,b.imag]).query(np.c_[a.real,a.imag])[0]
MIX=[tuple(map(float,a.split(':'))) for a in sys.argv[2:]] or [(160,1)]
TAG=sys.argv[1]
best=None
for i in range(70):
    z,p=draw(w); tot=0; e2=0; row=[]
    for n,m in MIX:
        y,c,k,o=cut(z,int(n)); e=np.abs(y-z); d=dist(y,z); r=np.sqrt((d**2).mean()); row.append(round(r,2)); tot+=m*np.log(r)
        g=np.interp(grid,p,e,period=L); g=gaussian_filter1d(g,M/L*max(5,900/n),mode='wrap'); e2=e2+m*g/g.mean()
    if best is None or tot<best[0]: best=(tot,w.copy(),row)
    e2=e2/e2.mean()+.02; w=w*e2**.2; w=gaussian_filter1d(w,M/L*2.5,mode='wrap'); w=np.clip(w/w.mean(),.18,6)
print(TAG,best[2])
w=best[1]; z,p=draw(w); 
y,c,k,o=cut(z,400)
np.savez(f'crane-{TAG}.npz',c=c,k=k,o=o,z=z,p=p,w=w)
W=[2,3,4,6,8,11,15,20,30,50,100,150]
tiles=[]
for n in W:
    y=cut(z,n)[0]; im=Image.new('RGB',(340*4,260*4),(96,140,140)); d=ImageDraw.Draw(im); q=[(v.real*4,v.imag*4) for v in y]
    d.polygon(q,fill=(240,234,214)); d.line(q+[q[0]],fill=(20,24,30),width=5,joint='curve'); d.text((20,20),str(n),fill=(255,255,0),font_size=60); tiles.append(im.resize((680,520),Image.LANCZOS))
S=Image.new('RGB',(680*6,520*2))
for i,t in enumerate(tiles): S.paste(t,(i%6*680,i//6*520))
S.save(f'steps-{TAG}.jpg',quality=88)
print([(int(k[j]),round(abs(c[j]),2)) for j in o[:14]], 'sum',round(np.abs(c[o[:200]]).sum(),1))
