"""Four prints for which no free photograph exists, drawn from what the detectors really record, and one real curve.
Run: <Blender>/python/bin/python3 prints.py OUT charm-counts.json [vtau,ve,tau,c,t]   (needs numpy only; writes .ppm and .svg)"""
import json, sys
import numpy as np
OUT, COUNTS = sys.argv[1], sys.argv[2]
W, H = 1200, 960
rng = np.random.default_rng(5)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def save(name, rgb): open(f'{OUT}/{name}.ppm', 'wb').write(b'P6 %d %d 255\n' % (W, H) + (np.clip(rgb, 0, 1) * 255 + rng.random((H, W, 1)) * .9).astype(np.uint8).tobytes())
def blur(a, s):
    k = np.exp(-np.arange(-int(3*s)-1, int(3*s)+2)**2 / (2*s*s)); k /= k.sum()
    for ax in (0, 1): a = np.apply_along_axis(lambda m: np.convolve(np.pad(m, len(k)//2, mode='reflect'), k, 'valid'), ax, a)
    return a
def cloud(s): a = blur(rng.standard_normal((H//4, W//4)), s/4); a = (a-a.min())/(a.max()-a.min()); return np.kron(a, np.ones((4, 4)))[:H, :W]
def dot(a, x, y, r, v):
    R = int(r*3)+2; x0, x1, y0, y1 = max(int(x)-R, 0), min(int(x)+R+1, W), max(int(y)-R, 0), min(int(y)+R+1, H)
    if x0 < x1 and y0 < y1: a[y0:y1, x0:x1] += v*np.exp(-((xx[y0:y1, x0:x1]-x)**2+(yy[y0:y1, x0:x1]-y)**2)/(2*r*r))
def arc(x, y, a, length, bend, step=1.):
    out = []
    for _ in range(int(length/step)): x += np.cos(a)*step; y += np.sin(a)*step; a += bend*step; out.append((x, y))
    return out

def emulsion():
    "Tau neutrino: photographic emulsion. Something unseen comes in from the left; one of the tracks it makes has a kink."
    ink = np.zeros((H, W), np.float32)
    for _ in range(5200): dot(ink, rng.random()*W, rng.random()*H, .7+rng.random()*.7, .30+rng.random()*.5)
    for _ in range(170): dot(ink, rng.random()*W, rng.random()*H, 2+rng.random()*7, .10+rng.random()*.12)
    def track(pts, every, r, v):
        go = 0
        for x, y in pts:
            go -= 1
            if go <= 0: dot(ink, x+rng.normal()*.9, y+rng.normal()*.9, r*(.7+.6*rng.random()), v*(.6+.6*rng.random())); go = rng.exponential(every)
    x, y = 300, 500
    for a, b in ((-.36, 0), (-.19, .00002), (.10, 0), (.27, -.00002), (.43, 0)): track(arc(x, y, a, 1200, b), 5.5, 1.75, .9)
    first = arc(x, y, -.045, 330, 0); track(first, 4.0, 2.0, 1.0); track(arc(*first[-1], -.235, 900, 0), 4.2, 2.0, 1.0)
    for a in (2.2, 3.7, 1.3): track(arc(x, y, a, 40+60*rng.random(), .002), 1.4, 3.0, 1.0)
    for _ in range(26): dot(ink, x+rng.normal()*5, y+rng.normal()*5, 4, .7)
    for _ in range(9): track(arc(rng.random()*W, rng.random()*H, rng.random()*6.3, 60+rng.random()*170, rng.normal()*.012), 6, 1.5, .7)
    paper = .80+.12*cloud(120)-.10*((xx/W-.5)**2+(yy/H-.5)**2)*1.7+.05*blur(rng.standard_normal((H, W)), .8); v = paper*np.exp(-1.15*np.minimum(ink, 2.4))
    save('vtau', v[..., None]*np.array([1.0, .965, .90]))

def ring():
    "Electron neutrino: a ring of light on a wall of light sensors, soft at the edge because an electron scatters as it goes."
    img = np.zeros((H, W, 3), np.float32)
    cx, cy = 560, 430; n = 0
    for j in range(-1, 26):
        for i in range(-1, 33):
            x, y = i*38+(19 if j % 2 else 0), j*40.; u = (x-cx)*.93+(y-cy)*.18; w = (y-cy)*1.12-(x-cx)*.08
            d = np.hypot(u, w); a = np.arctan2(w, u); edge = 268
            hit = 1.05*np.exp(-((d-edge)/(20 if d > edge else 46))**2)*(.62+.38*np.cos(a-.6))+.14*np.exp(-(d/250)**2)+.05
            light = rng.poisson(hit*7)/7; early = np.clip(.5+.5*np.cos(a-.6)+rng.normal()*.10, 0, 1)
            col = np.array([1.0, .70, .30])*early+np.array([.42, .60, 1.0])*(1-early)
            R = 15; x0, x1, y0, y1 = max(int(x)-34, 0), min(int(x)+34, W), max(int(y)-34, 0), min(int(y)+34, H)
            if x0 >= x1 or y0 >= y1: continue
            px, py = xx[y0:y1, x0:x1]-x, yy[y0:y1, x0:x1]-y; q = np.hypot(px, py); disc = np.clip((R-q)*.8, 0, 1)
            glass = disc*(.045+.05*np.clip(-(px+py)/R, 0, 1)); rim = np.exp(-((q-R)/1.3)**2)*.07; spot = np.exp(-((px+5)**2+(py+6)**2)/7)*.12
            img[y0:y1, x0:x1] += (glass+rim+spot)[..., None]*np.array([.85, .92, 1.1])
            if light > .05: img[y0:y1, x0:x1] += (min(light, 1.5)*(disc*(.42+.5*np.exp(-(q/8)**2))+.16*np.exp(-(q/17)**2)))[..., None]*col
    img += np.array([.018, .020, .034]); img *= (1.06-.55*(((xx/W-.47)**2+(yy/H-.45)**2)))[..., None]
    img += (rng.standard_normal((H, W, 1))*.008); save('ve', 1-np.exp(-1.25*img))

def pair():
    "Tau: two of them made back to back and gone before the first wire. One leaves a single track, the other three."
    ink = np.zeros((H, W), np.float32); faint = np.zeros((H, W), np.float32); cx, cy = 600, 480; radii = [96+i*31 for i in range(12)]
    d = np.hypot(xx-cx, yy-cy); ang = np.arctan2(yy-cy, xx-cx)
    for i, r in enumerate(radii):
        cells = 22+i*5; faint += .34*np.exp(-((d-r)/.8)**2)*(np.cos(ang*cells*2) > -.2)
    faint += .75*np.exp(-((d-52)/1.6)**2)+.5*np.exp(-((d-61)/1.1)**2)+.8*np.exp(-((d-462)/2.0)**2)+.35*np.exp(-((d-446)/1.0)**2)
    for k in range(24):
        a = k*np.pi/12+.06; m = np.abs(np.sin(ang-a))*d; faint += .6*np.exp(-(m/.9)**2)*(d > 446)*(d < 462)*(np.cos(ang-a) > 0)
    def track(a, bend, last=12):
        pts = arc(cx, cy, a, 440, bend, .5)
        for x, y in pts[::2]: dot(ink, x+rng.normal()*.25, y+rng.normal()*.25, .85, .30)
        for r in radii[:last]:
            x, y = min(pts, key=lambda p: abs(np.hypot(p[0]-cx, p[1]-cy)-r)); dot(ink, x+rng.normal()*1.6, y+rng.normal()*1.6, 3.3, 1.7)
    track(2.80, .00035); track(-.62, -.0008); track(-.33, .0011); track(-.12, -.0004)
    for _ in range(34): r = radii[rng.integers(12)]; a = rng.random()*6.283; dot(ink, cx+np.cos(a)*r, cy+np.sin(a)*r, 2.6, .5+rng.random()*.6)
    v = (.905+.045*cloud(160)+.018*blur(rng.standard_normal((H, W)), 1.2)*2)[..., None]*np.array([1.0, .97, .90])
    v = v*np.exp(-faint[..., None]*np.array([.62, .50, .38])); v = v*np.exp(-np.minimum(ink, 1.8)[..., None]*np.array([.95, 1.75, 1.95])); save('tau', v)

def curve():
    """Charm: pairs of muons, by the mass of what they came from. Real events from CMS (CC0), CERN Open Data record 700,
    MuRun2010B.csv, column M, 2.6 to 3.6 GeV in steps of 0.02. The spike is J/psi: a charm quark and its antiquark."""
    d = json.load(open(COUNTS)); bins = d['bins']; top = max(bins)*1.04; x0, y0, w, h = 110, 806, 980, 690; b = w/len(bins); s = []
    for i, n in enumerate(bins):
        k = n/top*h; hot = 21 <= i <= 28; s.append(f'<rect x="{x0+i*b+1.2:.1f}" y="{y0-k:.1f}" width="{b-2.4:.1f}" height="{k:.1f}" fill="{"#b4470d" if hot else "#40362d"}"/>')
    ticks = ''.join(f'<path d="M{x0+(v-2.6)*w:.1f} {y0+8}v14" stroke="#40362d" stroke-width="3"/><text x="{x0+(v-2.6)*w:.1f}" y="{y0+66}" text-anchor="middle">{v}</text>' for v in (2.8, 3.0, 3.2, 3.4))
    lines = ''.join(f'<path d="M{x0} {y0-j*h/5:.1f}h{w}" stroke="#40362d" stroke-width="1" opacity=".16"/>' for j in range(1, 6))
    open(f'{OUT}/c.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><rect width="{W}" height="{H}" fill="#efe8da"/>{lines}<g font-family="Helvetica" font-size="38" fill="#40362d">{ticks}<text x="{x0+w}" y="{y0+66}" text-anchor="end">GeV</text></g><path d="M{x0-8} {y0+5}h{w+16}" stroke="#40362d" stroke-width="4"/>{"".join(s)}</svg>')

def shower():
    "Top: a pair of them, seen along the beam. Each falls apart at once; what is left is four sprays of tracks and one lone muon."
    rng2 = np.random.default_rng(11); img = np.zeros((H, W, 3), np.float32); cx, cy = 600, 480
    d = np.hypot(xx-cx, yy-cy); ang = np.arctan2(yy-cy, xx-cx)
    for r, v in ((30, .30), (58, .20), (92, .16), (150, .11), (210, .11), (270, .11), (330, .16)): img += (v*np.exp(-((d-r)/.9)**2))[..., None]*np.array([.75, .62, .50])
    def line(a, bend, length, col, r=1.15, v=.75):
        layer = np.zeros((H, W), np.float32)
        for x, y in arc(cx, cy, a, length, bend, .7): dot(layer, x, y, r, v)
        return np.minimum(layer, 1.6)[..., None]*np.array(col)
    amber, cream, coral = (1.0, .60, .20), (1.0, .88, .66), (1.0, .40, .24)
    jets = ((-.50, .10, 15, amber), (1.02, .12, 13, coral), (2.36, .09, 12, amber), (-2.28, .13, 14, coral)); towers = np.zeros(72)
    for a, spread, n, col in jets:
        for k in range(n):
            q = a+rng2.normal()*spread; img += line(q, rng2.normal()*.0011, 330, col if k % 3 else cream, 1.0+.5*rng2.random(), .30+.4*rng2.random()); towers[int((q % 6.2832)/6.2832*72)] += .4+rng2.random()
    for _ in range(26): img += line(rng2.random()*6.283, rng2.normal()*.010, 60+rng2.random()*230, (.62, .55, .52), .8, .22)
    img += line(3.02, .00012, 640, (1.0, .95, .84), 2.0, .85)
    for k in range(72):
        if towers[k] < .5: continue
        m = (d > 342)*(d < 342+min(towers[k], 4.2)*27)*(np.abs(((ang-(k+.5)*6.2832/72+3.1416) % 6.2832)-3.1416) < .036); img += (m*.80)[..., None]*np.array([1.0, .48, .16])
    img += (.9*np.exp(-(d/7)**2))[..., None]*np.array([1.0, .9, .7])
    img += np.array([.020, .015, .016])*(1.2-d/900)[..., None]; img += rng2.standard_normal((H, W, 1))*.006; save('t', 1-np.exp(-1.5*np.clip(img, 0, None)))

pick = sys.argv[3].split(',') if len(sys.argv) > 3 else ['vtau', 've', 'tau', 'c', 't']
for name, draw in (('vtau', emulsion), ('ve', ring), ('tau', pair), ('c', curve), ('t', shower)):
    if name in pick: draw()
