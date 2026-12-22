# One heartbeat / 心脏跳一下

A beating heart that can be cut open. Code: AGPL-3.0-only. Original content:
CC BY-NC 4.0, under the repository licensing policy. The heart mesh keeps its own
licence, below.

## Third-party material

- Heart shape: **BodyParts3D 4.0**, © The Database Center for Life Science,
  [CC BY 4.0](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html),
  [download](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html);
  Mitsuhashi et al. 2009, [doi:10.1093/nar/gkn613](https://doi.org/10.1093/nar/gkn613).
  Taken from the chunks already used by this site's `human-atlas`. Changes:
  walls and vessels hollowed out and joined, ends cut open, meshes simplified,
  valves added, squeezed poses computed.

Everything else is made here: valves, cords, wiring, blood, lung and body vessels
(`scripts/heartbeat/` and the scene code). The two heart sounds are synthesized.

## Numbers

| What | Value | Source |
| --- | --- | --- |
| Pre-ejection, ejection (ms) | 131 − 0.4·rate, 413 − 1.7·rate | Weissler, men, as quoted by [Lewis et al. 1977](https://circ.ahajournals.org/content/56/2/146.full.pdf). The 1968 original was not read |
| Atrial muscle, AV node | 0.5 m/s, 0.05 m/s | [CVphysiology](https://cvphysiology.com/arrhythmias/a003) |
| Bundle of His, Purkinje fibres | 1 m/s, 4 m/s | [Lange](https://doctorlib.org/physiology/pathophysiology-disease-clinical-medicine-7/10.html) |
| Passive filling | 70–80 % (78 % used) | [OpenStax A&P 2e, 19.3](https://openstax.org/books/anatomy-and-physiology-2e/pages/19-3-cardiac-cycle) |
| One circuit at rest | about a minute | [Clinical Gate](https://clinicalgate.com/a-design-specification-for-the-cardiovascular-system/) |
| Left ventricle, full | 98 ml | measured in the mesh |
| Stroke | 60 ml | chosen for this heart (61 % of full); textbooks give 70–80 ml |

## Modeled or illustrative

- Above 110 beats a minute the timing is extrapolated. Isovolumic phases, the
  shape of the volume curve and the length of relaxation are typical values.
- The squeeze moves the walls inwards and the valve plane towards the tip until
  the volumes above are met. No twist, no wall mechanics, no fluid simulation.
- The stroke is kept at 60 ml at every rate.
- Blood cells ride along centre lines. Next to a shut valve their speed is zero.
  In the cut view, cells from the removed half are shown just behind the cut.
- Cells are drawn 400 to 1000 times too large. Lung and body vessels are a sketch
  and much shorter than real ones.
- The ECG is a sum of bell curves timed to the model, not a recording.
- Slow-motion factors are on screen in each mode. Rate mode and the opening run at true speed.
