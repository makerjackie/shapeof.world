# Human atlas / 人体可以一件一件拆开

A reference body that can be peeled layer by layer, laid out flat, or searched by
name. Code: AGPL-3.0-only, except the parts below. Original content: CC BY-NC 4.0,
under the repository licensing policy.

## Third-party material

- Anatomy: **BodyParts3D 4.0**, © The Database Center for Life Science,
  [CC BY 4.0](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html);
  Mitsuhashi et al. 2009, [doi:10.1093/nar/gkn613](https://doi.org/10.1093/nar/gkn613).
  Full credit and changes: `public/assets/human-atlas/ATTRIBUTION.md`.
- Flat layout, system notes and structure notes: adapted from
  [ashemag/human-atlas](https://github.com/ashemag/human-atlas) (MIT, commit 7a383d3).
  Licence: `public/assets/human-atlas/LICENSE-code.txt`.

## Files

`scripts/human-atlas/pack.mjs` turns the published `models/` into `v2/`:

- seams welded, normals left out (worked out again in the browser)
- `first.bin`: the whole body at 1 mm, with names; then one file per system in full detail
- liver segments, muscles, ventricles, discs and cartilage filed under the wrong system are moved
- plain shorts of our own are added to the skin and the skin under them is left out

`models/` stays as it was: it is the source for packing, and older pages may still read it.

## Facts

All from [OpenStax Anatomy and Physiology 2e](https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction):

| Claim | Section |
| --- | --- |
| 206 bones; hand 27, foot 26 (so 106 in hands and feet) | 7.1, 8.2, 8.4 |
| Skin covers 1.5–2 m², a barrier against water loss | 5, 5.3 |
| Muscles pull on bones; opposing pairs | 10.2, 11.1 |
| Blood in veins is a duskier red | 18.1 |
| Heart the size of a fist, fed by coronary arteries | 19.1 |
| Folding fits more cortex into the skull | 13.2 |
| Six muscles move the eye | 14.1 |
| Small intestine about 3 m in life | 23.5 |
| Liver: largest gland, about 3 pounds; bile kept in the gallbladder | 23.6 |
| 150–180 L filtered a day, 1–2 L urine | 25.5 |
| Hand muscles that start in the forearm | 11.5 |
| Foot arch flattens and rebounds | 8.4 |
| 24 vertebrae; only the mandible moves | 7.3, 7.2 |

The 106 bones lit up in the scene are counted from the model itself, without the
sesamoid bones; a test keeps the count.

## Painted or missing

- Colours, muscle grain, pale tendons and the skin tone are painted on. Veins are blue by convention.
- Not in the model: spongy lung, limb nerves, most face muscles.
- The cornea is hidden while the body is whole, or it would cover the iris.
- One adult male reference body. Not a clinical tool.
