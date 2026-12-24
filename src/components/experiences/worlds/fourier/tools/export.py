# Offline helper, not part of the site. Needs numpy, scipy, pillow, soundfile. See ../SOURCE.md.
# crane-b.npz -> crane.ts : circles in sheet units (150 px = 1, middle of the crop at 165,118, y up) and where the paint goes.
import numpy as np, json
from crane import D,at,marks,Z,P
f=np.load('crane-b.npz'); c,k,o,p=f['c'],f['k'],f['o'],f['p']; M=len(p)
s=np.concatenate([[0],np.cumsum(np.abs(np.roll(Z,-1)-Z))]); L=s[-1]
S=150; X0,Y0=165,118
def w(z): return (z.real-X0)/S - 1j*(z.imag-Y0)/S     # to the sheet
N=240
# conj flips the way every circle turns
rows=[]
for j in o[:N]:
    v=np.conj(c[j])/S; rows.append((-int(k[j]),v.real,v.imag))
c0=w(c[0])
def t_of(i): return float(np.interp(s[i],p,np.arange(M)/M))       # pen time of a dense index
T={m:t_of(at[i]) for m,i in marks.items()}
full=np.fft.ifft(c)*M; Y=np.array([w(z) for z in full])
def near(q,a,b):
    i=np.arange(int(a*M),int(b*M)); d=np.abs(Y[i]-q); return i[int(np.argmin(d))]/M
def rel(q,ta,tb):
    A=Y[int(ta*M)%M]; B=Y[int(tb*M)%M]; r=(q-A)/(B-A); return [round(ta,4),round(tb,4),round(r.real,3),round(r.imag,3)]
def src(x,y): return w(complex(x,y))
def tm(x,y,a=0,b=1): return near(src(x,y),a,b)
paint=[]
# black feathers behind the upper wing
paint.append({'ink':'black','run':[[T['b0'],T['b1']]],'edge':[rel(src(*q),T['b0'],T['b1']) for q in [(214,125),(208.5,122.5),(206.4,116),(203,110.5),(202,106)]]})
# black feathers under the near wing; the near leg lies in between
d0a=T['leg2']; d0b=T['d0']; la=tm(207,166.6,T['leg1']-.0,T['d1']); la=T['leg1']
paint.append({'ink':'black','run':[[d0a,d0b],[la,T['d1']]],'edge':[rel(src(*q),T['d1'],T['leg2']) for q in [(168.5,144.5),(172.6,141),(180.4,137.4),(190,136.4),(199,137),(206,141.6),(211,149)]]})
# front of the neck and the throat
ta=tm(114.4,103.6,T['breast'],T['throat']); inner=[(119.4,100.6),(117.6,95),(113.8,89.4),(111.4,84),(111,78.4),(113,71.6),(117.4,65),(120.6,58.4),(121.6,52),(119.4,47.6),(113,45.4),(107,43),(103.4,42)]
E=[]
for q in inner:
    z=src(*q); a=near(z,ta,min(1,T['throat']+.01)); b=near(z,T['brow'],T['neckback']); E.append(rel(z,a,b))
paint.append({'ink':'black','run':[[ta,T['throat']]],'edge':E[::-1]})
# the red cap
a=tm(113,36.8,0,.2); b=tm(130,45.6,0,.2); paint.append({'ink':'red','run':[[a,b]],'edge':[rel(src(*q),a,b) for q in [(127.6,46),(123,43),(118.6,40.8),(114.6,39.6)]]})
# the eye
e=rel(src(116.8,43.6),T['brow'],T['throat']); r=2.05/S/abs(Y[int(T['brow']*M)]-Y[int(T['throat']*M)])
R=lambda x:[round(float(v),4) for v in x]
def line(rows):
    out=[];cur=''
    for r in rows:
        t=f"{r[0]},{round(r[1]*1e4)},{round(r[2]*1e4)}, "
        if len(cur)+len(t)>150: out.append('  '+cur.rstrip()); cur=''
        cur+=t
    out.append('  '+cur.rstrip()); return '\n'.join(out)
ts='''/**
 * One crane of the twenty in Auspicious Cranes, painted by Emperor Huizong of Song in 1112 (public domain),
 * traced as a single closed line and taken apart into circles. Made by hand and by a small script; see SOURCE.md.
 * Each circle is three whole numbers: how often it turns while the pen goes round once, and the two halves of its
 * first position in ten-thousandths of a sheet unit. Largest first.
 */
export const CRANE_AT: readonly [number, number] = [%s, %s]
export const CRANE: readonly number[] = [
%s
]
/** Paint that follows the line: it runs along pieces of the line (pen time from, to) and closes over points given from two places on the line. */
export type Paint = { ink: 'black' | 'red'; run: number[][]; edge: number[][] }
export const CRANE_PAINT: readonly Paint[] = %s
export const CRANE_EYE: { at: number[]; size: number } = %s
''' % (round(c0.real,4),round(c0.imag,4),line(rows),json.dumps([{'ink':q['ink'],'run':[R(x) for x in q['run']],'edge':q['edge']} for q in paint]).replace('"ink"','ink').replace('"run"','run').replace('"edge"','edge').replace('"','\''),json.dumps({'at':e,'size':round(float(r),4)}).replace('"at"','at').replace('"size"','size'))
open('crane.ts','w').write(ts); print(len(ts)); print(T); print('last radius px of 340:',abs(c[o[N-1]]))
