# Offline helper, not part of the site. Needs numpy, scipy, pillow, soundfile. See ../SOURCE.md.
# How strong each partial of one steady note is. Iowa recordings, 44.1 or 96 kHz aif.
import soundfile as sf, numpy as np, sys, json
from scipy.signal import get_window
out={}
for name in sys.argv[1:]:
    x,sr=sf.read(name); x=x.mean(1) if x.ndim>1 else x
    n=int(sr*.05); r=np.array([np.sqrt((x[i:i+n]**2).mean()) for i in range(0,len(x)-n,n)]); on=np.where(r>r.max()*.35)[0]; a,b=on[0]*n,on[-1]*n
    m=(a+b)//2; h=int(min((b-a)*.35,sr*.75)); s=x[m-h:m+h]; w=get_window('blackmanharris',len(s)); F=np.fft.rfft(s*w,len(s)*4); f=np.fft.rfftfreq(len(s)*4,1/sr); A=np.abs(F)
    lo,hi=(f>400)&(f<480),None; 
    # pitch from several partials
    cand=np.arange(425,455,.05); score=[sum(np.log(A[np.argmin(np.abs(f-c*k))]+1e-9) for k in (1,2,3,4,5)) for c in cand]; f0=cand[int(np.argmax(score))]
    amps=[];ph=[]
    for k in range(1,31):
        band=(f>f0*k*(1-.018))&(f<f0*k*(1+.018)); e=np.sqrt((A[band]**2).sum()); amps.append(e); ph.append(0)
    amps=np.array(amps)/max(amps); 
    # phases: take one stretch of 8 periods in the middle and read them there
    P=sr/f0; t0=m; nn=int(round(P*8)); q=x[t0:t0+nn]; tt=np.arange(nn)/sr; c=[2*np.mean(q*np.exp(-2j*np.pi*f0*k*tt)) for k in range(1,31)]; c=np.array(c); c*=np.exp(-1j*np.angle(c[0])*np.arange(1,31))
    noise=1-(A[np.any([(np.abs(f-f0*k)<f0*.03*1) for k in range(1,31)],0)]**2).sum()/(A[(f>100)&(f<16000)]**2).sum()
    print(name.split('/')[-1],sr,round(len(x)/sr,2),'s f0',round(f0,2),'residue',round(noise,4)); print(' amps',[round(float(v),4) for v in amps]); print(' dB  ',[round(float(20*np.log10(v+1e-9)),1) for v in amps]); print(' phase',[round(float(v),2) for v in np.angle(c)])
    out[name]=amps.tolist()
