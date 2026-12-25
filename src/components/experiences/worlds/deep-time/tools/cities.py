# Where some cities were: latitude / height / yearly mean, read from the files the page uses.
import numpy as np,os; from PIL import Image
W=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../art'); ERA=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../../../../public/assets/deep-time/v1/era'); q=np.fromfile(W+'/turns.bin','<i2').reshape(-1,137,4)/32767; lab=np.array(Image.open(W+'/plates.webp'))[...,0]
C={'chengdu':(30.66,104.07),'beijing':(39.9,116.4),'shanghai':(31.2,121.5),'guangzhou':(23.13,113.26),'newyork':(40.7,-74),'london':(51.5,-.1),'mumbai':(19.08,72.88),'sydney':(-33.9,151),'saopaulo':(-23.55,-46.63)}
def rot(q,p): w,x,y,z=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])@p
for n,(la,lo) in C.items():
    p=np.array([np.cos(np.radians(la))*np.cos(np.radians(lo)),np.cos(np.radians(la))*np.sin(np.radians(lo)),np.sin(np.radians(la))]); k=lab[int((90-la)*2),int((lo+180)*2)]; o=[]
    for t in (540,520,500,490,480,470,460,450,440,420,400,380,350,300,250,200,150,100,90,65,45,20,0):
        v=rot(q[k,t//5],p); a=np.degrees(np.arcsin(v[2])); b=np.degrees(np.arctan2(v[1],v[0])); im=np.array(Image.open(f'{ERA}/{t:03d}.webp').convert('L')).astype(float); s=(im[int((90-a)*4),int((b+180)*4)%1440]-127.5)/127.5; m=im[720+min(179,int(90-a)),360+int(b+180)%360]/255*110-60; h=8000*s*abs(s); o.append(f'{t}:{a:.0f}/{h:.0f}m/{m-6.5*max(0,h)/1000:.0f}C')
    print(n,k,' '.join(o))
