from geo import *
ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth']
SKULL = ['Ethmoid', 'Frontal bone', 'Occipital bone', 'Sphenoid bone', 'Vomer'] + [f'{s} {b}' for s in ('Left', 'Right') for b in ('maxilla', 'nasal bone', 'palatine bone', 'parietal bone', 'temporal bone', 'zygomatic bone')]
PAIRS = {'SKULL_CRANIAL_MAXILLA': SKULL, 'SKULL_MANDIBLE': ['Mandible'], 'VERTEBRA_C1': ['Atlas'], 'VERTEBRA_C2': ['Axis'], 'SACRUM': ['Sacrum'], 'STERNUM': ['Manubrium', 'Body of sternum', 'Xiphoid process']}
for i in range(3, 8): PAIRS[f'VERTEBRA_C{i}'] = [f'{ORD[i]} cervical vertebra']
for i in range(1, 13): PAIRS[f'VERTEBRA_T{i}'] = [f'{ORD[i]} thoracic vertebra']
for f, m in ((1, 1), (2, 2), (3, 3), (5, 4), (6, 5)): PAIRS[f'VERTEBRA_L{f}'] = [f'{ORD[m]} lumbar vertebra']
for S in ('LEFT', 'RIGHT'):
    s = S.lower()
    for i in range(1, 13): PAIRS[f'RIB_{i}_{S}'] = [f'{s} {ORD[i]} rib']
    for b in ('CLAVICLE', 'SCAPULA', 'HUMERUS', 'RADIUS', 'ULNA', 'FEMUR', 'TIBIA', 'FIBULA', 'PATELLA', 'CAPITATE', 'HAMATE', 'LUNATE', 'PISIFORM', 'SCAPHOID', 'TRAPEZIUM', 'TRAPEZOID', 'CALCANEUS', 'TALUS'): PAIRS[f'{b}_{S}'] = [f'{s} {b.lower()}']
    PAIRS[f'HIP_{S}'] = [f'{s} hip bone']; PAIRS[f'TRIQUETRUM_{S}'] = [f'{s} triquetral']; PAIRS[f'CUBOID_{S}'] = [f'{s} cuboid bone']; PAIRS[f'NAVICULAR_{S}'] = [f'navicular bone of {s} foot']
    for b in ('MEDIAL', 'INTERMEDIATE', 'LATERAL'): PAIRS[f'{b}_CUNEIFORM_{S}'] = [f'{s} {b.lower()} cuneiform bone']
    for i in range(1, 6): PAIRS[f'METACARPAL_{i}_{S}'] = [f'{s} {ORD[i]} metacarpal bone']; PAIRS[f'METATARSAL_{i}_{S}'] = [f'{s} {ORD[i]} metatarsal bone']
    for i, n in enumerate(('thumb', 'index finger', 'middle finger', 'ring finger', 'little finger')): PAIRS[f'PHALANGE_HAND_{i+1}_{S}'] = [f'{q} phalanx of {s} {n}' for q in ('proximal', 'middle', 'distal') if i or q != 'middle']
    for i, n in enumerate(('big toe', 'second toe', 'third toe', 'fourth toe', 'little toe')): PAIRS[f'PHALANGE_FOOT_{i+1}_{S}'] = [f'{q} phalanx of {s} {n}' for q in ('proximal', 'middle', 'distal') if i or q != 'middle']
MALE = {m['name'].lower(): m for m in load('male')}
def male(names):
    ms = [MALE[n.lower()] for n in names]; at = np.cumsum([0] + [len(m['pos']) for m in ms]); return {'pos': np.vstack([m['pos'] for m in ms]), 'idx': np.vstack([m['idx'] + a for m, a in zip(ms, at)])}
