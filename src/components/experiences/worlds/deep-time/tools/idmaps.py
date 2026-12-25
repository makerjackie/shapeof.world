# Plate maps of the past: which plate every spot of the globe belongs to, one map per million years.
import sys, time; from lib import *
from scipy.spatial import cKDTree
A=np.load(f'{W}/rot19-today.npz'); R=np.load(f'{W}/rot19-turns.npz'); ids=A['ids']; born=A['born']; has=A['has']; P=R['plates']; T=R['times']; Q=R['q']; n=len(P)
TI={int(t):i for i,t in enumerate(T)}
M,N=180,360; X=sphere(M,N); w=np.cos(np.radians(90-(np.arange(360)+.5)/2))[:,None]*np.ones((1,720))
size=np.array([w[(ids==p)&has].sum() for p in P]); old=np.array([born[(ids==p)&has].max() for p in P])
# Plates that never move apart by more than a quarter of a degree are one plate.
def far(a,b):
    d=np.abs((Q[a]*Q[b]).sum(-1)).clip(0,1); return np.degrees(2*np.arccos(d))
order=np.argsort(-size); same=np.arange(n)
for i,a in enumerate(order):
    if same[a]!=a: continue
    for b in order[i+1:]:
        if same[b]!=b: continue
        k=T<=min(old[a],old[b],1100)
        if far(a,b)[k].max()<.25: same[b]=a
keep=[a for a in order if same[a]==a]; new={a:i for i,a in enumerate(keep)}
label=np.zeros(ids.shape,int)-1
for a,p in enumerate(P): label[(ids==p)&has]=new[same[a]]
K=len(keep); q=Q[keep]; big=np.array([w[label==i].sum() for i in range(K)]); cont=np.array([((label==i)&(born>=540)).sum()/max(1,(label==i).sum()) for i in range(K)])
rank=np.argsort(-(big*(cont>.3)*1e6+big))
def inside(k,t,Xs=X):
    p=Xs@rotm(q[k,TI[t]])  # inverse turn: today's place
    la=np.arcsin(p[...,2].clip(-1,1)); lo=np.arctan2(p[...,1],p[...,0]); i=np.minimum(((.5-la/np.pi)*360).astype(int),359); j=((lo/np.pi/2+.5)*720).astype(int)%720
    return (label[i,j]==k)&(born[i,j]>=t)
def plan(t):
    out=np.full((M,N),-1)
    for k in rank:
        m=inside(k,t); out[m&(out<0)]=k
    hole=out<0; tree=cKDTree(X[~hole]); _,i=tree.query(X[hole]); out[hole]=out[~hole][i]; return out,hole
if __name__=='__main__':
    print('plates',n,'->',K,'continental',(cont>.3).sum()); maps=[]; s=time.time(); c=w[::2,::2]
    for t in T:
        o,h=plan(int(t)); maps.append(o.astype(np.uint8))
        if t%60==0: print(t,round(time.time()-s),'crust lost since',round(float((h*c).sum()/c.sum()),2),flush=True)
    np.savez_compressed(f'{W}/idmaps.npz',maps=np.array(maps),times=T,q=q,label=label,born=born,cont=cont)
    print(os.path.getsize(f'{W}/idmaps.npz')/1e6)
