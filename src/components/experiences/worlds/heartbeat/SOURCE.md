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
  all parts melted into one closed outer skin and one closed inner skin, fat,
  small vessels and muscle ridges added, valves added, squeezed poses computed.

Everything else is made here: surface pictures, valves, cords, wiring, blood, lung
and body vessels (`scripts/heartbeat/` and the scene code). The two heart sounds are
synthesized. No photograph is used in any picture: photographs of living and
transplanted hearts were only looked at, to judge colour, fat and wetness.

## How the picture is made

- Blender Cycles computes the light that travels through the flesh and the
  shadows it casts. The page computes the wet reflections under the same lamps,
  so the shine slides over the surface as the heart beats.
- The inner walls use three lighting samples for each of the two cuts. Where
  the cut exposes a vessel beyond that range, the shader lights it directly.
  The material coordinates move with the wall.
- For the four-chamber cut, a flood fill in the original volume measures the
  depth where each branch rejoins the heart. A disconnected tip fades as
  the cut passes its junction. This is an illustration technique.
- The covers show the electrical wave at 173 ms in the working scene. The glow
  traces the simulated impulse. It would be invisible in living tissue.

## Numbers

| What | Value | Source |
| --- | --- | --- |
| Pre-ejection, ejection (ms) | 131 − 0.4·rate, 413 − 1.7·rate | Weissler, men, as quoted by [Lewis et al. 1977](https://doi.org/10.1161/01.CIR.56.2.146). The 1968 original was not read |
| Atrial muscle, AV node | 0.5 m/s, 0.05 m/s | [CVphysiology](https://cvphysiology.com/arrhythmias/a003) |
| Bundle of His, Purkinje fibres | 1 m/s, 4 m/s | [Lange](https://doctorlib.org/physiology/pathophysiology-disease-clinical-medicine-7/10.html) |
| Passive filling | 70–80 % (78 % used) | [OpenStax A&P 2e, 19.3](https://openstax.org/books/anatomy-and-physiology-2e/pages/19-3-cardiac-cycle) |
| One circuit at rest | about a minute | [Keener & Sneyd, Mathematical Physiology II, ch. 11](https://doi.org/10.1007/978-0-387-79388-7_1) |
| Twist of the squeezed heart | tip 11°, base 3° the other way | 171 healthy adults: 9.6 ± 3.5° and 4.3 ± 2.1°, together 13.9 ± 3.7° ([Nemes et al. 2024](https://doi.org/10.21037/qims-24-140)) |
| Left ventricle, full | 98 ml | measured in the mesh |
| Stroke | 60 ml | chosen for this heart (61 % of full); textbooks give 70–80 ml. See below |

## Modeled or illustrative

- Above 110 beats a minute the timing is extrapolated. Isovolumic phases, the
  shape of the volume curve and the length of relaxation are typical values.
- The squeeze moves the walls inwards and the valve plane towards the tip until
  the volumes above are met, and the whole wrings a little (table above). No wall
  mechanics, no fluid simulation.
- Drawn, not scanned: where the fat lies and how thick it is, the small vessels
  between the large coronary ones, the direction of the muscle strands, the ridges
  (trabeculae) and papillary muscles inside, the wrinkles of the outer membrane.
  They follow anatomy in kind and direction; no single one of them is a real one.
  The large coronary vessels follow the scanned ones and are drawn a little prouder.
- The great vessels end in the dark because the model ends there.
- The stroke is kept at 60 ml at every rate. Why not 70: this left ventricle holds
  98 ml, so 70 ml would be 71 % of it, the upper edge of normal at rest. It would
  also mean new squeezed poses for every part (`SV` in `scripts/heartbeat/build.py`).
  The pin on the left ventricle says that textbooks often give 70 ml.
- The opened rooms are drawn full of blood up to the cut, as a beating heart is; a
  heart that was really cut open would run empty. Real blood is opaque after about a
  millimetre. Here it is thinned some fifty times so that the walls can be seen.
- The clouds in it ride along centre lines. Next to a shut valve their speed is zero,
  and a shut valve pushes them away. Blood from the removed half is shown just behind
  the cut, inside the same room.
- Blood without oxygen is dark red, never blue. The blue and red light in the lungs and
  the body is a label.
- The front cut is flat except along the aorta, where it bends forward with the
  vessel so that the arch opens in one piece. Coronary vessels end 2.5 mm short of it.
- The muscle strands on the cut face are drawn: they follow the wall in layers, as
  heart muscle does, but no scan gives their exact paths.
- The red cell shape follows the biconcave profile fitted to Evans and Fung's
  measurements. The [published coefficients](https://pmc.ncbi.nlm.nih.gov/articles/PMC5438868/)
  are rounded to three decimal places. The cell is enlarged about 1,000 times.
  The pulmonary and systemic vessels are shortened illustrations. Each bed has
  two branching trees joined by small loops. The vessel roots deform with the
  measured heart poses, keeping the cell on the same path across each junction.
- The [first sound](https://www.ncbi.nlm.nih.gov/books/NBK333/) accompanies
  closure of the atrioventricular valves. The [second sound](https://www.ncbi.nlm.nih.gov/books/NBK341/)
  accompanies closure of the aortic and pulmonary valves. The scene synthesizes
  these vibrations with two decaying components per sound. The first pair drops
  from 58 and 74 Hz to 34 and 42 Hz, the second from 84 and 70 Hz to 50 and 44 Hz.
  Their chosen delays are 26 and 34 ms. A 210 Hz low-pass filter and a short
  synthetic impulse response suggest the effect of the chest wall.
- [OpenStax on conduction and ECG](https://openstax.org/books/pharmacology/pages/16-3-conduction-of-electrical-impulses)
  describes the P wave, QRS complex and T wave. The curve here sums bell curves
  timed to the model. In the guided signal view, amber at the AV node marks the
  delay and blue follows the travelling signal. The markers, muscle deformation,
  valve motion, sounds and ECG all use one clock.
- The opening and heart rate views run at the selected tempo. In the other
  views the beat is slowed so viewers can compare individual events. A complete
  trip through the illustrated vessels takes less time than in the body.

## Comparing the two closures in one cycle

[OpenStax A&P 2e §19.3](https://openstax.org/books/anatomy-and-physiology-2e/pages/19-3-cardiac-cycle),
especially “Pressures and Flow”, “Ventricular Systole”, “Ventricular Diastole”
and figures 19.28–19.29, was checked for the sequence of chamber pressure,
valve closure, flow, electrical activation and sound. No illustrations,
recordings, waveform samples or code from the book were used.

The reference trace uses the existing 70 beats/min clock. Zero is the sinus
impulse. One cycle takes 60,000 / 70 ms. In this model the R peak is near
193 ms. The inlet valves close at 209.44 ms, the outlets open at 263 ms,
the T peak is near 469 ms, and the outlets close at 557 ms. The inlet
valves reopen at 637 ms. The gap is 347.56 ms, displayed as about 0.35 s.
These times are a teaching example, not measurements or normal ranges.
The ECG curve and the vertical valve marks represent different quantities.

The camera follows the left ventricle. The model groups the left and right
valve movements. Each sound includes two acoustic components as described
above. Real valves can close slightly apart. Pressure comparisons indicate
the gradient driving a phase in an ideal one-way model. No pressure values,
inertia, transient backflow or clinical measurements are simulated. The flow
arrow uses the instantaneous modeled change of ventricular volume. With
little or no change, the panel reports a pause in flow across the valves.

Playing one cycle takes about 6 seconds at 7× the modeled duration. Holding
an event shows the preceding 65 ms over 0.91 seconds (14×). A tap, release
or reduced-motion selection can land directly on the same closure. Sounds
keep their original pitch and duration. Only their trigger times move.
Manual comparisons and the guided example have distinct states. On this
comparison screen, the crossing requests one sound and the corresponding
visible cue releases it as the controls update. This keeps the oscillator
from getting a long frame ahead of the valve indicator. Seeking, pausing
and leaving discard pending cues. A missed cue is not replayed later.
Physical screen and speaker latency can still differ. The stopped comparison
draws on demand. Once the camera, cut and blood shading have settled, the
same 3D view and ECG need no repeated draws. Moving, resizing, or choosing
another valve redraws the view. No new external assets were added.

The ECG doubles as the timeline, so there is one line to drag and no second
slider. In the signal steps only the stretch being told is lit: the P wave,
the flat stretch while the signal waits at the AV node, the QRS complex or
the T wave. In the comparison, two ticks run from the curve to the two sound
buttons. The left ventricular volume shows once both closures are compared.
The pressure comparison and the time in milliseconds are behind “Show
readings”. Screen readers always get them.

After a comparison, the bracket over the ECG measures the time from one
closure to the other. Its height has no physiological meaning. Each button
lights for the next 55 model milliseconds as a visual cue, independent of
the selected valve. That interval is for readability, not sound duration.

An illustrative warm light follows the actual selected valve mesh. The
same left-sided cut stays in place, with the blood shader's strength reduced
to 75% of the standard cutaway. Neither the highlight nor that transparency
is a property of blood. With Data Saver, a 2G-class connection, at most four
logical CPUs or at most 4 GiB of reported memory, the scene keeps the
1,024-pixel textures and omits the additional high-resolution downloads.
If at least seven of eight short measurement windows stay below 25 frames
per second, the 3D drawing buffer can step down to 0.85 pixels per CSS
pixel after supersampling has been shed. It can return to one pixel per
CSS pixel once the monitor reports sustained smooth frames. Labels and
the ECG do not share that buffer. If WebGL resources are lost while a
valve is parked, the blood layer is redrawn on restoration.
