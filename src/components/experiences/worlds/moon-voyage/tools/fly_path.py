"""Works out Apollo 11's outbound and homeward coasts between Earth and Moon.

Start and end are the positions in the Apollo 11 Mission Report (MSC-00171, tables 7-II and 7-VII). Gravity of the Earth
(with its bulge), the Moon and the Sun acts on the ship; the start velocity is adjusted until the ship
arrives at the reported place at the reported time. Prints how far the speeds, altitudes and burns are from the
report and writes path.json. Needs numpy.    python3 fly_path.py path.json
"""
import json, sys
import numpy as np
RAD = np.pi / 180
MU_E, MU_M, MU_S = 398600.4418, 4902.8001, 1.32712440018e11
R_E, R_M, J2 = 6378.137, 1737.4, 1.08262668e-3
FT, NM = 0.0003048, 1.852
JD0 = 2440418.5 + (13 + 32 / 60) / 24          # liftoff, 16 July 1969 13:32:00 UT
DT = 39.5 / 86400                               # TT - UT in 1969

def rx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, s], [0, -s, c]])
def ry(a): c, s = np.cos(a), np.sin(a); return np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
def rz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
def cent(t): return (JD0 + DT + t / 86400 - 2451545.0) / 36525
def precess(T):
    """From the mean equator of date to that of J2000."""
    a = 1 / 3600 * RAD; z = (2306.2181 * T + 0.30188 * T * T) * a; ze = (2306.2181 * T + 1.09468 * T * T) * a; th = (2004.3109 * T - 0.42665 * T * T) * a
    return (rz(-ze) @ ry(th) @ rz(-z)).T
P0 = precess(cent(100000)); EPS = 23.4393 * RAD - 0.01300417 * cent(0) * RAD
ofdate = P0 @ rx(-EPS)

# Meeus, Astronomical Algorithms, table 47: the largest terms.
L = [(0,0,1,0,6288774,-20905355),(2,0,-1,0,1274027,-3699111),(2,0,0,0,658314,-2955968),(0,0,2,0,213618,-569925),(0,1,0,0,-185116,48888),(0,0,0,2,-114332,-3149),(2,0,-2,0,58793,246158),(2,-1,-1,0,57066,-152138),(2,0,1,0,53322,-170733),(2,-1,0,0,45758,-204586),(0,1,-1,0,-40923,-129620),(1,0,0,0,-34720,108743),(0,1,1,0,-30383,104755),(2,0,0,-2,15327,10321),(0,0,1,2,-12528,0),(0,0,1,-2,10980,79661),(4,0,-1,0,10675,-34782),(0,0,3,0,10034,-23210),(4,0,-2,0,8548,-21636),(2,1,-1,0,-7888,24208),(2,1,0,0,-6766,30824),(1,0,-1,0,-5163,-8379),(1,1,0,0,4987,-16675),(2,-1,1,0,4036,-12831),(2,0,2,0,3994,-10445),(4,0,0,0,3861,-11650),(2,0,-3,0,3665,14403),(0,1,-2,0,-2689,-7003),(2,0,-1,2,-2602,0),(2,-1,-2,0,2390,10056),(1,0,1,0,-2348,6322),(2,-2,0,0,2236,-9884)]
B = [(0,0,0,1,5128122),(0,0,1,1,280602),(0,0,1,-1,277693),(2,0,0,-1,173237),(2,0,-1,1,55413),(2,0,-1,-1,46271),(2,0,0,1,32573),(0,0,2,1,17198),(2,0,1,-1,9266),(0,0,2,-1,8822),(2,-1,0,-1,8216),(2,0,-2,-1,4324),(2,0,1,1,4200),(2,1,0,-1,-3359),(2,-1,-1,1,2463),(2,-1,0,1,2211),(2,-1,-1,-1,2065)]
def angles(T):
    return [x * RAD for x in (218.3164477 + 481267.88123421 * T - 0.0015786 * T * T, 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T, 357.5291092 + 35999.0502909 * T, 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T, 93.2720950 + 483202.0175233 * T - 0.0036539 * T * T)]
def moon(t):
    T = cent(t); Lp, D, M, Mp, F = angles(T); E = 1 - 0.002516 * T; l = r = b = 0
    for d, m, mp, f, sl, sr in L: a = d * D + m * M + mp * Mp + f * F; k = E ** abs(m); l += k * sl * np.sin(a); r += k * sr * np.cos(a)
    for d, m, mp, f, sb in B: b += E ** abs(m) * sb * np.sin(d * D + m * M + mp * Mp + f * F)
    A1, A2, A3 = (119.75 + 131.849 * T) * RAD, (53.09 + 479264.29 * T) * RAD, (313.45 + 481266.484 * T) * RAD
    l += 3958 * np.sin(A1) + 1962 * np.sin(Lp - F) + 318 * np.sin(A2)
    b += -2235 * np.sin(Lp) + 382 * np.sin(A3) + 175 * np.sin(A1 - F) + 175 * np.sin(A1 + F) + 127 * np.sin(Lp - Mp) - 115 * np.sin(Lp + Mp)
    l = Lp + l * 1e-6 * RAD; b *= 1e-6 * RAD; r = 385000.56 + r / 1000
    return ofdate @ (r * np.array([np.cos(b) * np.cos(l), np.cos(b) * np.sin(l), np.sin(b)]))
def sun(t):
    T = cent(t); M = (357.52911 + 35999.05029 * T) * RAD; l = (280.46646 + 36000.76983 * T) * RAD + ((1.914602 - 0.004817 * T) * np.sin(M) + 0.019993 * np.sin(2 * M)) * RAD
    r = 1.000001018 * (1 - 0.016709 ** 2) / (1 + 0.016709 * np.cos(M)) * 149597870.7; return ofdate @ (r * np.array([np.cos(l), np.sin(l), 0]))
def gmst(t):
    jd = JD0 + t / 86400; T = (jd - 2451545) / 36525; return ((280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T) % 360) * RAD
def moonframe(t):
    """Rows: the Moon's own axes (IAU 2009, main terms)."""
    d = JD0 + DT + t / 86400 - 2451545; T = d / 36525; E = [x * RAD for x in (125.045 - 0.0529921 * d, 250.089 - 0.1059842 * d, 260.008 + 13.0120009 * d, 176.625 + 13.3407154 * d, 357.529 + 0.9856003 * d, 311.589 + 26.4057084 * d, 134.963 + 13.0649930 * d)]
    s, c = np.sin, np.cos
    a = 269.9949 + 0.0031 * T - 3.8787 * s(E[0]) - 0.1204 * s(E[1]) + 0.07 * s(E[2]) - 0.0172 * s(E[3])
    e = 66.5392 + 0.0130 * T + 1.5419 * c(E[0]) + 0.0239 * c(E[1]) - 0.0278 * c(E[2]) + 0.0068 * c(E[3])
    w = 38.3213 + 13.17635815 * d - 1.4e-12 * d * d + 3.5610 * s(E[0]) + 0.1208 * s(E[1]) - 0.0642 * s(E[2]) + 0.0158 * s(E[3]) + 0.0252 * s(E[4]) - 0.0066 * s(E[5]) - 0.0047 * s(E[6])
    return rz(w * RAD) @ rx((90 - e) * RAD) @ rz((90 + a) * RAD)

def push(t, r, bodies):
    m, s = bodies; q = r @ r; n = np.sqrt(q); a = -MU_E * r / n ** 3
    zz = 5 * r[2] ** 2 / q; a = a - 1.5 * J2 * MU_E * R_E ** 2 / n ** 5 * r * np.array([1 - zz, 1 - zz, 3 - zz])
    for mu, b in ((MU_M, m), (MU_S, s)): d = b - r; a = a + mu * (d / np.linalg.norm(d) ** 3 - b / np.linalg.norm(b) ** 3)
    return a
# positions of Moon and Sun every 200 s, joined by cubics
G = np.arange(9000, 706001, 200.0); MG = np.array([moon(t) for t in G]); SG = np.array([sun(t) for t in G])
def look(tab, t):
    x = (t - G[0]) / 200; i = int(np.clip(np.floor(x), 1, len(G) - 3)); f = x - i; p = tab[i - 1:i + 3]
    return p[1] + f / 2 * (p[2] - p[0] + f * (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3] + f * (3 * (p[1] - p[2]) + p[3] - p[0])))
def fly(r, v, t, t1, keep=None):
    kicks = [(16802.0, 19.7 * FT), (96300.0, 20.9 * FT)] if t1 > 20000 else []
    kicks = [k for k in kicks if t < k[0] < t1]; out = []
    while t < t1 - 1e-6:
        dm = np.linalg.norm(r - look(MG, t)); n = np.linalg.norm(r); h = min(600.0, 0.02 * min(np.sqrt(n ** 3 / MU_E), np.sqrt(dm ** 3 / 4902.8))); h = min(h, t1 - t)
        if kicks: h = min(h, kicks[0][0] - t)
        if keep is not None: out.append((t, r.copy(), v.copy()))
        b0, b1, b2 = [(look(MG, x), look(SG, x)) for x in (t, t + h / 2, t + h)]
        k1 = push(t, r, b0); r2 = r + v * h / 2; v2 = v + k1 * h / 2; k2 = push(t, r2, b1); r3 = r + v2 * h / 2; v3 = v + k2 * h / 2; k3 = push(t, r3, b1); r4 = r + v3 * h; v4 = v + k3 * h; k4 = push(t, r4, b2)
        r = r + h / 6 * (v + 2 * v2 + 2 * v3 + v4); v = v + h / 6 * (k1 + 2 * k2 + 2 * k3 + k4); t += h
        # The first small burn drew away from the empty third stage; the direction of both is not in the table, so they push along the path.
        if kicks and abs(t - kicks[0][0]) < 1e-6: k = kicks.pop(0); v = v + v / np.linalg.norm(v) * k[1] * (-1 if k[0] < 5e4 else -1)
    if keep is not None: out.append((t, r.copy(), v.copy())); keep.extend(out)
    return r, v

T0 = 2 * 3600 + 50 * 60 + 13.03; T1 = 75 * 3600 + 49 * 60 + 50.37
def launchpoint(t, lat, lon, alt, speed, fpa, head):
    th = gmst(t) + lon * RAD; la = lat * RAD; up = np.array([np.cos(la) * np.cos(th), np.cos(la) * np.sin(th), np.sin(la)]); east = np.array([-np.sin(th), np.cos(th), 0]); north = np.cross(up, east)
    return P0 @ (up * (6378.137 - 21.38 * np.sin(la) ** 2 + alt)), P0 @ (speed * (np.sin(fpa * RAD) * up + np.cos(fpa * RAD) * (np.cos(head * RAD) * north + np.sin(head * RAD) * east)))
# Homeward coast. MSC-00171, tables 7-II and 7-VII. Adjust each leg's
# departure velocity to pass through the measured midcourse fix and entry.
def unit(a):
    return a / np.linalg.norm(a)

def position(t, latitude, longitude, altitude):
    ra, dec = gmst(t) + longitude * RAD, latitude * RAD
    # Geodetic latitude above the reference ellipsoid.
    e2 = .00669438
    d = R_E / np.sqrt(1 - e2 * np.sin(dec)**2)
    return P0 @ np.array([(d + altitude) * np.cos(dec) * np.cos(ra),
                          (d + altitude) * np.cos(dec) * np.sin(ra),
                          (d * (1 - e2) + altitude) * np.sin(dec)])

def lunar(t, lat, lon):
    a, b = lat * RAD, lon * RAD
    return moonframe(t).T @ np.array([np.cos(a) * np.cos(b), np.cos(a) * np.sin(b), np.sin(a)])

def shoot(a, v, target, left, right, keep):
    for iteration in range(15):
        end, _ = fly(a, v, left, right)
        residual = target - end
        error = np.linalg.norm(residual)
        print(iteration, 'miss', round(float(error), 4), 'km')
        if error < .01:
            return fly(a, v, left, right, keep), v
        jac = np.array([(fly(a, v + e * 1.e-7, left, right)[0] - end)/1.e-7 for e in np.eye(3)]).T
        delta = np.linalg.solve(jac, residual)
        v = v + delta * min(1., .12 / np.linalg.norm(delta))
    raise RuntimeError('return aim did not converge')

def home():
    start = 135*3600 + 26*60 + 13.69
    fix = 150*3600 + 30*60 + 2.4
    split = 194*3600 + 49*60 + 12.7
    entry = 195*3600 + 3*60 + 5.7
    u = lunar(start, .50, 154.02)
    # The printed cutoff row says 154.02 E, 8589 ft/s (some OCR editions transpose digits).
    previous = lunar(start-151.41, -.16, 164.02)
    along = unit(u * np.dot(u, previous) - previous)
    drift = (moon(start+1) - moon(start-1)) / 2
    angle = 5.13 * RAD
    place = moon(start) + (R_M + 58.1 * NM) * u
    guess = drift + (8589 * FT) * (np.cos(angle)*along + np.sin(angle)*u)
    # Replace the 10-second correction with an impulse at the middle
    # of the reported before/after fixes, which are rounded to .01 deg.
    middle = position(fix, -13.16, -37.81, 169083.9 * NM)
    end = position(entry, -3.19, 171.96, 400000 * FT)
    trace = []
    (_, vin), v0 = shoot(place, guess, middle, start, fix, trace)
    print('departure speed', np.linalg.norm(v0 - drift)/FT, 'vs 8589 ft/s')
    print('fix speed', np.linalg.norm(vin)/FT, 'vs 4075 ft/s')
    trace.pop()
    (_, final), vout = shoot(middle, vin, end, fix, entry, trace)
    print('correction', np.linalg.norm(vout-vin)/FT, 'vs 4.8 ft/s')
    print('entry speed', np.linalg.norm(final)/FT, 'vs 36194.4 ft/s')
    print('entry angle', np.arcsin(unit(end) @ unit(final))/RAD, 'vs -6.48 deg')
    r, v = fly(middle, vout, fix, split)
    print('SM sep', (np.linalg.norm(r)-6371)/NM, 'vs 1778.3 nmi,', np.linalg.norm(v)/FT, 'vs 29615.5 ft/s')
    assert abs(np.linalg.norm(v0 - drift)/FT - 8589) < 2
    assert abs(np.linalg.norm(final)/FT - 36194.4) < 1
    assert abs(np.arcsin(unit(end) @ unit(final))/RAD + 6.48) < .03
    out, last = [], None
    for t, r, v in trace:
        if last:
            dt = t - last[0]
            angle = np.arccos(np.clip(unit(v) @ unit(last[1]), -1, 1))/RAD
            variation = abs(np.linalg.norm(v)/np.linalg.norm(last[1]) - 1.)
            if dt < 5200 and angle < 2.4 and variation < .036 and t != fix and t != entry:
                continue
        out.append([round(float(t), 2), *[round(float(x), 2) for x in r], *[round(float(x), 6) for x in v]])
        last = t, v
    return out

r0, v0 = launchpoint(T0, 9.9204, -164.8373, 180.581 * NM, 35545.6 * FT, 7.367, 60.073)
def aim(): la, lo = -1.578 * RAD, -169.58 * RAD; return moon(T1) + moonframe(T1).T @ ((R_M + 86.7 * NM) * np.array([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)]))
goal = aim(); start = v0.copy(); first, _ = fly(r0, v0, T0, T1); print('unadjusted miss, km', np.round(np.linalg.norm(first - goal)), 'from the Moon', np.round(np.linalg.norm(first - moon(T1))))
# The path bends sharply close to the Moon, so its pull is switched on in steps while the aim is kept.
full = MU_M
for part in (0, 0.02, 0.05, 0.1, 0.18, 0.28, 0.4, 0.52, 0.64, 0.76, 0.88, 1):
    MU_M = full * part
    for step in range(12):
        end, _ = fly(r0, v0, T0, T1); miss = end - goal
        if np.linalg.norm(miss) < 0.05: break
        J = np.array([(fly(r0, v0 + 1e-7 * e, T0, T1)[0] - end) / 1e-7 for e in np.eye(3)]).T; v0 = v0 + np.linalg.solve(J, -miss)
    print('pull', part, 'miss km', round(float(np.linalg.norm(miss)), 3))
print('start velocity changed by m/s', np.round((v0 - start) * 1000, 2), 'of', round(float(np.linalg.norm(start) * 1000), 1))
keep = []; _, v1 = fly(r0, v0, T0, T1, keep); T = np.array([k[0] for k in keep]); R = np.array([k[1] for k in keep]); V = np.array([k[2] for k in keep])
def at(t): i = np.searchsorted(T, t) - 1; i = int(np.clip(i, 0, len(T) - 2)); return fly(R[i], V[i], T[i], t) if t > T[i] else (R[i], V[i])
for name, t, alt, sp in (('CSM leaves third stage', 11723, 3815.19, 24962.5), ('docked', 12243.7, 5317.6, 22662.5), ('before evasive burn', 16801, 16620.8, 14680), ('before correction', 96298, 109475.3, 5025)):
    r, v = at(t); print(f'{name}: altitude {(np.linalg.norm(r) - 6371) / NM:.0f} nmi (report {alt}), speed {np.linalg.norm(v) / FT:.0f} ft/s (report {sp})')
dm = (moon(T1 + 1) - moon(T1 - 1)) / 2; rel = v1 - dm; n = goal - moon(T1); print(f'arrival speed at the Moon {np.linalg.norm(rel) / FT:.0f} ft/s (report 8250), angle {np.degrees(np.arcsin(rel @ n / np.linalg.norm(rel) / np.linalg.norm(n))):.2f} (report -9.99)')
print('Moon distance at arrival', np.linalg.norm(moon(T1)), 'at landing', np.linalg.norm(moon(369939.9)), 'travelled km', round(float(np.sum(np.linalg.norm(np.diff(R, axis=0), axis=1)))))
s = moonframe(369939.9) @ (sun(369939.9) - moon(369939.9)); s /= np.linalg.norm(s); la, lo = 0.6875 * RAD, 23.433 * RAD; up = np.array([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)]); east = np.array([-np.sin(lo), np.cos(lo), 0]); north = np.cross(up, east)
print('Sun at the landing site: height', np.degrees(np.arcsin(s @ up)), 'azimuth', np.degrees(np.arctan2(s @ east, s @ north)), 'below longitude', np.degrees(np.arctan2(s[1], s[0])), np.degrees(np.arcsin(s[2])))
for t, w in ((T1, 'LOI'), (274547, 'Earthrise ~')): s = moonframe(t) @ (sun(t) - moon(t)); print(w, 'Sun over longitude', np.degrees(np.arctan2(s[1], s[0])))
sh = [t for t in np.arange(200000, T1, 60) if (lambda r, m, s: np.degrees(np.arccos(((m - r) @ (s - r)) / np.linalg.norm(m - r) / np.linalg.norm(s - r))) < np.degrees(np.arcsin(min(1, R_M / np.linalg.norm(m - r)))))(at(t)[0], moon(t), sun(t))]
print('in the Moon\'s shadow, hours', (sh[0] / 3600, sh[-1] / 3600) if sh else None)
# Fewer points where the path is straight.
pick = [0]
for i in range(1, len(T)):
    a, b = V[pick[-1]], V[i]; c = np.degrees(np.arccos(np.clip(a @ b / np.linalg.norm(a) / np.linalg.norm(b), -1, 1)))
    if c > 3 or T[i] - T[pick[-1]] > 9000 or abs(np.linalg.norm(b) / np.linalg.norm(a) - 1) > 0.06: pick.append(i)
pick.append(len(T) - 1); print('points', len(pick))
rows = [[round(float(T[i]), 1), *[round(float(x), 1) for x in R[i]], *[round(float(x), 5) for x in V[i]]] for i in pick]
moons = [[t, *[round(float(x)) for x in moon(t)]] for t in range(0, 705601, 14400)]
json.dump({'ship': rows, 'home': home(), 'moon': moons, 'sun': [[round(float(x), 5) for x in sun(t) / np.linalg.norm(sun(t))] for t in (0, 388800, 705600)]}, open(sys.argv[1], 'w'), separators=(',', ':'))
