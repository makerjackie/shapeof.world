# The close-ups: small files of their own, taken from the reference organs in full detail.
from geo import *; import re, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from names import name, ids, BR
from bend import organ
F, M = load('hra-female'), load('hra-male'); HIM, HER = load('body-him'), load('body-her'); IF, IM = ids('female'), ids('male'); full = lambda m: m['path'] + '/' + m['name']
TINT = dict(frontal='#e2a698', parietal='#dcb98f', temporal='#cba3b4', occipital='#aab8d0', limbic='#d2b08d', insula='#b9c4a2', basal='#b98a6b', thalamus='#cc9070', hypo='#c97e88', hippo='#8fb48e', stem='#d9c4a6', cerebellum='#d8a596', white='#f2e8d8', water='#7fb2c6', nigra='#5b4848', gland='#b98058', lobe='#d9b27a')
MISS = []
def take(src, rules, IDS):
    """rules: (pattern, not, system, colour); the first that fits wins"""
    out = []
    for m in src:
        for r, no, s, c in rules:
            if re.search(r, full(m)) and not (no and re.search(no, m['name'])):
                try: en, zh, g = name(m['name'])
                except KeyError as e: MISS.append((s, str(e))); break
                out.append({'name': en, **({'zh': zh} if zh else {}), 'concept': IDS.get(m['name'], ''), 'id': m['name'], 'system': s, 'origin': 'own', 'tint': c or TINT[g], **({'group': g} if g else {}), 'pos': m['pos'], 'idx': m['idx']}); break
    return out
def body(src, r, tint=None, no=None, system=None):
    return [{**{k: v for k, v in m.items() if k != 'w'}, **({'tint': tint} if tint else {}), **({'system': system} if system else {})} for m in src if re.search(r, m['name'], re.I) and not (no and re.search(no, m['name'], re.I))]
C = {}
C['heart'] = take(F, [(r'VH_F_heart/.*(left_ventricle|right_ventricle)', None, 'cardiac', '#8d392f'), (r'VH_F_heart/.*atrium', None, 'cardiac', '#a7574a'), (r'VH_F_heart/.*septum', None, 'cardiac', '#994438'), (r'VH_F_heart/.*papillary', None, 'cardiac', '#b3614f'), (r'VH_F_heart/.*valve', None, 'connective', '#eadcc4'),
    (r'(ascending_aorta|aortic_arch|brachiocephalic_artery_a|common_carotid_artery_a|subclavian_artery_a)$', None, 'arterial', '#bf3a2d'), (r'pulmonary_(trunk|artery_[LR])$', None, 'venous', '#4a69a6'), (r'pulmonary_vein', None, 'arterial', '#b9483c'), (r'(superior_vena_cava|inferior_vena_cava_a)$', None, 'venous', '#44639f'), (r'arteries_of_heart', r'aort|carotid|subcl|brachio|pulmon', 'arterial', '#d2402f'), (r'cardiac_vein', None, 'venous', '#3d62a8')], IF)
C['brain'] = take(F, [(r'Allen_brain', None, 'nervous', None)], IF)
C['eye'] = take(F, [(r'eye_L/VH_F_sclera_L$', None, 'connective', '#eceae2'), (r'VH_F_cornea_L$', None, 'sensory', '#cfe0e6'), (r'VH_F_iris_L$', None, 'sensory', '#5d7f8f'), (r'VH_F_lens_L$', None, 'sensory', '#e8e2c4'), (r'VH_F_(retina|fovea|macula_lutea|optic_disc)_L$', None, 'sensory', '#d98f62'), (r'VH_F_optic_choroid_L$', None, 'sensory', '#7a3b33'), (r'VH_F_(ciliary_body|ciliary_muscle|ciliary_processes|suspensory_ligament_of_lens)_L$', None, 'sensory', '#b77f63'), (r'VH_F_vitreous_humor_L$', None, 'sensory', '#cfe3ea'), (r'ocular_muscles_L', None, 'muscular', '#a3473b'), (r'left_optic_nerve$', None, 'nervous', '#e6c777'), (r'ocular_arteries_L', None, 'arterial', '#c8382c'), (r'ocular_veins_L', None, 'venous', '#41639f')], IF)
for m in C['eye']:
    if m['id'].endswith('macula_lutea_L'): m['tint'] = '#e0b04c'
    if m['id'].endswith('optic_disc_L'): m['tint'] = '#f3dfae'
    if m['id'].endswith('fovea_L'): m['tint'] = '#a85a34'
C['lungs'] = take(F, [(r'VH_F_lungs', r'hilum', 'respiratory', '#d99c95'), (r'VH_F_trachea$|VH_F_carina$|_bronchus$|_bronchi$|main_bronchus', r'cartilage', 'respiratory', '#e6cdb6'), (r'cartilage_of_\w*bronchus_[LR]$|tracheal_cartilage$', None, 'connective', '#cfd9d6'), (r'pulmonary_(trunk|artery_[LR])$', None, 'venous', '#4a69a6'), (r'pulmonary_vein', None, 'arterial', '#b9483c')], IF)
C['liver'] = take(F, [(r'VH_F_liver', r'impression|porta|capsule|bare_area|diaphragmatic|ligament|quadrate|venosum', 'digestive', '#7c3828'), (r'gallbladder$', None, 'digestive', '#7f9a55'), (r'(cystic_duct|hepatic_duct|common_bile_duct)$', None, 'digestive', '#8fae5a'), (r'VH_F_pancreas/', None, 'digestive', '#d9b071'), (r'pancreatic_duct$', None, 'digestive', '#efe0b8'), (r'(hepatic_portal_vein|branch_of_portal_vein)$', None, 'venous', '#5a4f9a'), (r'(middle|left|right)_hepatic_vein$', None, 'venous', '#3f62a6'), (r'(proper|common|left|right)_hepatic_artery$', None, 'arterial', '#c8382c'), (r'duodenum_(superior|descending|horizontal|ascending)$', None, 'digestive', '#dba08c')], IF)
C['gut'] = body(HIM, r'^(esophagus|stomach|appendix|(ascending|descending|transverse) colon|taenia|rectum|duodenum|(proximal|middle|distal) part of (ileum|jejunum)|ileocecal junction)')
for m in C['gut']: n = m['name'].lower(); m['tint'] = '#cf8b7c' if 'stomach' in n else '#c8796f' if 'esoph' in n else '#c78f78' if re.search('colon|rectum|append|taenia|ileoc', n) else '#dba08c'
C['kidney'] = take(F, [(r'left_kidney.*outer_cortex_of_kidney_L', None, 'urinary', '#a85445'), (r'renal_column_L', None, 'urinary', '#b66a55'), (r'renal_pyramid_L_\w$', None, 'urinary', '#7d2f2c'), (r'renal_papilla_L_\w$', None, 'urinary', '#d59a80'), (r'(minor|major)_calyx_L_\w$|renal_pelvis_L$|left_ureter$', None, 'connective', '#e9d3a4'), (r'left_renal_artery$', None, 'arterial', '#c8382c'), (r'left_renal_vein$', None, 'venous', '#41639f')], IF)
C['womb'] = take(F, [(r'VH_F_vagina$', None, 'reproductive', '#c98083'), (r'VH_F_uterus/', r'ostium|_os$|wall', 'reproductive', '#bd6f6b'), (r'(posterior|anterior)_wall_of_uterus$', None, 'reproductive', '#cf8a80'), (r'cervix$', None, 'reproductive', '#d8a092'), (r'VH_F_fallopian_tube', None, 'reproductive', '#d6928c'), (r'_ovary$', None, 'reproductive', '#ead2b8'), (r'round_ligament_of_uterus|ovarian_ligament|suspensory_ligament_of_ovary', None, 'connective', '#dccdb0'), (r'uterine_artery$', None, 'arterial', '#c8382c'), (r'uterine_vein$', None, 'venous', '#41639f')], IF)
C['breast'] = take(F, [(r'VH_F_fat_L$', None, 'breast', '#ecd08c'), (r'nipple_L$', None, 'breast', '#b4705c'), (r'areola_L$', None, 'breast', '#c08069'), (r'areolar_tubercles_L$', None, 'breast', '#b97a64'), (r'mammary_lobes_L$', None, 'breast', '#d9849a'), (r'main_lactiferous_(ducts|sinuses)_L$', None, 'breast', '#f1e4d2'), (r'suspensory_ligaments_L$', None, 'connective', '#e6e0d0')], IF)
C['placenta'] = take(F, [(r'basal_plate$', None, 'reproductive', '#8f3a3c'), (r'chorionic_plate$', None, 'reproductive', '#c5828a'), (r'amnion$', None, 'reproductive', '#e6c9c4'), (r'placenta_vessels$', None, 'arterial', '#b8323a'), (r'umbilical_cord$', None, 'connective', '#ecdccb'), (r'umbilical_artery', None, 'venous', '#4a69a6'), (r'umbilical_vein', None, 'arterial', '#c8382c')], IF)
print('no name for', MISS)
# the man: the published figure; the prostate in detail from the Visible Human Male, set in its place
him = body(HIM, r'penis$|testis$|epididymis$|deferent duct$|seminal vesicle$|^urinary bladder$|^urethra$', no='artery|vein|nerve'); pros = [m for m in HIM if m['name'] == 'Prostate'][0]
for m in him: n = m['name'].lower(); m['tint'] = '#e3cba6' if 'testis' in n else '#c98f78' if 'epididymis' in n else '#e8dcc6' if 'deferent' in n else '#d9a96e' if 'vesicle' in n else '#dcb77c' if 'bladder' in n else '#e9d9b0' if 'urethra' in n else '#c78273' if 'glans' in n else '#b9685f'; m['system'] = 'reproductive'
zone = take(M, [(r'prostate_gland', r'apex|base_of', 'reproductive', '#c58a5e'), (r'prostatic_urethra$|ejaculatory_duct$', None, 'reproductive', '#e9d9b0')], IM); a = np.vstack([m['pos'] for m in zone if 'zone' in m['id'] or 'stroma' in m['id']]); b = pros['pos']; R, s, t, e, g = icp(a[::3], b, np.eye(3), np.ptp(b[:, 0]) / np.ptp(a[:, 0]), b.mean(0) - np.ptp(b[:, 0]) / np.ptp(a[:, 0]) * a.mean(0), it=40, scale=True); print('prostate scale', round(s, 2), 'rest', round(e * 1000, 1), 'mm')
for m in zone: m['pos'] = s * m['pos'] @ R.T + t; m['origin'] = 'bent'; n = m['id']; m['tint'] = '#c98a62' if 'peripheral' in n else '#dba877' if 'transition' in n else '#b8745a' if 'central' in n else '#a9605a' if 'stroma' in n else m['tint']
C['testis'] = him + zone
C['node'] = take(F, [(r'Yao_capsule', None, 'lymphatic', '#d8c79c'), (r'Yao_follicles', None, 'lymphatic', '#8fae74'), (r'Yao_paracortex', None, 'lymphatic', '#c9b27a'), (r'Yao_medulla', None, 'lymphatic', '#a9764f'), (r'Yao_afferent|Yao_efferent', None, 'lymphatic', '#e6dcb6'), (r'Yao_blood', None, 'arterial', '#b8323a')], IF)
C['spine'] = body(HER, r'vertebra$|^(atlas|axis|sacrum and coccyx)$', '#e6dcc4', no='disk') + take(F, [(r'nucleus_pulposus', None, 'connective', '#e8a24c'), (r'intervertebral_disk_of', None, 'connective', '#a9c4cf'), (r'spinal_cord/', None, 'nervous', '#e8c069')], IF)
for m in C['spine']:
    if m['id'].startswith('VH_'): m['pos'] = m['pos'] + [.006, .7935, .055]
C['hand'] = body(HIM, r'phalanx of left (thumb|index|middle|ring|little) ?(finger)?$|left (first|second|third|fourth|fifth) metacarpal|^left (capitate|hamate|lunate|pisiform|scaphoid|trapezium|trapezoid|triquetral|radius|ulna)$', '#e6dcc4') + body(HIM, r'^left (flexor digitorum (profundus|superficialis)|flexor pollicis longus|extensor digitorum|extensor indicis|extensor digiti minimi|extensor pollicis (longus|brevis)|abductor pollicis longus)$')
C['foot'] = body(HIM, r'navicular bone of left foot|phalanx of left (big|second|third|fourth|little) toe|left (first|second|third|fourth|fifth) metatarsal|^left (calcaneus|talus|cuboid bone|medial cuneiform|intermediate cuneiform|lateral cuneiform)', '#e6dcc4')
sk = r'^(ethmoid|frontal bone|occipital bone|sphenoid bone|vomer|mandible|(left|right) (maxilla|nasal bone|palatine bone|parietal bone|temporal bone|zygomatic bone|lacrimal bone|inferior nasal concha))$'
C['skull'] = body(HIM, sk) + body(HIM, r'tooth$', '#f6f3ea'); hues = ['#e8dcc0', '#dfc9a6', '#e6d3b8', '#d8c2a0', '#efe3cb', '#d9b896', '#e2cdb0', '#cfae8c']; keys = {}
for m in C['skull']:
    if not m['name'].lower().endswith('tooth'): k = re.sub('left |right ', '', m['name'].lower()); keys.setdefault(k, len(keys)); m['tint'] = hues[keys[k] % 8]
# two pelvises, each from a scan of one person, upright by the same rule and side by side
import json; pel = []
from pairs import PAIRS
A = np.load(D + '/cache/pose2.npz')
for sex, dx, who in (('female', -.165, 'her'), ('male', .165, 'his')):
    B = bones(sex); names_ = ['HIP_LEFT', 'HIP_RIGHT', 'SACRUM']; P = {k: B[k]['pos'] for k in names_}; hips = np.vstack([P['HIP_LEFT'], P['HIP_RIGHT']])
    # upright: the front upper spines and the pubic tubercles stand in one vertical plane (anatomical position)
    def marks(X):
        o = {}
        for S, sg in (('LEFT', 1), ('RIGHT', -1)): h = X['HIP_' + S]; top = h[h[:, 1] > np.quantile(h[:, 1], .55)]; o['a' + S] = top[top[:, 2] > top[:, 2].max() - .003].mean(0); low = h[(h[:, 1] < np.quantile(h[:, 1], .4))]; o['p' + S] = low[low[:, 2] > low[:, 2].max() - .003].mean(0)
        return o
    R = np.eye(3)
    for _ in range(6): o = marks({k: v @ R.T for k, v in P.items()}); as_, pt = (o['aLEFT'] + o['aRIGHT']) / 2, (o['pLEFT'] + o['pRIGHT']) / 2; tilt = np.arctan2(as_[2] - pt[2], as_[1] - pt[1]); R = turn([1, 0, 0], -tilt) @ R; v = (o['aLEFT'] - o['aRIGHT']); R = turn([0, 1, 0], np.arctan2(v[2], v[0])) @ turn([0, 0, 1], -np.arctan2(v[1], v[0])) @ R
    X = {k: v @ R.T for k, v in P.items()}; allp = np.vstack(list(X.values())); c = (allp.min(0) + allp.max(0)) / 2
    # angle under the pubic arch, seen from the front: the inner edges of the two lower rami, from just below the joint down 4 cm
    L_, R_ = X['HIP_LEFT'], X['HIP_RIGHT']; near = lambda h, sg: h[(h[:, 2] > c[2]) & (h[:, 1] < c[1])]; mid = (np.quantile(near(L_, 1)[:, 0], .002) + np.quantile(near(R_, -1)[:, 0], .998)) / 2; rows = {}
    for S, sg in (('LEFT', 1), ('RIGHT', -1)): h = X['HIP_' + S]; ys = np.arange(h[:, 1].min() + .004, c[1], .002); rows[S] = np.array([((h[np.abs(h[:, 1] - y) < .0015][:, 0] - mid) * sg).min() for y in ys])
    n = min(map(len, rows.values())); gap = rows['LEFT'][:n] + rows['RIGHT'][:n]; join = np.where(gap < .012)[0].min(); lo = max(0, join - 20); slope = lambda S: np.polyfit(np.arange(lo, join) * .002, rows[S][lo:join], 1)[0]; ang = np.degrees(np.arctan(-slope('LEFT')) + np.arctan(-slope('RIGHT'))); il = np.ptp(allp[:, 0])
    print(sex, 'gap by height (mm)', (gap * 1000).round().astype(int).tolist()[:join + 3]); 
    # the widest inner width of the brim and the distance between the ischial tuberosities
    print(sex, 'pubic arch', round(ang), 'deg; width over the iliac crests', round(il * 1000), 'mm; between the sit bones', round((rows['LEFT'][3] + rows['RIGHT'][3]) * 1000), 'mm; tilt used', round(np.degrees(np.arccos((np.trace(R) - 1) / 2))))
    for k in names_: zh, en = {'HIP_LEFT': ('左髋骨', 'left hip bone'), 'HIP_RIGHT': ('右髋骨', 'right hip bone'), 'SACRUM': ('骶骨和尾骨', 'sacrum and coccyx')}[k]; pel.append({'name': f'{en} ({"woman" if who == "her" else "man"})', 'zh': ('女性' if who == 'her' else '男性') + zh, 'concept': '', 'id': f'{who}-{k}', 'system': 'skeletal', 'origin': 'moved', 'tint': '#ecdcc0' if who == 'her' else '#cfd6d2', 'pos': X[k] - c + [dx, 0, 0], 'idx': B[k]['idx']})
C['pelvis'] = pel
for k, l in C.items():
    save('ch-' + k, l); p = np.vstack([m['pos'] for m in l]); print(k, len(l), 'pieces', sum(len(m['idx']) for m in l), 'triangles', p.min(0).round(3), p.max(0).round(3))
