# Puts both bodies together: every piece with its name, system and origin. Origins: own = the person's own scan or reference organ, moved = own bones set into the pose,
# mirrored = right arm from the left, bent = adapted from the male figure, drawn = made for this page.
from geo import *; import re, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from names import name, ids
from pairs import PAIRS, ORD
from wall import push
MOVE = [(r'^(left |right )?(fibularis|subscapularis|tibialis|levator scapulae)|pharyngeal constrictor|palatopharyngeus|salpingopharyngeus|stylopharyngeus', 'muscular'), (r'iliotibial tract|flexor retinaculum|costal cartilage|intervertebral disk', 'connective'), (r'^hepatovenous segment', 'digestive'), (r'lateral ventricle|third ventricle|fourth ventricle|interventricular foramen|choroid plexus of cerebral', 'nervous'), (r'lacrimal bone|inferior nasal concha', 'skeletal')]
def system(m):
    for r, s in MOVE:
        if re.search(r, m['name'], re.I): return s
    return m['system']
M, W, P, H, OWN = load('male'), load('warped'), load('pose2'), load('hra-female'), load('f-own')
# ---- him: the published figure, the lungs of the Visible Human Male, shorts
him = [{'name': m['name'], 'concept': m['concept'], 'id': m['id'], 'system': system(m), 'origin': 'own', 'pos': m['pos'], 'idx': m['idx']} for m in M]

# The source has these two the wrong way round: its "left" one lies on his right. The shapes change places; names and numbers stay.
l, r = [next(m for m in him if m['name'] == f'Brachium of {k} superior colliculus') for k in ('left', 'right')]
if l['pos'][:, 0].mean() < r['pos'][:, 0].mean(): l['pos'], r['pos'], l['idx'], r['idx'] = r['pos'], l['pos'], r['idx'], l['idx']
skin = [m for m in him if m['name'] == 'Skin'][0]; skin['w'] = np.load(D + '/cache/m-covered.npy').astype(float); I = ids('male')
for m in load('male-lungs'): en, zh, _ = name(m['name']); him.append({'name': en, 'zh': zh, 'concept': I.get(m['name'], ''), 'id': m['name'], 'system': 'respiratory', 'origin': 'bent', 'pos': m['pos'], 'idx': m['idx']})
for m in load('m-dress'): him.append({'name': m['name'], 'zh': '短裤', 'concept': '', 'id': 'drawn-shorts', 'system': 'clothing', 'origin': 'drawn', 'pos': m['pos'], 'idx': m['idx']})
# ---- her
her, I = [], ids('female'); add = lambda **k: her.append(k)
add(name='Skin', concept='FMA7163', id='VH_F_skin', system='integumentary', origin='own', pos=OWN[0]['pos'], idx=OWN[0]['idx'], w=np.load(D + '/cache/f-covered.npy').astype(float))
for m in load('f-dress'): add(name=m['name'], zh={'Shorts': '短裤', 'Top': '背心', 'Hair of head': '头发', 'Eyebrow': '眉毛'}[m['name']], concept='', id='drawn-' + m['name'].lower().replace(' ', '-'), system='clothing' if m['name'] in ('Shorts', 'Top') else 'integumentary', origin='drawn', pos=m['pos'], idx=m['idx'])
cid = {m['name'].lower(): m['concept'] for m in M}; cap = lambda s: s[0].upper() + s[1:]
SPECIAL = {'SKULL_CRANIAL_MAXILLA': ('Skull without the lower jaw', '头骨（不含下颌）', 'FMA46565'), 'STERNUM': ('Sternum', '胸骨', 'FMA7485'), 'SACRUM': ('Sacrum and coccyx', '骶骨和尾骨', 'FMA16202'), 'SKULL_MANDIBLE': ('Mandible', None, None)}
for m in P:
    k = m['name']
    if m['path'] == 'PHALANX': add(name=cap(k), concept=cid[k.lower()], id='bent-' + k.replace(' ', '-').lower(), system='skeletal', origin='bent', pos=m['pos'], idx=m['idx']); continue
    if k.startswith('PHALANGE'): continue
    if k in SPECIAL: en, zh, c = SPECIAL[k]
    elif k.startswith('VERTEBRA_L'): en, zh, c = f'{cap(ORD[int(k[-1])])} lumbar vertebra', None, None
    else: en, zh, c = cap(PAIRS[k][0]), None, None
    c = c or cid.get(en.lower(), ''); add(name=en, **({'zh': zh} if zh else {}), concept=c, id=k, system='skeletal', origin='mirrored' if m.get('mirrored') else 'moved', pos=m['pos'], idx=m['idx'])
# her own organs
TAKE = [('sensory', r'VH_F_eyes', r'conjunctiva|trabecular|schlemm|junction|macula|fovea|optic_disc|ora_serrata|ciliary_processes'), ('nervous', r'nerves_of_eye|spinal_cord', r'dura_mater'), ('muscular', r'muscles_of_eye', None), ('breast', r'mammary_gland', r'tubercles'),
        ('reproductive', r'reproductive_system', r'placenta|umbilical|ostium|_os$|cervicovaginal|uterovesical'), ('skeletal', r'tooth_row|gingiva', None), ('digestive', r'submandibular_gland|parotid|sublingual|VH_F_tongue', r'papillae'), ('digestive', r'VH_F_liver', r'impression|porta|capsule|bare_area|diaphragmatic|ligament|quadrate'), ('digestive', r'VH_F_(pancreas|biliary_tree|small_intestine|colon|gallbladder_)', r'sphincter|ampulla_|hepatopancreatic|valve'),
        ('urinary', r'upper_urinary', r'capsule|hilum'), ('urinary', r'urinary_bladder', r'orifice'), ('cardiac', r'VH_F_heart', None), ('arterial', r'arteries_of_heart|uterine_artery', r'aort|pulmonary|carotid|subclavian|brachioceph'), ('venous', r'cardiac_vein|uterine_vein', None), ('respiratory', r'VH_F_lungs|larynx|tracheobronchial', r'hilum'), ('lymphatic', r'thymus|palatine_tonsil', None),
        ('connective', r'intervertebral_disk_of', r'nucleus'), ('connective', r'ligaments_of_knee|knee_[LR]$|articular_cartilage_of_knee', r'condyle|patella_')]
brain = {m['name']: m for m in OWN if 'path' in m and 'Allen' in m['path']}; spleen = []
for m in H:
    full = m['path'] + '/' + m['name']
    if 'Allen_brain' in m['path']: en, zh, g = name(m['name']); b = brain[m['name']]; add(name=en, zh=zh, concept=I.get(m['name'], ''), id=m['name'], system='nervous', origin='own', group=g, pos=b['pos'], idx=b['idx']); continue
    if '/VH_F_spleen' in m['path'] and 'hilum' not in m['name']: spleen.append(m); continue
    for s, r, no in TAKE:
        if re.search(r, full) and not (no and re.search(no, m['path'].split('/')[-1] + '/' + m['name'])): en, zh, g = name(m['name']); add(name=en, **({'zh': zh} if zh else {}), concept=I.get(m['name'], ''), id=m['name'], system=s, origin='own', pos=m['pos'], idx=m['idx']); break
at = np.cumsum([0] + [len(m['pos']) for m in spleen]); add(name='Spleen', concept='FMA7196', id='VH_F_spleen', system='lymphatic', origin='own', pos=np.vstack([m['pos'] for m in spleen]), idx=np.vstack([m['idx'] + a for m, a in zip(spleen, at)]))
# adapted from him: muscles, limb vessels, and the few organs her reference set does not have
NO = re.compile(r'papillary|penis|testic|prostat|deferen|scrot|hepatovenous|coronary|conus|interventricular|cardiac vein|posterior vein of|(left|right) marginal vein|(superior|inferior|medial|lateral) rectus$|(superior|inferior) oblique$|intervertebral|check ligament|trochlea of|levator palpebrae', re.I)
for m in W:
    s = system(m); n = m['name']
    if s in ('muscular', 'arterial', 'venous', 'connective') and not NO.search(n) or re.search(r'^(esophagus|stomach|epiglottis__|pituitary gland|(left|right) adrenal gland|hyoid bone|(left|right) lateral nasal cartilage|septal nasal cartilage|(left|right) major alar cartilage)$', n, re.I): add(name=n, concept=m['concept'], id='bent-' + m['id'], system='skeletal' if s == 'skeletal' else s, origin='bent', pos=m['pos'], idx=m['idx'])
# both stand on the floor, facing the same way
for l, dy, dx, dz in ((him, 0, 0, 0), (her, .7935, .006, .055)):
    for m in l: m['pos'] = m['pos'] + [dx, dy, dz]
push(her)
low = min(m['pos'][:, 1].min() for m in her); print('her lowest point', round(low, 4))
for k, l in (('him', him), ('her', her)):
    n = {}; o = {}
    for m in l: n[m['system']] = n.get(m['system'], 0) + 1; o[m['origin']] = o.get(m['origin'], 0) + 1
    print(k, len(l), 'pieces', sum(len(m['idx']) for m in l), 'triangles', n, o); save('body-' + k, l)
