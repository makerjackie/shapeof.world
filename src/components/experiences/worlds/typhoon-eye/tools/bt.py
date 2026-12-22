import re,sys,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
rows=[]
for m in re.finditer(r'<ColorMapEntry ([^>]*)/>',open('bt.xml').read()):
    a=dict(re.findall(r'(\w+)="([^"]*)"',m[1]))
    if a.get('transparent')=='true' or 'value' not in a: continue
    v=[float(x) for x in re.findall(r'-?\d+\.?\d*',a['value'])]
    rows.append((tuple(map(int,a['rgb'].split(','))),np.mean(v)))
C=np.array([r[0] for r in rows]);V=np.array([r[1] for r in rows]);T=cKDTree(C)
def bt(f):
    im=np.array(Image.open(f).convert('RGBA')).astype(int)
    d,i=T.query(im[...,:3].reshape(-1,3)); t=V[i].reshape(im.shape[:2]); bad=(im[...,3]<128)|(d.reshape(t.shape)>12); return t,bad
if __name__=='__main__':
    t,bad=bt('inbt_Terra.png'); print(V.min(),V.max(),bad.mean())
    # eye = warmest near expected centre
    lat=lambda y:26-(y+.5)*16/2048; lon=lambda x:118+(x+.5)*16/2048
    sub=t[850:1010,1040:1200]; y,x=np.unravel_index(sub.argmax(),sub.shape); y+=850;x+=1040
    print('eye',lat(y),lon(x),t[y,x]-273.15)
    # centroid of >-50C
    m=np.zeros_like(t,bool);m[y-40:y+40,x-40:x+40]=t[y-40:y+40,x-40:x+40]>233
    yy,xx=np.nonzero(m);cy,cx=yy.mean(),xx.mean();print('centroid',lat(cy),lon(cx),m.sum()*(111.2*16/2048)**2*np.cos(np.radians(18)))
    Y,X=np.mgrid[0:2048,0:2048];r=np.hypot((Y-cy)*.869,(X-cx)*.869*np.cos(np.radians(lat(cy))))
    for a,b in [(0,2),(2,4),(4,6),(6,8),(8,10),(10,13),(13,16),(16,20),(20,30),(30,50),(50,80),(80,120),(120,200),(200,300),(300,400),(400,600)]:
        s=t[(r>=a)&(r<b)&~bad]-273.15; print(a,b,round(s.mean(),1),round(s.min(),1),round(s.max(),1))
