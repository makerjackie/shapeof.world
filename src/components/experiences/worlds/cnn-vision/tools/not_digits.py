"""Shows the network things that are not digits and counts how sure it sounds. Letters are drawn with handwriting-like fonts of the computer; nothing is kept."""
import argparse, glob, numpy as np, torch, torch.nn.functional as F
from PIL import Image, ImageDraw, ImageFont
p = argparse.ArgumentParser(); p.add_argument('--run', required=True); a = p.parse_args()
run = torch.load(a.run, weights_only=False); parts = run['keep'][-1][1]; c, k3 = run['c'], run['k3']
W = [torch.tensor(q.astype(np.float32) * s[:, None]) for q, s, _ in parts]; B = [torch.tensor(b) for _, _, b in parts]
def shares(x):
    x = F.max_pool2d(F.relu(F.conv2d(x, W[0].reshape(c[0], 1, 5, 5), B[0], padding=2)), 2); x = F.max_pool2d(F.relu(F.conv2d(x, W[1].reshape(c[1], c[0], 5, 5), B[1], padding=2)), 2)
    x = F.relu(F.conv2d(x, W[2].reshape(c[2], c[1], k3, k3), B[2], padding=k3 // 2)).amax((2, 3)); return F.softmax(x @ W[3].T + B[3], 1)
fonts = [f for n in ('Bradley Hand', 'Noteworthy', 'ChalkboardSE', 'Chalkduster', 'Comic Sans MS', 'MarkerFelt', 'SnellRoundhand', 'Trattatello') for f in glob.glob(f'/System/Library/Fonts/**/{n}.tt*', recursive=True)]
def sheet(ch, font):
    im = Image.new('L', (280, 280)); f = ImageFont.truetype(font, 220); x0, y0, x1, y1 = f.getbbox(ch); k = 200 / max(x1 - x0, y1 - y0); f = ImageFont.truetype(font, int(220 * k)); x0, y0, x1, y1 = f.getbbox(ch)
    ImageDraw.Draw(im).text((140 - (x0 + x1) / 2, 140 - (y0 + y1) / 2), ch, fill=255, font=f); return np.asarray(im.resize((28, 28), Image.BOX), np.float32) / 255
def tell(name, chars):
    x = torch.tensor(np.array([sheet(ch, f) for ch in chars for f in fonts]))[:, None]; s = shares(x); top, who = s.max(1)
    print(f'{name}: {len(x)} pictures, middle top share {top.median():.2f}, at least 90%: {(top >= .9).float().mean():.2f}, at least 70%: {(top >= .7).float().mean():.2f}'); return top.reshape(len(chars), -1), who.reshape(len(chars), -1)
print(len(fonts), 'fonts'); d, w = tell('digits', '0123456789'); print('  digits read right', float((w == torch.arange(10)[:, None]).float().mean()))
upper = 'ABCDEFGHJKLMNPQRTUVWXY'; t, w = tell('capital letters without I O S Z', upper); print('  ' + ' '.join(f'{ch}:{int(torch.mode(w[i])[0])}({t[i].median():.2f})' for i, ch in enumerate(upper)))
lower = 'acdefhkmnprtuvwxy'; t, w = tell('small letters', lower); print('  ' + ' '.join(f'{ch}:{int(torch.mode(w[i])[0])}({t[i].median():.2f})' for i, ch in enumerate(lower)))
b = shares(torch.zeros(1, 1, 28, 28))[0]; print('blank', [round(float(v), 3) for v in b]); g = torch.Generator().manual_seed(1); n = shares((torch.rand(500, 1, 28, 28, generator=g) > .8).float()); print('noise: middle top share', float(n.max(1)[0].median()), 'mostly', int(torch.mode(n.argmax(1))[0]))
