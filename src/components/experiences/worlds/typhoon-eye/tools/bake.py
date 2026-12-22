"""Makes public/assets/typhoon-eye/v1/*.webp from NASA Worldview snapshots.

First save these PNGs beside the script (https://wvs.earthdata.nasa.gov/api/v1/snapshot, TIME=2010-10-17, CRS=EPSG:4326):
  in_{Terra,Aqua}.png     MODIS_*_CorrectedReflectance_TrueColor   BBOX=10,118,28,136   2304 px
  in721_{Terra,Aqua}.png  MODIS_*_CorrectedReflectance_Bands721    same box
  inbt_{Terra,Aqua}.png   MODIS_*_Brightness_Temp_Band31_Day       same box
  w_T.png w_A.png w_L.png TrueColor (Terra, Aqua), BlueMarble_NextGeneration   BBOX=-27,82,63,172   2048 px
  near_L.png              BlueMarble_NextGeneration                BBOX=10,118,28,136   1024 px
  bt.xml                  https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_Brightness_Temp_Band31.xml
Then: python bake.py; cwebp -q 80 storm.png, -q 70 wide.png, -q 78 land.png near.png
"""
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates,gaussian_filter,distance_transform_edt
from bt import bt
LAT,LON=18.694,126.833; N=1536; L=1600.; KM=111.2
c=(np.arange(N)+.5)/N*L-L/2; X,Z=np.meshgrid(c,c)
def samp(a,lat,lon,box,order=1):
    s,w,n,e=box;h=a.shape[0]
    return map_coordinates(a,[(n-lat)/(n-s)*h-.5,(lon-w)/(e-w)*h-.5],order=order,mode='nearest')
lat=LAT-Z/KM; lon=LON+X/(KM*np.cos(np.radians(LAT))); box=(10,118,28,136)
def load(s,dlat=0,dlon=0):
    t,bad=bt(f'inbt_{s}.png'); rgb=np.array(Image.open(f'in_{s}.png').convert('RGB')).astype(float)
    b7=np.array(Image.open(f'in721_{s}.png').convert('RGB')).astype(float)
    bad=bad|(rgb.sum(-1)<3)
    bad=gaussian_filter(bad.astype(float),3)
    g=lambda a:samp(a,lat+dlat,lon+dlon,box)
    return g(t),g(rgb.min(-1)),g(b7[...,1]*.5+b7[...,2]*.5),g(b7[...,0]),g(bad)
T=load('Terra'); 
# Aqua eye position
t,b=bt('inbt_Aqua.png'); sub=t[1010:1290,920:1200]; m=gaussian_filter(sub,4); y,x=np.unravel_index(m.argmax(),m.shape); 
print('aqua eye',28-(y+1010)*18/2304,118+(x+920)*18/2304,m.max()-273)
A=load('Aqua',28-(y+1010)*18/2304-LAT,118+(x+920)*18/2304-LON)
w=np.clip(1-T[4]*4,0,1); w=gaussian_filter(np.where(distance_transform_edt(w>.99)>14,1.,0.),10)
mix=[a*w+b*(1-w) for a,b in zip(T[:4],A[:4])]
print('hole',(A[4]*(1-w)>.3).mean())
tb,vis,b21,b7=mix; tb-=273.15
# Jordan (1958) mean tropical sounding
zz=np.array([0,.132,1.54,3.18,5.88,7.6,9.68,10.95,12.42,14.2,16.59,18]); tt=np.array([28,26.3,17.3,9.8,-6.9,-17.7,-33.2,-43.3,-55.2,-67.6,-77,-86])
H=np.interp(-tb,-tt,zz)
# visible opacity: remove ocean and thin haze
cov=np.clip((vis-38)/(225-38),0,1)**.85
# thin cirrus is colder than it looks: where cover is small, height from local minimum temperature
Hs=gaussian_filter(H*cov,6)/(gaussian_filter(cov,6)+1e-3); H2=np.where(cov>.05,H*np.clip(cov*1.6,0,1)+Hs*(1-np.clip(cov*1.6,0,1)),Hs)
H2=np.maximum(H2,H)
rel=b21-gaussian_filter(b21,7); H2=H2+np.clip(rel,-25,25)/25*.45*np.clip(cov*1.5-.3,0,1)
g=np.concatenate([cov*255,np.clip(H2/18,0,1)*255],1).clip(0,255).astype(np.uint8)
Image.fromarray(g).save('storm.png')
r=np.hypot(X,Z)
for a,b in [(20,30),(50,80),(120,200),(300,400),(500,600),(700,790)]: s=(r>=a)&(r<b); print(a,b,cov[s].mean().round(2),H2[s].mean().round(1))
# wide clouds
W=[np.array(Image.open(f'w_{s}.png').convert('RGB')).astype(float) for s in 'TAL']
black=[gaussian_filter((a.sum(-1)<4).astype(float),2.5) for a in W[:2]]
wa=np.clip(1-black[0]*5,0,1); wa=gaussian_filter(np.where(distance_transform_edt(wa>.99)>8,1.,0),6)
wa=np.where((black[0]>.02)&(black[1]<.02),0,np.where(black[1]>.02,1,wa))
rgb=W[0]*wa[...,None]+W[1]*(1-wa[...,None])
mn,mx=rgb.min(-1),rgb.max(-1); sat=(mx-mn)/(mx+1)
c2=np.clip((mn-62)/(238-62),0,1)*np.clip(1.25-sat*1.6,0,1)
hole=((black[0]>.02)&(black[1]>.02)).astype(float); hole=(gaussian_filter(hole,4)>.01)
k=(~hole).astype(float); fill=gaussian_filter(c2*k,14)/(gaussian_filter(k,14)+1e-6); c2=np.where(hole,fill,c2)
Image.fromarray((c2*255).astype(np.uint8)).resize((1536,1536),Image.LANCZOS).save('wide.png')

Image.fromarray(W[2].astype(np.uint8)).resize((1024,1024),Image.LANCZOS).save('land.png')
Image.open('near_L.png').convert('RGB').save('near.png')
