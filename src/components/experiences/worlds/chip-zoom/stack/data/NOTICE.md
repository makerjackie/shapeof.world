# Third-party layout notices (opening scene)

`corner.czs` and `cells.czs` are derived from the Caravel harness layout:

- Caravel, Efabless Corporation and contributors, <https://github.com/efabless/caravel>
- Pinned commit `27cbe49c90ba5362ad52c9968dd98e035c30c74f`, file `gds/caravel.gds.gz`
  (SHA-256 of the gzip file `5d129edf0d68aa4d67438a6638c9a63e964b6f4d390968275cd525bd90b5f0ad`).
- The layout contains SkyWater Technology Foundry / Google `sky130_fd_sc_hd` standard cells
  and Efabless / open_pdks cells and pad-frame cells.
- All of these are licensed under the Apache License, Version 2.0. The full text is in
  `LICENSE-APACHE-2.0.txt` beside this file. The Caravel repository has no NOTICE file.

Modifications by Shape of the World (2026-12-19): clipped two windows of the bottom-right
corner of the die; kept the drawing layers listed in `manifest.json`; merged each layer and
split it into trapezoids; stored standard contact and via squares as their lower-left corners;
wrote integer coordinates in 5 nm units and compressed with gzip. Built by
`../../tools/build-stack.py`. No routing was added or inferred. These derived data keep the
Apache-2.0 license; they are not original CC BY-NC project content.

The original GDS (54.6 MB) is not stored in this repository. A copy is kept outside Git
for rebuilding; the URL and checksum above identify it.
