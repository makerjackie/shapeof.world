# Human atlas / 人体可以一件一件拆开

A woman and a man, side by side. Both can be peeled layer by layer, sliced in three
directions, laid out flat and searched by name; seventeen organs can be opened up close.
Code: AGPL-3.0-only, except the parts below. Original content: CC BY-NC 4.0, under the
repository licensing policy.

## Third-party material

| What | From | Licence |
| --- | --- | --- |
| His body | [BodyParts3D 4.0](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html), © The Database Center for Life Science; [Mitsuhashi et al. 2009](https://doi.org/10.1093/nar/gkn613) | [CC BY 4.0](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html) |
| Her skin and organs; close-ups of heart, brain, eye, lungs, liver, kidneys, uterus, breast, placenta, lymph node | [Human Reference Atlas, united female v1.10](https://lod.humanatlas.io/ref-organ/united-female/latest), HuBMAP; [paper](https://doi.org/10.1038/s41592-024-02563-5) | CC BY 4.0 |
| His lungs, the zones of the prostate | Human Reference Atlas, united male v1.10 | CC BY 4.0 |
| Her bones, both pelvises | [BoneHub, Visible Human 3D models](https://doi.org/10.57967/hf/10464); see also [Andreassen et al. 2023](https://doi.org/10.1038/s41597-022-01905-2) | CC BY 4.0 |
| Flat layout, some system and structure notes | [ashemag/human-atlas](https://github.com/ashemag/human-atlas), commit 7a383d3 | MIT, `public/assets/human-atlas/LICENSE-code.txt` |

Full credit and all changes: `public/assets/human-atlas/ATTRIBUTION.md`.

## Files

`public/assets/human-atlas/v3/` is built by `scripts/human-atlas/v3/` (see its README). It is not
in git; it lives in the asset bucket. `him.bin` and `her.bin` hold every piece at 1 mm; one file per
system holds the detail and is fetched only when someone comes close. `ch-*.bin` are the close-ups.
`v2/` and `models/` stay as they were; `models/` is also the source of the male body.

Every piece carries its origin, and the page can colour the body by it: own data, own data turned
into another posture, mirrored, borrowed from another body, drawn for this page.

## What is borrowed or changed

- No complete female data set that is free to use was found. Her muscles, limb vessels, finger and
  toe bones, stomach, oesophagus, adrenal glands, pituitary, hyoid, nasal and rib cartilages come
  from the male model and were fitted to her bones, skin and organs. They show where things are;
  they say nothing about size.
- Her bones were scanned lying down and were turned to stand. The right arm was not fully scanned
  and is mirrored from the left. She has a sixth lumbar vertebra, a normal variation.
- Her brain is scaled to 94.8 % to fit the skull; her skin was moved by up to 11.8 mm at 4.7 % of
  its points so that the bones lie inside; her belly wall was moved forward so that it encloses the
  bowel.
- His lungs come from another man and were fitted into this chest.
- A few pieces that the sources file under the wrong system, side or name were put right.
- Clothes, her hair and brows were drawn for this page. Reproductive organs are shown like all other
  organs. The clothes can be taken off; that choice is never part of a shared link.

## Drawn, computed or missing

- Colours, muscle grain, pale tendons and skin tone are painted on. Veins are blue by convention.
- Cut faces are computed from the models, not photographed. Openings in the source surfaces are
  closed for the cut only. The rim of skin is drawn 2.2 mm thick. Pale yellow is fat and tissue that
  is not modelled.
- The light in the vessels, the heartbeat and the breathing are illustrative. The breathing of the
  close-up is exaggerated.
- Not modelled: most face muscles, the rectus abdominis, internal oblique and transversus abdominis, the
  thyroid, the nerves of the limbs, the omentum, the female urethra.
- The cornea is hidden while the body is whole, or it would cover the iris.
- Two reference bodies. They do not stand for everyone. Not a clinical tool.

## Facts

From [OpenStax Anatomy and Physiology 2e](https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction) unless another source is named:

| Claim | Section |
| --- | --- |
| 206 bones; hand 27, foot 26 (so 106 in hands and feet) | 7.1, 8.2, 8.4 |
| Skin covers 1.5–2 m², a barrier against water loss; the largest organ | 5, 5.3; [MedlinePlus](https://medlineplus.gov/skinconditions.html) |
| Muscles pull on bones; opposing pairs | 10.2, 11.1 |
| About 5 L of blood a minute at rest; 4–6 L in the body | 19.4, 18.1 |
| Heart the size of a fist; both sides pump the same amount, the left wall is much thicker | 19.1 |
| Cortex about 0.2 m² if flat (973 cm² per hemisphere). OpenStax says about 1 m², which is five times what is measured | [Van Essen et al. 2012](https://doi.org/10.1093/cercor/bhr291) |
| Four lobes | 13.2 |
| Cornea and lens together focus the light; six muscles move the eye; no receptors at the optic disc | 14.1 |
| Right lung three lobes, left two with a notch for the heart; about 500 mL a breath; lungs are passive | 22.2, 22.3 |
| Liver the largest gland, about 3 pounds, about 1 L of bile a day; bile kept in the gallbladder | 23.6 |
| Small intestine about 3 m in life; an empty stomach the size of a fist, up to 4 L | 23.5, 23.4 |
| 150–180 L filtered a day, 1–2 L urine; a quarter of the heart's output goes to the kidneys | 25.3, 25.5 |
| Uterus about 7 × 5 cm; ovary like an almond; vagina about 10 cm; fertilisation in the tube | 27.2 |
| 15–20 milk ducts; breast size depends on fat, not on the amount of milk | 27.2 |
| Mother's and baby's blood never mix directly; one umbilical vein carries oxygen | 28.2 |
| Testes 2–4 °C cooler than the body; epididymis about 6 m, 12 days on average; prostate like a walnut | 27.1 |
| Ovaries and testes grow from the same group of cells | 27.3 |
| Female pelvis wider and shallower, rounder inlet; angle over 80° against under 70° | 8.3 |
| Hand muscles that start in the forearm | 11.5 |
| Foot arch made of the 7 tarsal and 5 metatarsal bones; it flattens and rebounds; femur the longest bone; tibia bears the weight | 8.4 |
| 24 vertebrae; only the mandible moves | 7.3, 7.2 |
| Her sixth lumbar vertebra | [BoneHub](https://huggingface.co/datasets/BoneHub/visible-human-3d-models), label `VERTEBRA_L6`; a known variation, see [this study](https://pmc.ncbi.nlm.nih.gov/articles/PMC6745636/) |
| She died at 59 | BoneHub, table of subjects |
| 500–600 lymph nodes; they swell during an infection | 21.1 |

The 106 bones lit up in the scene are counted from the model itself, without the
sesamoid bones; a test keeps the count. The lymph node of the close-up is 2 cm long in the model.
