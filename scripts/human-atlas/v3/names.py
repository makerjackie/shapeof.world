# Names of the reference parts: our own table, because some labels in the source list are mixed up (an artery labelled as a vein, a heart vessel as a lung vessel).
import re, os, csv
HERE = os.path.dirname(os.path.abspath(__file__)); T = {a: (b, c) for a, b, c in (l.strip().split('|') for l in open(HERE + '/hra-names.txt') if l.strip())}; BR = {a: (b, c, d) for a, b, c, d in (l.strip().split('|') for l in open(HERE + '/brain-names.txt') if l.strip())}
ORD = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(); NUM = '一二三四五六七八九十'; num = lambda n: NUM[n - 1] if n <= 10 else '十' + NUM[n - 11]
WRONG = re.compile('anterior_descending|superior_rectal_vein|inferior_mesenteric_vein')
def ids(sex): return {r[0]: r[1] for r in csv.reader(open(f"{os.environ['HUMAN_ATLAS_DATA']}/hra/{sex}.csv")) if len(r) > 1 and not WRONG.search(r[0])}
def split(n):
    k = re.sub(r'^VH_[FM]_', '', n); s = 'left' if re.search(r'(^|_)(left|L)(_|$)', k) else 'right' if re.search(r'(^|_)(right|R)(_|$)', k) else ''
    k = re.sub(r'(?<=_)(left|right|L|R)_|^(left|right|L|R)_|_(left|right|L|R)$', '', k); k = re.sub(r'_(left|right|L|R)(?=_|$)', '', k); return k, s
def side(s, en, zh): return (f'{s} {en}' if s and not re.search('left|right', en) else en), (({'left': '左', 'right': '右'}[s] + zh) if s and not re.search('[左右]', zh) else zh)
def name(n):
    """English name, Chinese name (None: the page's own dictionary knows it), group for colouring"""
    if n.startswith('Allen_') or n == 'VH_F_optic_chiasm':
        k = re.sub('^Allen_|_[LR]$', '', n)
        if n == 'VH_F_optic_chiasm': return 'optic chiasm', '视交叉', 'white'
        en, zh, g = BR[k]; return en, zh, g
    k, s = split(n)
    if k == 'round_ligament_of_uterus': s = {'left': 'right', 'right': 'left'}[s]  # the source has these two the wrong way round: its "left" one lies on her right
    for key in (k, re.sub(r'_[a-k]$', '', k)):
        if key in T: return (*side(s, *T[key]), '')
    m = re.match(r'(\w+)_(cervical|thoracic|lumbar|sacral)_spinal_cord_segment$', k.replace('eigth', 'eighth')) or None
    if m: i = ORD.index(m[1]) + 1; return f'{m[1]} {m[2]} segment of spinal cord', f"脊髓{ {'cervical': '颈', 'thoracic': '胸', 'lumbar': '腰', 'sacral': '骶'}[m[2]]}段第{num(i)}节", ''
    m = re.match(r'C(\d)_segment_of_cervical_spinal_cord', k)
    if m: return f'{ORD[int(m[1]) - 1]} cervical segment of spinal cord', f'脊髓颈段第{num(int(m[1]))}节', ''
    if k.startswith('nucleus_pulposus'): return 'core of ' + k[len('nucleus_pulposus_of_'):].replace('_', ' '), None, 'core'
    if k.startswith('intervertebral_disk_of'): return k.replace('_', ' '), None, ''
    raise KeyError(n + ' -> ' + k)
