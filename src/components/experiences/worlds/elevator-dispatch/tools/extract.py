"""Rocketbox FBX -> raw people data (metres, y up, facing +z). Run: python extract.py <src> <out>"""
import sys, json, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fbx import F
SRC, OUT = (sys.argv + ["",""])[1:3]
KEEP = ['Pelvis','Spine','Spine1','Spine2','Neck','Head','L Clavicle','L UpperArm','L Forearm','L Hand','R Clavicle','R UpperArm','R Forearm','R Hand','L Thigh','L Calf','L Foot','R Thigh','R Calf','R Foot']
PARENT = [-1,0,1,2,3,4,4,6,7,8,4,10,11,12,1,14,15,1,17,18]
CHARS = ['Business_Female_01','Business_Female_03','Female_Adult_02','Female_Adult_09','Female_Adult_15','Female_Adult_05','Business_Male_02','Business_Male_06','Male_Adult_02','Male_Adult_08','Male_Adult_14','Male_Adult_04']
TICKS = 46186158000
def rx(a): c,s=np.cos(a),np.sin(a); z=np.zeros_like(c); o=z+1; return np.stack([np.stack([o,z,z],-1),np.stack([z,c,-s],-1),np.stack([z,s,c],-1)],-2)
def ry(a): c,s=np.cos(a),np.sin(a); z=np.zeros_like(c); o=z+1; return np.stack([np.stack([c,z,s],-1),np.stack([z,o,z],-1),np.stack([-s,z,c],-1)],-2)
def rz(a): c,s=np.cos(a),np.sin(a); z=np.zeros_like(c); o=z+1; return np.stack([np.stack([c,-s,z],-1),np.stack([s,c,z],-1),np.stack([z,z,o],-1)],-2)
def euler(d): r=np.radians(np.asarray(d,float)); return rz(r[...,2])@ry(r[...,1])@rx(r[...,0])
def quat(M):
    M=np.asarray(M); out=np.zeros(M.shape[:-2]+(4,))
    for idx in np.ndindex(M.shape[:-2]):
        m=M[idx]; t=np.trace(m)
        if t>0: s=2*np.sqrt(t+1); q=[(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,s/4]
        else:
            i=int(np.argmax(np.diag(m))); j,k=(i+1)%3,(i+2)%3; s=2*np.sqrt(max(1e-12,1+m[i,i]-m[j,j]-m[k,k])); q=[0,0,0,0]
            q[i]=s/4; q[j]=(m[j,i]+m[i,j])/s; q[k]=(m[k,i]+m[i,k])/s; q[3]=(m[k,j]-m[j,k])/s
        out[idx]=q
    return out/np.linalg.norm(out,axis=-1,keepdims=True)
def short(n): return n.replace('Bip01','').strip() or 'Root'
def models(f): return {i:o for i,o in f.objs.items() if o.id==b'Model'}
def ptr(f,i):
    for q,_ in f.parent.get(i,[]):
        if q in f.objs and f.objs[q].id==b'Model': return q
def bind(f):
    """global rest matrices from the skin clusters"""
    B={}
    for i,o in f.objs.items():
        if o.id==b'Deformer' and o.props[2]==b'Cluster':
            link=[q for q,_ in f.child.get(i,[]) if q in f.objs and f.objs[q].id==b'Model']
            if link and f.get(o,b'TransformLink'): B[link[0]]=np.array(f.get(o,b'TransformLink').props[0],float).reshape(4,4).T
    return B
def rest(f):
    """global rest matrices from node properties (fallback)"""
    M=models(f); G={}
    def g(i):
        if i in G: return G[i]
        p=f.props(M[i]); m=np.eye(4); m[:3,:3]=euler(p.get('PreRotation',[0,0,0]))@euler(p.get('Lcl Rotation',[0,0,0])); m[:3,3]=p.get('Lcl Translation',[0,0,0])
        q=ptr(f,i); G[i]=(g(q) if q else np.eye(4))@m; return G[i]
    for i in M: g(i)
    return G
def tga(path):
    b=np.fromfile(path,np.uint8); idl,typ=int(b[0]),int(b[2]); w=int(b[12])|int(b[13])<<8; h=int(b[14])|int(b[15])<<8; n=int(b[16])//8; d=int(b[17])
    if typ==2: a=b[18+idl:18+idl+w*h*n].reshape(h,w,n)
    elif typ==10:
        raw=b.tobytes(); p=18+idl; out=bytearray()
        while len(out)<w*h*n:
            c=raw[p]; p+=1
            if c&128: out+=raw[p:p+n]*((c&127)+1); p+=n
            else: k=(c+1)*n; out+=raw[p:p+k]; p+=k
        a=np.frombuffer(bytes(out),np.uint8).reshape(h,w,n)
    else: raise SystemExit('tga type %d'%typ)
    if not d&32: a=a[::-1]
    a=a.astype(np.float32)/255
    return np.concatenate([a[...,2::-1],a[...,3:4] if n==4 else np.ones((h,w,1),np.float32)],-1)
def small(a,k):
    h,w=a.shape[0]//k*k,a.shape[1]//k*k; al=a[:h,:w,3:4]+1e-3; s=lambda x:x.reshape(h//k,k,w//k,k,-1).mean((1,3)); return np.concatenate([s(a[:h,:w,:3]**2.2*al)/s(al),s(a[:h,:w,3:4])],-1)
def character(name):
    f=F(f'{SRC}/char/{name}.fbx'); M=models(f)
    geo=[(i,o) for i,o in f.objs.items() if o.id==b'Geometry' and f.get(o,b'Vertices')][0]; gi,g=geo
    mesh=[q for q,_ in f.parent[gi] if q in M][0]; p=f.props(M[mesh])
    R=euler(p.get('PreRotation',[0,0,0]))@euler(p.get('Lcl Rotation',[0,0,0])); T=np.array(p.get('Lcl Translation',[0,0,0]),float)
    V=np.array(f.get(g,b'Vertices').props[0],float).reshape(-1,3)@R.T+T
    pvi=np.array(f.get(g,b'PolygonVertexIndex').props[0]); 
    N=f.get(g,b'LayerElementNormal'); nd=np.array(f.get(N,b'Normals').props[0],float).reshape(-1,3); 
    if f.get(N,b'NormalsIndex') and f.get(N,b'ReferenceInformationType').props[0]==b'IndexToDirect': nd=nd[np.array(f.get(N,b'NormalsIndex').props[0])]
    U=f.get(g,b'LayerElementUV'); uv=np.array(f.get(U,b'UV').props[0],float).reshape(-1,2); uv=uv[np.array(f.get(U,b'UVIndex').props[0])] if f.get(U,b'UVIndex') else uv
    ml=f.get(g,b'LayerElementMaterial'); mats=np.array(f.get(ml,b'Materials').props[0])
    corners=np.where(pvi<0,~pvi,pvi); ends=np.nonzero(pvi<0)[0]; tris=[]; tm=[]; s=0
    for fi,e in enumerate(ends):
        for k in range(s+1,e): tris.append((s,k,k+1)); tm.append(mats[fi] if len(mats)>1 else mats[0])
        s=e+1
    tris=np.array(tris); tm=np.array(tm); per=N and f.get(N,b'MappingInformationType').props[0]
    nd=(nd if per==b'ByPolygonVertex' else nd[corners])@R.T
    names=[f.name(f.objs[q]) for q,_ in f.child[mesh] if q in f.objs and f.objs[q].id==b'Material']
    tex={}
    for fn in os.listdir(f'{SRC}/tex/{name}'):
        key=fn.split('_')[1]; tex[key]=small(tga(f'{SRC}/tex/{name}/{fn}'),16)
    rgba=np.zeros((len(corners),4))
    kind=np.array([ [n for n in ('head','opacity','body') if n in names[m]][0] for m in tm])
    for k in tex:
        sel=np.unique(tris[kind==k]); a=tex[k]; h,w=a.shape[:2]
        if len(sel): x=(uv[sel,0]%1*w-.5).round().astype(int)%w; y=((1-uv[sel,1]%1)*h-.5).round().astype(int)%h; rgba[sel]=a[y,x]
    # joints
    B=bind(f); G=rest(f); idx={}; 
    for i in M: idx[short(f.name(M[i]))]=i
    J=np.array([ (B.get(idx[k],G[idx[k]]))[:3,3] for k in KEEP]); RB=np.array([(B.get(idx[k],G[idx[k]]))[:3,:3] for k in KEEP])
    def home(i):
        while i is not None:
            n=short(f.name(M[i]))
            if n in KEEP: return KEEP.index(n)
            i=ptr(f,i)
        return 0
    W=np.zeros((len(V),len(KEEP)))
    for i,o in f.objs.items():
        if o.id==b'Deformer' and o.props[2]==b'Cluster' and f.get(o,b'Indexes'):
            link=[q for q,_ in f.child.get(i,[]) if q in M][0]; W[np.array(f.get(o,b'Indexes').props[0]),home(link)]+=np.array(f.get(o,b'Weights').props[0])
    W/=W.sum(1,keepdims=True)+1e-9
    # merge corners into vertices: same position, colour family (material); normals averaged
    mat_c=np.full(len(corners),'',object)
    for k in ('body','head','opacity'): mat_c[np.unique(tris[kind==k])]=k
    keep=[k for k in range(len(tris)) if kind[k]!='opacity' or rgba[tris[k],3].mean()>.35]; tris=tris[keep]; kind=kind[keep]
    key={}; vi=np.zeros(len(corners),int); rows=[]
    for c in np.unique(tris):
        k=(corners[c],mat_c[c]); 
        if k not in key: key[k]=len(rows); rows.append([corners[c],np.zeros(3),np.zeros(4),0,mat_c[c]])
        r=rows[key[k]]; r[1]=r[1]+nd[c]; r[2]=r[2]+rgba[c]; r[3]+=1; vi[c]=key[k]
    P=np.array([V[r[0]] for r in rows])/100; Nn=np.array([r[1]/(np.linalg.norm(r[1])+1e-9) for r in rows]); C=np.array([r[2][:3]/r[3] for r in rows]); w=np.array([W[r[0]] for r in rows]); part=np.array([{'body':1,'head':0,'opacity':0}[r[4]] for r in rows])
    # skin on the body sheet: hands, forearms, legs
    c=np.clip(C,1e-4,1)**(1/2.2); skin=(c[:,0]>c[:,1]*1.08)&(c[:,1]>c[:,2]*1.02)&(c[:,0]>.33)&(c[:,0]<.98)&(c[:,0]-c[:,2]>.10)
    hand=w[:,[KEEP.index('L Hand'),KEEP.index('R Hand')]].sum(1)>.6; part[hand]=0
    neck=(P[:,1]>J[KEEP.index('Neck'),1]/100-.02)&skin&(np.abs(P[:,0])<.12); part[neck]=0
    leg=skin&(P[:,1]<.52)&(P[:,1]>.1); 
    if name in('Business_Female_03','Female_Adult_02'): part[leg]=0
    top=np.argsort(-w,1)[:,:3]; tw=np.take_along_axis(w,top,1); tw/=tw.sum(1,keepdims=True)
    T3=vi[tris]; T3=T3[(T3[:,0]!=T3[:,1])&(T3[:,1]!=T3[:,2])&(T3[:,0]!=T3[:,2])]
    print(name,len(P),len(T3),'h',P[:,1].max().round(3),'opacity kept',int((kind=='opacity').sum()),'cloth',round(part.mean(),2),'joints y',(J[[0,5],1]/100).round(2))
    return dict(name=name,sex='f' if 'Female' in name else 'm',pos=P,nor=Nn,col=C,cloth=part,joint=top,weight=tw,tri=T3,J=J/100,RB=RB)
def clip(name):
    f=F(f'{SRC}/anim/{name}.fbx'); M=models(f); par={i:ptr(f,i) for i in M}; idx={short(f.name(M[i])):i for i in M}
    cur={}
    for i,o in f.objs.items():
        if o.id!=b'AnimationCurveNode': continue
        for q,prop in f.parent.get(i,[]):
            if q in M and prop in (b'Lcl Rotation',b'Lcl Translation'):
                ax={}
                for c,cp in f.child.get(i,[]):
                    e=f.objs.get(c)
                    if e and e.id==b'AnimationCurve': ax[cp.decode()[-1]]=(np.array(f.get(e,b'KeyTime').props[0],float)/TICKS,np.array(f.get(e,b'KeyValueFloat').props[0],float))
                d=f.props(o); cur[(q,prop)]=(ax,[d.get('d|'+a,[0])[0] for a in 'XYZ'])
    end=max(t[-1] for ax,_ in cur.values() for t,_v in ax.values()); t=np.arange(0,end+1e-6,1/30); n=len(t)
    def val(i,prop,default):
        if (i,prop) in cur:
            ax,d=cur[(i,prop)]; return np.stack([np.interp(t,*ax[a]) if a in ax else np.full(n,float(d[k])) for k,a in enumerate('XYZ')],-1)
        return np.tile(np.array(default,float),(n,1))
    G={}
    def g(i):
        if i in G: return G[i]
        p=f.props(M[i]); R=euler(p.get('PreRotation',[0,0,0]))@euler(val(i,b'Lcl Rotation',p.get('Lcl Rotation',[0,0,0]))); T=val(i,b'Lcl Translation',p.get('Lcl Translation',[0,0,0]))
        if par[i]: Rp,Tp=g(par[i]); G[i]=(Rp@R,(Rp@T[...,None])[...,0]+Tp)
        else: G[i]=(R,T)
        return G[i]
    R=np.stack([g(idx[k])[0] for k in KEEP],1); T=np.stack([g(idx[k])[1] for k in KEEP],1)/100
    print(name,'frames',n,'len',round(end,2),'pelvis y',T[:,0,1].min().round(3),T[:,0,1].max().round(3),'pelvis x/z drift',np.ptp(T[:,0,0]).round(3),np.ptp(T[:,0,2]).round(3))
    return dict(R=R,T=T)
if __name__=='__main__':
    import pickle; os.makedirs(OUT,exist_ok=True)
    ch=[character(n) for n in CHARS]
    cl={n[:-4]:clip(n[:-4]) for n in sorted(os.listdir(f'{SRC}/anim')) if n.endswith('.fbx')}
    pickle.dump((KEEP,PARENT,ch,cl),open(f'{OUT}/raw.pkl','wb')); print('saved')
