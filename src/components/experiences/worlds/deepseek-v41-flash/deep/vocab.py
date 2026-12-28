"""Writes vocab.ts from the pinned tokenizer.json of DeepSeek-V4.1-Flash.

  python3 vocab.py <folder with tokenizer.json> <root of this repository>

Three things go into the page. The kind of every one of the 129,280 entries, two bits each: 0 anything else,
1 Latin letters, 2 Chinese characters. Its length in four steps, two bits again. And a few thousand entries that can be read under the glass: whole words that
this site's own texts use too, and from the rest single letters, numbers and signs, at most one in every 16 numbers,
so nothing odd from the depths of the list turns up.
"""
import base64, collections, json, re, sys, unicodedata
from pathlib import Path

snapshot, repo = Path(sys.argv[1]), Path(sys.argv[2])
data = json.loads((snapshot / 'tokenizer.json').read_text())
printable = [*range(33, 127), *range(161, 173), *range(174, 256)]
byte, extra = {chr(b): b for b in printable}, 0
for b in range(256):
    if b not in printable:
        byte[chr(256 + extra)] = b
        extra += 1
SIZE = 129280
text, special = [None] * SIZE, {a['id'] for a in data['added_tokens']}
for piece, i in data['model']['vocab'].items():
    if i in special: continue
    try: text[i] = bytes(byte[c] for c in piece).decode()
    except UnicodeDecodeError: pass  # part of a character

def kind(s):
    if not s or not s.strip(): return 0
    count = collections.Counter()
    for c in s.strip():
        if 0x3400 <= ord(c) <= 0x9fff or ord(c) >= 0x20000: count['han'] += 1
        elif c.isalpha(): count['latin' if unicodedata.name(c, '').startswith('LATIN') else 'other'] += 1
        else: count['sign'] += 1
    if count['han']: return 0 if any('\u3040' <= c <= '\u30ff' for c in s) else 2
    return 1 if count.most_common(1)[0][0] == 'latin' else 0

def pack(values):
    packed = bytearray(SIZE // 4)
    for i, v in enumerate(values): packed[i // 4] |= v << i % 4 * 2
    return base64.b64encode(bytes(packed)).decode()

kinds = [kind(s) for s in text]
# The longest that still counts as step 0, 1 and 2, for each kind.
STEPS = [(1, 2, 4), (2, 5, 8), (1, 2, 3)]
lengths = [sum(len((s or '').strip()) > most for most in STEPS[k]) for s, k in zip(text, kinds)]

own = []
for folder in ('src/data', 'src/i18n', 'src/components/experiences/worlds'):
    for f in (repo / folder).rglob('*'):
        if f.suffix in ('.ts', '.tsx', '.json', '.md') and 'generated' not in f.parts and f.stat().st_size < 3e6: own.append(f.read_text(errors='ignore'))
own = '\n'.join(own)
runs = collections.Counter()
for run in re.findall('[\u4e00-\u9fff]+', own):
    for n in (2, 3, 4):
        for i in range(len(run) - n + 1): runs[run[i:i + n]] += 1
english = collections.Counter(re.findall(r'(?<=[ (“])[a-z]{4,11}(?=[ ,.;:!?)”])', own))
# Pieces of names, and a few words better left alone.
SKIP = re.compile('^[得着斯尔姆]|来越|西班$|西哥|巴基|特朗|苏联|高潮|子宫|怀孕|死死|致病|^(breast|toilet|weed|butt)$')
# Alphabets that every device can show.
SCRIPTS = [(0x370, 0x4ff), (0x5d0, 0x5ea), (0x621, 0x64a), (0x905, 0x939), (0xe01, 0xe2e), (0x2010, 0x2026), (0x2190, 0x21ff), (0x2200, 0x22ff), (0x3041, 0x30fe), (0xac00, 0xd7a3), (0x1f300, 0x1f64f)]
def worth(i):
    s = text[i]
    if s is None or SKIP.search(s.strip()): return 0
    if kinds[i] == 0:
        t = s.strip()
        if re.fullmatch('[0-9]{1,3}', t): return 3
        if len(t) == 1 and unicodedata.category(t)[0] in 'LNPS' and (33 <= ord(t) <= 126 or any(a <= ord(t) <= b for a, b in SCRIPTS)): return 5
        return 2 if re.fullmatch(r'[!-/:-@\[-`{-~]{2,3}', t) else 0
    if kinds[i] == 2 and 2 <= len(s) <= 4 and all('\u4e00' <= c <= '\u9fff' for c in s) and not re.search('[的了是在和有与就也都而及或把被这那其]', s): return min(runs[s], 60) if runs[s] > 2 else 0
    if s.startswith(' ') and s[1:].isascii() and s[1:].islower(): return min(english[s[1:]], 40) if english[s[1:]] > 3 else 0
    return 0
always = {19416, 6939, *map(int, re.findall(r': (\d+)', (Path(__file__).parent.parent / 'reader/corpus.ts').read_text().split('interface Grammar')[0]))}
words = {}
for lo in range(0, SIZE, 16):
    block = range(lo, min(SIZE, lo + 16))
    best = max(block, key=worth)
    if worth(best): words[best] = text[best]
for i in always: words[i] = text[i]
assert words[19416] == '苹果' and words[6939] == ' bank'
order, last, out = sorted(words), 0, []
for i in order:
    out.append(f'{i - last:x}' + ('_' if words[i].startswith(' ') else '~') + words[i].strip())
    last = i
quoted = ' '.join(out).replace('\\', '\\\\').replace("'", "\\'")
print(len(words), 'words', collections.Counter(kinds))
if '--list' in sys.argv: print(' '.join(words[i].strip() for i in order))
(Path(__file__).parent / 'vocab.ts').write_text(
    "// Written by vocab.py from DeepSeek-V4.1-Flash's own tokenizer.json, MIT licence. See SOURCE.md.\n"
    f"export const SIZE = {SIZE}, HAN = {kinds.count(2)}, LATIN = {kinds.count(1)}\n"
    f"/** Two bits for each entry: 1 Latin letters, 2 Chinese characters, 0 everything else. */\nexport const kinds = '{pack(kinds)}'\n"
    f"/** Two bits for how long it is written. Chinese: 1, 2, 3 or more characters. Latin: up to 2, 5, 8 letters or more. The rest: 1, 2, up to 4 or more. */\nexport const lengths = '{pack(lengths)}'\n"
    f"/** Words for the glass: the step to the next number in hexadecimal, then the word. An underscore stands for a leading space. */\nexport const readable = '{quoted}'\n")
