# Your phone was once rock / 你的手机是石头变的

The world with the id `phone-elements`. It asks how much rock it takes to make a phone.
Project code and everything drawn here: AGPL-3.0-only. No pictures, models or data files
from anyone else are used, only published numbers.

Four views, all in one place and all in centimetres at true size: the phone opens up;
one element is taken out and something stops working; the phone lies on a slab as little
heaps; and the rock that was dug for it stands beside it.

## Numbers

All of them live in `numbers.ts` and are checked in `phone-elements.test.ts`.

### One phone

[BGR/DERA, Commodity TopNews 77, May 2026](https://doi.org/10.25928/4wyp-bk53) (in German)
took apart the two best-selling phones of 2024 and measured them.

| What | Grams |
|---|---|
| Whole phone | 169 = 109 metal + 35 glass + 25 plastic |
| Battery | 46.8 |
| Outside the battery | aluminium 22.4, copper 10.7, iron 8.1, zinc 2.9, nickel 2.1, chromium 1.1, silicon 0.9, tin 0.6, magnesium 0.6, rare earths 0.517, silver 0.05, gallium 0.027, germanium 0.018, gold 0.0063, indium 0.0055, tantalum 0.004, palladium 0.0004 to 0.0007 |
| Magnets | about 5, with 96% of the rare earths |

The same study gives 52 g of gold in a tonne of phones without batteries, 3 g in a tonne of
average gold ore, and so 330 kg of ore or 159 phones for one gram.

The battery is worked out, not measured. An ordinary lithium cobalt oxide cell is 34%
LiCoO2, 16% graphite, 7% copper and 20% aluminium by weight
([Frontiers in Microbiology 2023](https://doi.org/10.3389/fmicb.2023.1197081), quoting
Duan 2022). For 46.8 g that makes 9.6 g of cobalt, 1.1 g of lithium, 7.5 g of graphite,
3.3 g of copper and 9.4 g of aluminium. News reports give 5 to 10 g of cobalt for a phone.
The oxygen, the liquid, the separator and the glue are not laid out, which is why the heaps
weigh less than the phone.

### The rock

Kilograms of rock moved for a kilogram of metal, ore and waste rock together, world
average for 2018: [Nassar et al. 2022](https://doi.org/10.1021/acs.est.1c07875), table S4.
When a mine yields several metals, the rock is shared out by their price.

| Metal | Rock for 1 kg | In the phone | Rock for one phone |
|---|---|---|---|
| Gold | 3,046,349 kg | 6.3 mg | 19.2 kg |
| Cobalt | 859 | 9.6 g | 8.2 kg |
| Copper | 513 | 14.0 g | 7.2 kg |
| Lithium | 1,634 | 1.1 g | 1.8 kg |
| Tin | 2,231 | 0.6 g | 1.3 kg |
| Silver | 22,378 | 0.05 g | 1.1 kg |
| Nickel, gallium, palladium, aluminium, zinc and the rest | | | 1.9 kg |
| Together | | | 40.7 kg |

Rare earths, iridium and tungsten are left out: we found no figure of the same kind for them.
Glass and plastic are left out too. Mines differ a lot, so the page says "about".

As a check, David Michaud's estimate for an iPhone 6, quoted by Brian Merchant, is 34 kg of
ore, more than half of it for gold.

The page gives two figures for gold. 330 kg for a gram is ore alone. With waste rock it is
3,046 kg for a gram, so 19.2 kg for the 6.3 mg in one phone.

A 12-year-old: the median weight is 40.7 kg for boys and 41.8 kg for girls at 144.5 months
([CDC growth charts](https://www.cdc.gov/growthcharts/percentile_data_files.htm)).

### The heaps

Each nugget is a tenth of a gram, and its size follows from the density of the material.
Below a tenth of a gram there is one grain at its true size. The gold would be a ball
0.85 mm across. The grain of rice beside it is 6.5 mm long, the sesame seed 3.1 mm.

## What breaks

| Taken out | What stops | Where from |
|---|---|---|
| Neodymium | Speaker, buzzer and focus of the camera: all move with magnets | BGR |
| Indium | Touch: indium tin oxide is the clear conductor over the screen | BGR |
| Iridium | Red and green light; blue sub-pixels mostly use other materials | [The Blue Problem, 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC10839906/) |
| Lithium | The charge carrier of the battery | |
| Cobalt | The oxide that holds the lithium when the battery is empty | Frontiers 2023 |
| Gallium | The gallium arsenide amplifiers of the radio | BGR |
| Tin | The solder under every part | BGR |
| Potassium | The squeezed skin of the glass, made by ion exchange in a hot potassium salt | [Corning](https://www.corning.com/gorillaglass/worldwide/en/faqs.html) |

This is what would happen to this phone at this moment. For several of these elements there
are substitutes: batteries without cobalt, other clear conductors, other emitters.

## What is drawn

- The phone is our own design. The parts look and sit as they do in common phones; the gaps between the layers are made wider. The text on the battery names no maker.
- Sub-pixels are drawn far larger than life when the eye goes close.
- The streams of atoms, the rings of sound and radio, and the light under the finger are signs.
- The heap is 383 stones with a total of 40.8 kg (the last stone tips it over) at 2.7 g per cubic centimetre. Colours follow the ore (pale quartz with rust for gold, green for copper, lilac for lithium, brown for tin) and are stronger than in nature. Most real ore is plain grey.
- The 330 kg of gold ore is the same heap at twice the size: eight times the rock.
- The quarry, the sky and the evening light are made up.

## How it is made

`tools/phone.py`, `tools/rocks.py` and `tools/nuggets.py` build the shapes in Blender
(`kit.py` holds what they share), `tools/paint.mjs` draws the circuit boards, labels and
screens into one picture, and `tools/pack.mjs` squeezes the geometry with meshoptimizer.
`tools/rock-kg.json` repeats the weights of `numbers.ts` for Blender; the test compares them.

| File | What | Size |
|---|---|---|
| `art/phone.bin`, `art/phone.webp` | The phone in 22 parts, and its painted faces | 610 + 362 KB |
| `art/rocks.bin`, `art/rock.webp`, `art/rocks.json` | Eight stones and where each one lies, sorted and unsorted | 71 + 96 KB |
| `art/ground-*.webp` | Soft shade under the stones | 2 KB |
| `art/heaps.bin` | Where each nugget lies | 21 KB |

Sounds are made in the browser (`sound.ts`): a ring, a knock, parts falling. They follow the
sound button of the site.

## Share links

`mode` = `open`, `pull`, `weigh`, `rock`; `apart` 0 to 1; `pull` = `nd in ir li co ga sn k`;
`out` = the element is gone; `walk` 0 to 1 along the heaps; `rock` = `one`, `sort`, `old`.
The older version of this world had none, and its links open the first view.
