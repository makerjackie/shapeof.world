"""Second half: tone, threads and prominences. See corona.py."""
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from PIL import Image
img = np.load('sheet.npy'); NRAD, NA = img.shape; RMAX = 6.; STRIP = 64
rng = np.random.default_rng(8)
blur = lambda a, r, t: gaussian_filter1d(gaussian_filter1d(a, r, 0, mode='nearest'), t, 1, mode='wrap')
img = blur(img, 1.1, .9)
mean = gaussian_filter1d(img.mean(1), 6)[:, None]
ratio = img / mean
ratio = np.maximum(ratio, 1e-3)
lg = np.log(ratio)
# Threads: lift fine detail above the broad shape, as eclipse photographers do.
broad = blur(lg, 14, 16); fine = lg - blur(lg, 5, 5); mid = blur(lg, 5, 5) - broad
out = broad * .95 + mid * 1.15 + fine * 1.0
np.save('tone.npy', out)
v = 1 / (1 + np.exp(-out * 1.25))
top = np.clip(v * 255, 0, 255)

# Prominences: clumpy sheets and arches standing on the limb.
strip = np.zeros((STRIP, NA)); hgt = np.linspace(0, .12, STRIP)[:, None]; ang = np.arange(NA) / NA * 360
noise = lambda sr, st: (lambda n: n / n.std())(blur(rng.normal(size=(STRIP, NA)), sr, st))
n1, n2 = noise(5, 5), noise(2, 2)
for centre, width, tall, power in [(68, 3.0, .062, 1.), (74.5, 1.6, .035, .8), (103, 4.2, .040, .9), (121, 1.2, .078, .75), (236, 2.4, .055, 1.), (262, 5.5, .034, .9), (291, 1.7, .070, .85), (318, 2.2, .026, .7), (205, 1.4, .022, .6), (31, 1.6, .02, .6)]:
    d = (ang - centre + 180) % 360 - 180
    lean = d - hgt * 60 * np.sin(centre)
    env = np.exp(-(lean / width) ** 2 * 1.4)
    ceiling = tall * (env * (1 + .28 * n1))
    body = 1 / (1 + np.exp((hgt - ceiling) / .0032))
    arch = np.exp(-((np.hypot(lean / width, hgt / tall * 1.15) - .86) / .16) ** 2)
    strip += power * env ** .4 * np.clip(body * (.62 + .30 * n2 + .22 * n1), 0, 1.4) * .75 + power * arch * .5 * np.clip(.7 + .4 * n2, 0, 2)
strip = np.clip(blur(strip, .7, .7), 0, 1)
strip += np.exp(-(hgt / .0045) ** 2) * (.72 + .10 * noise(1, 2.5)[:1])
full = np.concatenate([top, np.clip(strip, 0, 1) * 255], 0).astype(np.uint8)
Image.fromarray(full).save('corona.png')

# A flat picture, only to look at.
n = 1100; yy, xx = np.mgrid[0:n, 0:n]; s = 5.2; x = (xx - n / 2) / n * 2 * s; y = -(yy - n / 2) / n * 2 * s
r = np.hypot(x, y); a = (np.arctan2(-x, y) / (2 * np.pi)) % 1 * NA; b = np.log(np.maximum(r, 1)) / np.log(RMAX) * NRAD
from scipy.ndimage import map_coordinates
q = map_coordinates(np.concatenate([top, top[:, :1]], 1), [np.clip(b, 0, NRAD - 1), a], order=1) / 255
e = -np.log(1 / np.clip(q, .004, .996) - 1) / 1.25
base = 2.99 * r ** -16. + 1.425 * r ** -7. + .0532 * r ** -2.5
flat = (.50 * r ** -8. + .55 * r ** -3.4) * 1.15
lum = flat * np.exp(e * 1.0)
h = (r - 1) / .12 * STRIP
pr = np.where((r >= 1) & (r < 1.118), map_coordinates(np.concatenate([strip, strip[:, :1]], 1), [np.clip(h, 0, STRIP - 1), a], order=1), 0)
lum = np.where(r < 1.0, 0, lum); tone = lambda c: 1 - np.exp(-c * 1.35)
rgb = np.stack([tone(lum * .97 + pr * 1.6), tone(lum * .985 + pr * .28), tone(lum * 1.02 + pr * .55)], -1)
Image.fromarray((np.clip(rgb, 0, 1) ** (1 / 1.9) * 255).astype(np.uint8)).save('corona-look.jpg', quality=90)
