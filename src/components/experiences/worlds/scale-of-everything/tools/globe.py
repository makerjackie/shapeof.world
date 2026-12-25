"""The globe's two pictures for the page: land and sea by day, and lights, clouds and water in one."""
import sys, os; from PIL import Image
out = sys.argv[1]
for name, q in (('earth-day', 86), ('earth-more', 86)):
    a = Image.open(f'p/{name}.png').convert('RGB')
    for size, tail in ((min(2048, a.width), ''), (1024, '-s')): a.resize((size, size), Image.LANCZOS).save(f'{out}/{name}{tail}.webp', quality=q, method=6); print(name, size, os.path.getsize(f'{out}/{name}{tail}.webp') // 1024, 'KB')
