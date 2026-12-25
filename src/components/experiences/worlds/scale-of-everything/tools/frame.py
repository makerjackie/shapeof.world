"""The one direction of the whole journey: straight down on HOME at 16:40 on 25 July 2026 (08:40 UTC). Which way everything in the sky lies in that picture."""
import numpy as np
LAT, LON = np.radians(30.24065), np.radians(120.13987); JD = 2461246.5 + 8.6667 / 24   # 25 July 2026, 08:40 UTC
T = (JD - 2451545.0) / 36525; gmst = np.radians((280.46061837 + 360.98564736629 * (JD - 2451545.0)) % 360); lst = gmst + LON
# Precession from J2000 to the day (IAU 1976), then the turning globe.
z = np.radians(np.array([2306.2181 * T, 2306.2181 * T, 2004.3109 * T]) / 3600); c, s = np.cos, np.sin
Rz = lambda a: np.array([[c(a), s(a), 0], [-s(a), c(a), 0], [0, 0, 1]]); Ry = lambda a: np.array([[c(a), 0, -s(a)], [0, 1, 0], [s(a), 0, c(a)]])
PREC = Rz(-z[1]) @ Ry(z[2]) @ Rz(-z[0])
up = np.array([c(LAT) * c(lst), c(LAT) * s(lst), s(LAT)]); east = np.array([-s(lst), c(lst), 0]); north = np.cross(up, east)
VIEW = np.stack([east, north, up]) @ PREC      # J2000 equatorial -> picture (x right = east, y up = north, z towards the eye)
eps = np.radians(23.4392911); ECL = np.array([[1, 0, 0], [0, c(eps), -s(eps)], [0, s(eps), c(eps)]])   # ecliptic -> equatorial
def eq(ra, dec): ra, dec = np.radians(ra), np.radians(dec); return np.stack([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)], -1)
def look(ra, dec, d=1.): return (eq(np.asarray(ra, float), np.asarray(dec, float)) * np.asarray(d)[..., None]) @ VIEW.T
GC, NGP = VIEW @ eq(266.40499, -28.93617), VIEW @ eq(192.85948, 27.12825); GY = np.cross(NGP, GC)   # galactic x (to the centre), z (north pole), y (l = 90)
def sun_ra(jd): n = jd - 2451545.0; g = np.radians(357.528 + .9856003 * n); L = np.radians(280.460 + .9856474 * n + 1.915 * np.sin(g) + .020 * np.sin(2 * g)); return L
L = sun_ra(JD); e2 = np.radians(23.4393 - .0130 * T); SUN = np.stack([east, north, up]) @ np.array([c(L), c(e2) * s(L), s(e2) * s(L)])
if __name__ == '__main__':
    print('LST h', np.degrees(lst) / 15 % 24); print('to galactic centre', GC.round(3), 'pole', NGP.round(4), 'tilt', np.degrees(np.arccos(NGP[2])).round(2)); print('sun', SUN.round(4), 'altitude', np.degrees(np.arcsin(SUN[2])).round(1), 'azimuth', (np.degrees(np.arctan2(SUN[0], SUN[1])) % 360).round(1)); print('ecliptic pole', (VIEW @ ECL @ np.array([0, 0, 1])).round(3)); print('VIEW', (VIEW @ ECL).round(6).tolist())
