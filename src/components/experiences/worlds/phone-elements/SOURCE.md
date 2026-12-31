# Your phone was once rock / 你的手机是石头变的

The world with the id `phone-elements`. It asks how much rock it takes to make a phone.
The original illustrations and code use AGPL-3.0-only. The sources below supply
physical principles and measurements. The geometry, labels, diagrams and sounds are
made for this experience.

Five chapters cover the outer layers, internal mechanisms, eight material-removal
experiments, the comparison of 22 materials by mass and volume, and a quarry with a
gold-content comparison. The model uses centimetres. The camera zooms independently
for each close-up. Labels show projected length at the active focal plane.

For the opening pile, see [What counts as rock](SOURCES.md). The calculation covers ore and waste rock moved during mining.

## Numbers

All of them live in `numbers.ts` and are checked in `phone-elements.test.ts`.

### One phone

[BGR/DERA, Commodity TopNews 77, May 2026](https://doi.org/10.25928/4wyp-bk53) (in German)
took apart the two best-selling phones of 2024 and measured them.

| What | Grams |
|---|---|
| Whole phone | 169 = 109 metal + 35 glass + 25 plastic |
| Battery | 46.8 |
| Outside the battery | aluminium 22.4, copper 10.7, iron 8.1, zinc 2.9, nickel 2.1, chromium 1.1, silicon 0.9, tin 0.6, magnesium 0.6, rare earths 0.517, silver 0.05, gallium 0.027, germanium 0.018, gold 0.0063, indium 0.0055, tantalum 0.004, palladium 0.0004 (Table 2, see [differences in the report](SOURCES.md)) |
| Magnets | about 5, with 96% of the rare earths |

The same study gives 52 g of gold in a tonne of phones without batteries, 3 g in a tonne of
average gold ore, and so 330 kg of ore or 159 phones for one gram.

The battery material breakdown is estimated. An ordinary lithium cobalt oxide cell is 34%
LiCoO2, 16% graphite, 7% copper and 20% aluminium by weight
([Frontiers in Microbiology 2023](https://doi.org/10.3389/fmicb.2023.1197081), quoting
Duan 2022). For 46.8 g that makes 9.6 g of cobalt, 1.1 g of lithium, 7.5 g of graphite,
3.3 g of copper and 9.4 g of aluminium.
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
| Nickel, gallium, palladium, aluminium, zinc and the rest | | | 1.8 kg |
| Together | | | 40.7 kg |

This comparison covers the 16 metals in `ROCK` only. It excludes rare earths,
iridium, tungsten, glass and plastic. Studies with other boundaries, such as
[USGS research on rare-earth ratios](https://pubs.usgs.gov/publication/70241883),
are kept separate. Mines differ a lot, so the page says "about".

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

## What comes out of each part

Every close-up now has one thing to watch while the slider moves. `specimen.ts` draws the
element of the part as a lump of the pure element. Its atoms start where that element works
in the part. The lumps are drawn by the program, are not to scale, and say so in the note
under the slider or in the panel. In the phone the element is bound: indium in indium tin
oxide, iridium in the emitters, gallium in gallium arsenide, lithium as ions. The label
therefore reads "the pure element".

| Part | What moves | Where from |
|---|---|---|
| Cover glass | Potassium ions take the places of sodium ions at the surface. The balls keep the ratio of the six-coordinate ionic radii, 138 and 102 pm; the grid, the number and the travel are schematic | [Corning](https://www.corning.com/gorillaglass/worldwide/en/faqs.html), [Shannon 1976](https://doi.org/10.1107/S0567739476001551) |
| Touch film | The row and the column of diamonds that cross under the finger light up. They follow a visitor's own finger | Common projected-capacitive layout, schematic |
| Battery | The crowd of ions sits in the oxide of an empty cell and between the graphite layers of a full one | Same mechanism as below |
| Back cover | A lump of banded malachite, Cu2(CO3)(OH)2, turns into copper. The mineral is 71.95% CuO by weight, so 57.5% copper, and is locally an ore of copper. The printed cover itself holds no ore. The steps of smelting are not shown | [Handbook of Mineralogy](https://www.handbookofmineralogy.org/pdfs/malachite.pdf) |

## Mechanisms

The diagrams in `circuits.ts` and `assembly.ts` illustrate common architectures.
Their distances, current markers, wavefronts and mechanical rates are exaggerated.
The coil alignment changes the field illustration and does not predict charging
power. The moving battery dots indicate inward and outward paths. They do not count
ions or electrons. During discharge the lithium ions cross the separator from the
graphite side to the positive electrode. Electrons reach it via the outer circuit.
Current arrows reverse on charge. The camera actuator, solder grid and haptic
mechanism depict working principles and do not match a specific device layout.

- [University of Washington · Inside a lithium-ion battery](https://www.cei.washington.edu/research/energy-storage/lithium-ion-battery/)
- [Alps Alpine · Autofocus actuator, page 2](https://www.alpsalpine.com/cms.media/eu_news_20150708_info_a3e99ca222.pdf)
- [Wireless Power Consortium · How Qi works](https://www.wirelesspowerconsortium.com/knowledge-base/magnetic-induction/how-qi-works/)
- [Precision Microdrives · Horizontal linear resonant actuators](https://www.precisionmicrodrives.com/understanding-horizontal-linear-resonant-actuators)
- [Georgia State University · How a voice coil moves a speaker](https://hyperphysics.phy-astr.gsu.edu/hbase/Audio/spk.html)

### Looking into the out-of-focus camera

The cutaway keeps the two original lens centres in `tools/phone.py`. Opposed
magnet blocks flank a moving copper coil. See Figure 1 and section II of
[Hsu and Tzou, Modeling and Design of a Voice-Coil Motor for Auto-Focusing Digital Cameras](https://ir.lib.nycu.edu.tw/server/api/core/bitstreams/ef972543-7525-4325-b73b-0204bdec1908/content).
The parked orange blocks represent disabling the field of the NdFeB magnets.
This is a reversible thought experiment. A real magnet retains a field at a
distance. The illustrated device assumes a return spring holds the unpowered
lens at infinity focus. Other designs, including the bidirectional Alps unit
above, can have another rest position. Its quoted 300 µm positive stroke gives
an example of the scale. These drawings and numbers are our own.

`focusAt` uses the [thin-lens equation, OpenStax University Physics III §2.4](https://openstax.org/books/university-physics-volume-3/pages/2-4-thin-lenses).
The focal length is 4 mm, the sensor stays fixed and the object distance
measured from the lens is 60 mm divided by the slider setting (infinite at
zero). At 60 mm the image distance is 60/14 mm. This requires 2/7 mm, about
286 µm, of lens travel. With no field, the lens stays put and marginal rays
land 1/15 of their original radius away from the sensor centre. A subject at
infinity needs no travel in either case. A real camera has finite depth of
field, multiple lenses, feedback and other possible faults.

The cutaway displays the 286 µm stroke as 5.9 mm (20.65×) with extra air
between components. Over 0.55 seconds the magnets first slide into the
frame and then the lens advances. The timing separates the two actions for
inspection. It does not measure a phone's autofocus speed. Reduced motion
and shared results go straight to the settled state.

An extra fixed 4.8 mm gap in the cutaway keeps the beam visible behind the
coil at both settings. The four rays and their translucent envelope meet at
the sensor when focused. The enlarged spot and radial target show the same
miss distance. No camera image, external texture or new downloaded
model is used. The 517 mg mass represents all measured rare earths in the
phone, including the Nd in its magnets. This model does not estimate the
mass of Nd in a single camera.

## What is drawn

- The phone is our own design. The parts look and sit as they do in common phones; the gaps between the layers are made wider. The text on the battery names no maker.
- Sub-pixels are drawn far larger than life when the eye goes close.
- The streams of atoms, the rings of sound and radio, and the light under the finger are signs.
- The 383 stones represent about 40.7 kg at an assumed density of 2.7 g per cubic centimetre. Colours follow the ore (pale quartz with rust for gold, green for copper, lilac for lithium, brown for tin) and are stronger than in nature. Most real ore is plain grey.
- For each phone we count 6.3 mg of gold. At 3 g/t, that means 2.1 kg of ore per
  phone. For 159 phones this is 1.0017 g of gold and 333.9 kg of ore, about 330 kg.
  The heap scales by the cube root of ore mass divided by the model total. The
  phone shapes in the stacks identify devices. The comparison uses battery-free
  mass and assumes no loss in gold recovery. It is a content comparison only.
- The quarry, the sky and the evening light are made up.

## How it is made

`tools/phone.py`, `tools/rocks.py` and `tools/nuggets.py` build the shapes in Blender
(`kit.py` holds what they share), `tools/paint.mjs` draws the circuit boards, labels and
screens into one picture, and `tools/pack.mjs` squeezes the geometry with meshoptimizer.
`tools/rock-kg.json` repeats the weights of `numbers.ts` for Blender; the test compares them. For small revisions, run `python3 scripts/phone-elements/reweigh.py` from the repository root. It rescales the radii and sorted group positions in `rocks.bin` without moving the mixed pile. Larger changes require a new Blender simulation and ground shadows.

| File | What | Size |
|---|---|---|
| `art/phone.bin`, `art/phone.webp` | The phone in 23 mesh groups, and its painted faces | 610 + 359 KB |
| `art/rocks.bin`, `art/rock.webp`, `art/rocks.json` | Eight stones and where each one lies, sorted and unsorted | 71 + 96 KB |
| `art/ground-*.webp` | Soft shade under the stones | 2 KB |
| `art/heaps.bin` | Where each nugget lies | 21 KB |
| `art/arrival*.webp` | Original landscape and portrait first frames, generated by `tools/arrival.mjs` | 28 / 16 KB |

The opening brings the same handset into the foreground of the same
383-stone pile. Its perspective is for identification. The later quarry
overview shows the whole pile for the mass comparison. Both use the original
centimetre geometry. The distant pebbles surrounding the heap are scenery.
The matching first frame is cropped using the same projection and free rectangle as the camera. This allows for different title heights without stretching the phone.

The phone rings electronically. Short OpenAI Sound cues mark the movement of parts, the contact and breakage of glass, and the settling of a load on a scale.
The shared site sound button controls this audio. Playback waits for user
interaction and pauses with the page.

## Share links

A fresh visit and `mode:rock,rock:one,intro:1` start by the pile of stones.
The pre-existing `mode:rock,rock:one` still goes to the weight comparison.
Links to the original opening (`mode:open,intro:1`) retain the exploded
phone, including the shared layer spacing and angle.
`mode` accepts `open`, `pull`, `weigh` and `rock`, including existing links.
`part` and `drive` identify an internal mechanism and its setting. The assembly
uses `apart`, `intro` and `close`. The removal experiments use `pull` and `out`.
`walk` is the position along the material bench. `rock`, `ore` and `phones` choose
the quarry experiment. `yaw`, `pitch`, `zoom` and `tried` preserve the view and
which action the Next button should perform. Links reopen paused.

Only `mode:open,part:camera` accepts the optional `af:out` or `af:in` for
the magnet test. An out-of-focus link can include `probe:lens`, `probe:coil`
or `probe:magnet` to reopen the selected clue. The refit, retry and target
distance controls keep the same camera. The return button remembers the
previous view for the current visit. A link opens directly on the experiment,
so its return button leads to the whole phone.

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `phone-elements`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
