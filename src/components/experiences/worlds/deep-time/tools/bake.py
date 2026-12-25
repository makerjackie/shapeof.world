# Makes everything the page reads: one picture per five million years (heights on top, climate underneath), the plates, how they turned, today's heights, colours of the ground.
import sys, io, json; from lib import *; from PIL import Image
import idmaps as I
from scipy.ndimage import gaussian_filter, label
OUT=f'{W}/out'; WORLD=f'{W}/world'; os.makedirs(f'{OUT}/era',exist_ok=True); os.makedirs(WORLD,exist_ok=True)
what=sys.argv[1:] or ['era','plates','today','day','ground']
TOP=8000.
def enc(h,gap=0):   # `gap` keeps land and sea apart, so that the picture format cannot turn low plains into lakes
    r=np.maximum(gap,127*np.sqrt(np.clip(np.abs(h),0,TOP)/TOP)); return np.where(h>=0,128+np.minimum(127,np.floor(r)),127-np.minimum(127,np.floor(r))).astype(np.uint8)
def grid(z,M,N,k=4):   # box average from a grid that starts on the north pole and 180 W, both ends included
    c=np.concatenate([z[:,:-1],z[:,:1]],1); la=(np.arange(M*k)+.5)/(M*k)*(c.shape[0]-1); lo=(np.arange(N*k)+.5)/(N*k)*(c.shape[1]-1)
    return map_coordinates(c,np.meshgrid(la,lo,indexing='ij'),order=1,mode='nearest').reshape(M,k,N,k).mean((1,3))
def tiles():
    m=np.zeros((4096,4096),np.float32)
    for x in range(16):
        for y in range(16):
            a=np.array(Image.open(f'{W}/raw/tiles/{x}-{y}.png').convert('RGB')).astype(np.float32); m[y*256:y*256+256,x*256:x*256+256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    return m
def today(M,N,k=2):
    m=tiles(); la=np.radians(90-(np.arange(M*k)+.5)/(M*k)*180); y=(1-np.log(np.tan(np.pi/4+la.clip(-1.4844,1.4844)/2))/np.pi)/2*4096-.5; x=(np.arange(N*k)+.5)/(N*k)*4096-.5
    h=map_coordinates(m,np.meshgrid(y,x,indexing='ij'),order=1,mode='nearest'); p=grid(DEM6(0),M*k//4,N*k//4,2).repeat(4,0).repeat(4,1); s=np.clip((np.degrees(np.abs(la))-83)/2,0,1)[:,None]
    return (h*(1-s)+p*s).reshape(M,k,N,k).mean((1,3))
FILES={}
for f in glob.glob(f'{W}/raw/dem6/x/*/*.nc'): FILES[int(float(re.search(r'_([0-9.]+) ?Ma',f).group(1)))]=f
def DEM6(t): return np.array(netCDF4.Dataset(FILES[t])['z'][:]).astype(np.float32)
def soft(h):   # the old maps draw high plains as stair steps; round those off, leave the coasts alone
    b=gaussian_filter(h,(2.6,3.2),mode=('nearest','wrap')); k=np.clip((b-350)/900,0,1); k=k*k*(3-2*k); return h*(1-k)+b*k
def dry(h):   # specks of shallow sea inside land, no larger than about 1.5 square degrees
    l,n=label(h<=0); c=np.bincount(l.ravel()); d=np.bincount(l.ravel(),h.ravel())/np.maximum(c,1); f=(c<=24)&(d>-60); f[0]=False; return np.where(f[l],15,h)
def blob(a,path,**o): Image.fromarray(a).save(path,'WEBP',method=6,**o); return os.path.getsize(path)
TIMES=list(range(0,541,5))
if __name__=='__main__':
    print(sorted(set(TIMES)-set(FILES)),'missing')
    d=netCDF4.Dataset(f'{W}/raw/clim/clim.nc'); lat=np.array(d['lat'][:]); lon=np.array(d['lon'][:]); X=I.X
    def world(a):   # climate grid to 180 x 360, north first, starting at 180 W
        la=90-(np.arange(180)+.5); lo=(np.arange(360)+.5-180)%360; y=np.interp(la,lat,np.arange(len(lat))); x=lo/360*len(lon); c=np.concatenate([a,a[:,:2]],1); return map_coordinates(c,np.meshgrid(y,x,indexing='ij'),order=1,mode='nearest')
    def climate(i):
        T=np.array(d['T'][i]).astype(np.float32); P=np.array(d['P'][i]).astype(np.float32); z=np.array(d['PHIS'][i])/9.80665/1000*np.array(d['LANDFRAC'][i]); return np.stack([world(T.max(0)+6.5*z),world(T.mean(0)+6.5*z),world(P.sum(0))])
    def pack(c): return np.concatenate([np.clip((c[0]+60)/110*255,0,255),np.clip((c[1]+60)/110*255,0,255),np.clip(np.sqrt(np.clip(c[2],0,4000)/4000)*255,0,255),np.zeros((180,360))],1).round().astype(np.uint8)
    if 'era' in what:
        sims=np.array(d['simulation'][:]); print('simulations',sims[:4],sims[-3:]); C={}
        for k in (0,9,25,45):
            a=world(np.array(d['LANDFRAC'][54-k]))>.5; b=grid(DEM6(k*10),180,360)>0; print('land agrees at',k*10,round(float((a==b).mean()),3))
        for i in range(55): C[i*10]=climate(54-i)
        def between(t):   # half way between two climates, each spot carried by its plate
            a,b=t-5,t+5; m,_=I.plan(t); o=np.zeros((3,180,360))
            for k in np.unique(m):
                s=m==k; r=rotm(I.q[k,I.TI[t]]); x0=X[s]@r
                for u in (a,b): p=x0@rotm(I.q[k,I.TI[u]]).T; o[:,s]+=.5*np.stack([samp(np.concatenate([c[::-1],c[::-1][:,:1]],1),p) for c in C[u]])
            return o
        total=0
        for t in TIMES:
            h=soft(dry(grid(DEM6(t),720,1440))) if t else today(720,1440); c=C[t] if t%10==0 else between(t); total+=blob(np.concatenate([enc(h,5),pack(c)],0),f'{OUT}/era/{t:03d}.webp',quality=90)
            if t%60==0: print(t,total//1000,'KB',flush=True)
    if 'plates' in what:
        e=np.zeros((360,720,3),np.uint8); e[...,0]=np.where(I.label<0,255,I.label); e[...,1]=np.minimum(255,I.born/4); print('plates',blob(e,f'{WORLD}/plates.webp',lossless=True,quality=100))
        T=TIMES+list(range(560,1101,20)); q=np.stack([I.q[:,I.TI[t]] for t in T],1); np.round(q*32767).astype('<i2').tofile(f'{WORLD}/turns.bin'); print(q.shape,T[-3:],os.path.getsize(f'{WORLD}/turns.bin'),[int(v) for v in I.rank][:12], (I.cont[I.rank]>.3).sum()); 
        # Six groups by where they were a thousand million years ago, for the drift that is only for show.
        c=[]
        for k in range(I.K):
            m=I.label==k; v=(I.sphere(360,720)[m]*np.cos(np.radians(90-(np.where(m)[0]+.5)/2))[:,None]).sum(0); v=rotm(I.q[k,I.TI[1000]])@(v/np.linalg.norm(v)); c.append(v)
        c=np.array(c); seeds=[int(I.rank[0])]
        while len(seeds)<6: near=(c[I.rank[:30]]@c[seeds].T).max(1); seeds.append(int(I.rank[:30][np.argmin(near)]))
        groups=(c@c[seeds].T).argmax(1)
        json.dump({'rank':[int(v) for v in I.rank],'ids':[int(I.P[a]) for a in I.keep],'groups':[int(v) for v in groups]},open(f'{WORLD}/plates.json','w'))
    if 'today' in what:
        print('today 4k',blob(enc(today(2048,4096)),f'{OUT}/today-4k.webp',quality=86),'2k',blob(enc(today(1024,2048)),f'{OUT}/today-2k.webp',quality=86))
    if 'day' in what:
        im=Image.open(f'{W}/raw/day.jpg').convert('RGB').resize((4096,2048),Image.LANCZOS); a=np.array(im).astype(np.float32); from scipy.ndimage import distance_transform_edt, gaussian_filter
        h=today(2048,4096,1); far=distance_transform_edt(h<=0); k=np.clip((far-6)/10,0,1)[...,None]; a=a*(1-k)+np.array([60,62,52])*k; print('day',blob(a.round().astype(np.uint8),f'{OUT}/day.webp',quality=80))
    if 'ground' in what:
        # What colour is ground with so much warmth and so much rain? Asked of the Earth of today.
        im=np.array(Image.open(f'{W}/raw/day.jpg').convert('RGB').resize((1440,720),Image.BOX)).astype(np.float32)/255; lin=np.where(im<=.04045,im/12.92,((im+.055)/1.055)**2.4); h=today(720,1440); c=climate(54); up=lambda a:map_coordinates(np.pad(a,((0,0),(1,1)),mode='wrap'),np.meshgrid((np.arange(720)+.5)/4-.5,(np.arange(1440)+.5)/4+.5,indexing='ij'),order=1,mode='nearest')
        warm=up(c[0])-6.5*np.clip(h,0,9000)/1000; rain=np.sqrt(np.clip(up(c[2]),0,4000)/4000); w=np.cos(np.radians(90-(np.arange(720)+.5)/4))[:,None]*(h>15); S=64; gx=(np.arange(S)+.5)/S*70-25; gy=(np.arange(S)+.5)/S; from scipy.ndimage import gaussian_filter
        ix=np.clip((warm+25)/70*S,0,S-1).astype(int); iy=np.clip(rain*S,0,S-1).astype(int); num=np.zeros((3,S,S)); den=np.zeros((S,S)); np.add.at(den,(iy,ix),w)
        for k in range(3): np.add.at(num[k],(iy,ix),w*lin[...,k])
        out=np.zeros((3,S,S)); left=np.ones((S,S))
        for s in (1.2,2.5,5,10,25):
            g=gaussian_filter(den,s); a=np.clip(g/12.,0,1)*left
            for k in range(3): out[k]+=a*gaussian_filter(num[k],s)/np.maximum(g,1e-9)
            left=left-a
        # Hot and wet together hardly exists today: a few odd spots would colour whole continents. There, take the forest of today's warmest wet places.
        edge=np.clip((gx-25)/4,0,1)*np.clip((gy-.5)/.2,0,1)[:,None]; col=out[:,:,(gx>22)&(gx<27)].mean(2,keepdims=True); out=out*(1-edge)+col*edge
        o=np.moveaxis(out,0,-1); s=np.where(o<=.0031308,o*12.92,1.055*np.clip(o,1e-9,1)**(1/2.4)-.055); s=(np.clip(s,0,1)*255).round().astype(np.uint8); print('ground',blob(s,f'{WORLD}/ground.webp',lossless=True,quality=100))
