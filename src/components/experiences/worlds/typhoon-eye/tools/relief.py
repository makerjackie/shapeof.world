"""Cloud-top ripples from the Terra true-colour image.

Input: reltc.png, 2048 x 2048, an 889 km box centred on the eye (Worldview Snapshots,
MODIS_Terra_CorrectedReflectance_TrueColor, 2010-10-17). Removes the scan stripes, then keeps
only the light and dark of features smaller than about 10 km. Output: relief.png.
"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as g, gaussian_filter1d as g1, map_coordinates
t=np.array(Image.open('reltc.png').convert('RGB')).astype(float)
for c in range(3): print(np.percentile(t[700:1300,700:1300,c],[1,25,50,75,99,100]))
b=t.sum(-1)/3
N=2048
# scan lines run slightly tilted: find tilt with the strongest row-to-row noise, remove it along that direction
best=None
y,x=np.mgrid[0:N,0:N].astype(float)
hp=b-g(b,2)
for deg in np.arange(-16,16.5,1):
    s=np.tan(np.radians(deg)); c=map_coordinates(hp,[y[300:1700,300:1700]+s*(x[300:1700,300:1700]-1000),x[300:1700,300:1700]],order=1)
    v=c.mean(1).std(); 
    if best is None or v>best[0]: best=(v,deg)
print(best)
s=np.tan(np.radians(best[1]))
rot=map_coordinates(b,[y+s*(x-1024),x],order=1,mode='nearest')
stripe=g1(rot-g1(rot,2.2,axis=0),45,axis=1)
clean=rot-stripe
clean=map_coordinates(clean,[y-s*(x-1024),x],order=1,mode='nearest')
clean=g(clean,.8)
h=clean-g(clean,12); a=np.sqrt(g(h*h,60)); print(np.percentile(a,[5,50,95]))
rel=np.clip(np.tanh(h/(a*2.2+1.5))*.5+.5,0,1)
im=Image.fromarray((rel*255).astype(np.uint8)); im.save('relief.png'); im.crop((512,512,1536,1536)).save('relc.png')
