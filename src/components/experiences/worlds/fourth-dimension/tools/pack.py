"""Turns the baked light into small pictures and the meshes into raw arrays. python3 pack.py <out> <art>"""
import numpy as np, subprocess, sys, os, json
OUT,ART=sys.argv[1],sys.argv[2]; os.makedirs(ART,exist_ok=True)
load=lambda n:np.load(f'{OUT}/{n}.npy').astype('f4')
SUN=np.array([1,.60,.30])*11.0; SKY=2.4
def write(name,a,size,q,grey=False):
    a=np.clip(a,0,1); h=a.shape[0]
    if size!=h: k=h//size; a=a.reshape(size,k,size,k,-1).mean((1,3))
    ppm=f'{OUT}/{name}.{"pgm" if grey else "ppm"}'; b=(a*65535+.5).astype('>u2')
    with open(ppm,'wb') as f: f.write(f'{"P5" if grey else "P6"}\n{size} {size}\n65535\n'.encode()); f.write((b[...,0] if grey else b).tobytes())
    png=ppm[:-3]+'png'; subprocess.run(['magick',ppm,'-depth','8',png],check=True); subprocess.run(['cwebp','-quiet','-m','6','-sharp_yuv','-q',str(q),png,'-o',f'{ART}/{name}.webp'],check=True); os.remove(ppm)
    print(name,size,os.path.getsize(f'{ART}/{name}.webp')//1024,'KB')
def blur(a,r):
    """Evens out the last grain without crossing the borders between pieces (empty pixels are zero)."""
    m=(a.sum(-1,keepdims=True)>0).astype('f4'); s=np.zeros_like(a); w=np.zeros_like(m)
    for dy in range(-r,r+1):
        for dx in range(-r,r+1): g=np.exp(-(dx*dx+dy*dy)/(r*r)*1.5); s+=g*np.roll(a,(dy,dx),(0,1)); w+=g*np.roll(m,(dy,dx),(0,1))
    return np.where(m>0,s/np.maximum(w,1e-6),0)
info={}
for g in ('shell','props'):
    rest=load(f'sky-{g}')*SKY+load(f'bounce-{g}')*SUN; sun=load(f'sun-{g}').mean(-1,keepdims=True); c=load(f'candle-{g}').mean(-1,keepdims=True)
    if g=='shell': rest=blur(rest,2); c=blur(c,1)
    top=float(np.percentile(rest[rest>0],99.7))*1.15; ct=float(np.percentile(c[c>0],99.5))*1.3; info[g]={'rest':round(top,4),'candle':round(ct,4)}
    print(g,'rest median',np.median(rest[rest>0]),'top',top,'sun max',sun.max(),'candle',np.median(c[c>0]),ct)
    write(f'{g}-rest',np.sqrt(rest/top),1024,82); write(f'{g}-sun',np.sqrt(sun/.32),2048,72,True); write(f'{g}-candle',np.sqrt(c/ct),1024,78,True)
a=load('albedo-props'); s=np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-6)**(1/2.4)-.055); write('props-colour',s,2048,74)
json.dump(info,open(f'{ART}/ranges.json','w')); print(info)
for g in ('shell','props'):
    z=np.load(f'{OUT}/mesh-{g}.npz'); np.concatenate([z['pos'],z['nor'],z['uv'],z['stuff']],1).astype('<f4').tofile(f'{OUT}/mesh-{g}.f32')
