# Offline helper, not part of the site. Needs numpy, scipy, pillow, soundfile. See ../SOURCE.md.
# The crane as one closed line, traced from Songhuizong5.jpg (crop 340x260+1560+310 of the sky crop). Coordinates are pixels of that crop.
import numpy as np, json, sys
from PIL import Image, ImageDraw
C='c'
P=[]; marks={}
def go(*pts):
    for p in pts: P.append((float(p[0]),float(p[1]),len(p)>2))
def mark(n): marks[n]=len(P)-1 if P else 0
def feathers(tips, dirs, ls, notch=3.2, round_=1.5, bend=0.0):
    """white feathers along a wing: round tips, a nick between neighbours, and a line running up into the wing"""
    for i,(t,d,l) in enumerate(zip(tips,dirs,ls)):
        t=np.array(t,float); d=np.array(d,float); d/=np.hypot(*d); s=np.array([-d[1],d[0]])
        if i: 
            go(tuple(t-d*1.6-side*round_*1.0), tuple(t))
        if i<len(tips)-1:
            n=np.array(tips[i+1],float); side=(n-t)/np.hypot(*(n-t)); d2=np.array(dirs[i+1],float); d2/=np.hypot(*d2); dm=d+d2; dm/=np.hypot(*dm)
            N=(t+n)/2-dm*notch; E=N-dm*l+side*bend*l
            go(tuple(t-d*1.5+side*round_), (*N,C), tuple((N+E)/2+side*.35-side*bend*l*.25), (*E,C), tuple((N+E)/2+side*.75-side*bend*l*.25), (*(N+side*.5),C))
# head, from the tip of the beak
go((74.5,23,C)); mark('beak')
go((82,25.6),(90,28.8),(97,31.8),(104,35.6),(109.5,37.4)); mark('brow')
go((114.5,36.6),(120,36.6),(126,38.4),(129.6,42.2)); go((130,46.5)); mark('nape')
go((129.2,51.5),(127.6,57),(124.8,63),(120.3,69),(116.2,74.5),(113.7,80),(114.4,85.5),(118.4,90.6),(125,94.8)); mark('neckback')
go((132,98),(139,100.2),(148,101.2),(156,101),(161.5,99.5,C)); mark('shoulder')
go((165,94),(170,87.5),(176.5,81.4),(184.5,75),(193.5,68.6),(203,63),(212,57.4),(221,52.6),(229.5,47.4),(237.5,40.6),(245.5,33.4),(253.5,28))
tr=[(262.5,23.5),(265.6,30),(263.5,36.8),(259.3,43),(255,49.5),(251.3,56.2),(246.6,62.6),(241,68.4),(235.2,73.8),(229.8,79.4),(223.8,84.8),(218,90),(213,95.8),(209.4,102)]
a=np.linspace(-36,8,len(tr)); feathers(tr,[(np.cos(np.radians(x)),np.sin(np.radians(x))) for x in a],[17,19,21,22,22,22,21,20,19,18,17,16,15],bend=-.06); mark('wing2end')
# black feathers behind the upper wing
go((206.5,104.6,C)); mark('b0')
go((213,105),(219.5,109.4,C),(213.5,109.6),(210.6,110.6,C),(219,111.6),(228,117.6,C),(220,116.6),(215,117,C),(225,118.4),(235,127.4,C),(226,122.6),(218,122.4,C),(227,124.4),(236.5,136,C),(228,129),(218.5,126.4,C)); mark('b1')
# tail
feathers([(224.5,129.2),(230.4,135),(232.8,142),(230.6,148.8),(224.6,153.4)],[(.96,.28),(.97,.24),(.97,.24),(.93,.36),(.8,.6)],[17,18,17,14],notch=2.6,bend=.0)
go((219,154.6,C)); mark('tail')
# the far leg and its toes
go((226,161.6),(237,168.4),(248,175),(259,181.4),(270,188),(279.4,194.2,C),(289,192.4),(299,189.6,C),(290,194),(282.5,195.8,C),(292,198),(302,198.6),(311,195.6,C),(302,200.6),(291,200),(282,197.6,C),(287,202.6),(293,205,C),(284.6,202.4),(278.4,196.8,C),(269,190.6),(258,184),(247,177.6),(236,171),(225,164.2),(215.5,157,C)); mark('leg2')
# last black feather, near leg
go((217.6,162),(217,169.6,C),(213,163.6),(210,161.6,C)); mark('d0')
go((214.6,168.4),(222.6,174.8),(231.4,183),(239.6,191),(248.6,199),(257.6,206),(263,210.4,C),(271,207.6),(280,207.6,C),(272,209.8),(265.6,212,C),(276,213),(288,217.4,C),(276,215.4),(265,214,C),(270,219),(277.4,222.6,C),(268.4,220.4),(261.4,212.8,C),(253,206.4),(244,198.8),(235.4,190.8),(227.4,183),(218.6,175),(209.6,167.8),(205.6,161.4,C)); mark('leg1')
# black feathers under the near wing
go((207,166.6),(204.6,175,C),(202.4,166.6),(199.6,158.4,C)); go((200,164.6),(196.6,172,C),(195.4,163.6),(192.8,156,C)); go((192.8,162),(188.4,169,C),(187.8,160.6),(185.6,153.6,C)); go((185.4,159),(180.4,165.6,C),(180.6,158),(178.8,151.6,C)); go((178,156.6),(172.4,162.6,C),(173,155.6),(171.8,149.8,C)); go((170.6,154),(165,158.6,C),(166,152.6),(165.6,147.8,C)); mark('d1')
tl=[(160.5,151),(152.5,151.8),(144,151.8),(135.4,151.4),(126.8,151),(118.2,150.4),(109.6,149.8),(101,149.6),(92.4,150.6),(84,153),(75.6,156),(67,159.4),(58,162.6),(48.6,165),(39,166),(29.4,165.6),(20.6,163.2),(13.5,159)]
xs=np.array([165,120,90,60,30,12]); an=np.array([66,96,117,140,153,160]); ang=[np.interp(-t[0],-xs,an) for t in tl]
feathers(tl,[(np.cos(np.radians(x)),np.sin(np.radians(x))) for x in ang],[10,11,12,13,13,14,15,17,19,20,21,21,21,21,20,18,14],bend=.05); mark('tip1')
P[-1]=(*P[-1][:2],True)
go((24,153),(37,145.6),(50,138.8),(62,132),(73.6,125.6),(83.6,119),(92,114.8),(101,113.2),(111,113.6),(119.6,113.4,C)); mark('breast')
go((126,115.8),(133,115.8),(140,113.4,C),(133,116.4),(126,116.4),(119.2,112.6,C))
go((115.8,106.6),(112,99),(108.8,92)); mark('neck1')
go((106.8,84),(107.8,76.6),(111.4,69.8),(114.8,63.4),(115.2,58),(112,53.2),(107,48.8),(102.6,43.8)); mark('throat')
go((95.4,38.2),(87.4,32),(80.4,27.2))
def spline(P):
    """centripetal curve through the points, sharp at corners; returns dense points and the index where each control point sits"""
    n=len(P); out=[]; at=[]
    X=np.array([(p[0],p[1]) for p in P])
    for i in range(n):
        p1=X[i]; p2=X[(i+1)%n]; p0=X[i-1] if not P[i][2] else p1+(p1-p2)*.6; p3=X[(i+2)%n] if not P[(i+1)%n][2] else p2+(p2-p1)*.6
        if np.allclose(p1,p2): p2=p2+1e-3
        t=[0]; 
        for a,b in ((p0,p1),(p1,p2),(p2,p3)): t.append(t[-1]+max(np.hypot(*(b-a)),1e-4)**.5)
        m=max(3,int(np.hypot(*(p2-p1))/.25)); s=np.linspace(t[1],t[2],m,endpoint=False)[:,None]
        A1=(t[1]-s)/(t[1]-t[0])*p0+(s-t[0])/(t[1]-t[0])*p1; A2=(t[2]-s)/(t[2]-t[1])*p1+(s-t[1])/(t[2]-t[1])*p2; A3=(t[3]-s)/(t[3]-t[2])*p2+(s-t[2])/(t[3]-t[2])*p3
        B1=(t[2]-s)/(t[2]-t[0])*A1+(s-t[0])/(t[2]-t[0])*A2; B2=(t[3]-s)/(t[3]-t[1])*A2+(s-t[1])/(t[3]-t[1])*A3
        at.append(len(out)); out+=list((t[2]-s)/(t[2]-t[1])*B1+(s-t[1])/(t[2]-t[1])*B2)
    return np.array(out),at
D,at=spline(P); Z=D[:,0]+1j*D[:,1]
seg=np.abs(np.roll(Z,-1)-Z); L=seg.sum()
if __name__=='__main__': print('controls',len(P),'length',round(L,1),{k:P[v][:2] for k,v in marks.items()})
np.save('/tmp/none.npy',np.zeros(1)) if 0 else None
if __name__=='__main__':
    ov=Image.open('c3x6.png').convert('RGB'); k=ov.width/340; d=ImageDraw.Draw(ov); d.line([tuple(p*k) for p in D]+[tuple(D[0]*k)],fill=(255,40,40),width=2); ov.save('trace.png')
    w=Image.new('RGB',(340*5,260*5),(250,246,236)); d=ImageDraw.Draw(w); d.polygon([tuple(p*5) for p in D],fill=(255,255,255)); d.line([tuple(p*5) for p in D]+[tuple(D[0]*5)],fill=(20,24,30),width=4,joint='curve'); w.save('line.png')
