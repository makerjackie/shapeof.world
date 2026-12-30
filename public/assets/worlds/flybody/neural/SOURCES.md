# MaleCNS v1.0 · skeleton sample

[MaleCNS download](https://male-cns.janelia.org/download/) · [June 8, 2026 release](https://male-cns.janelia.org/release/) · accessed 2026-12-30.

Credit goes to the FlyEM Project Team, HHMI Janelia Research Campus, the University of Cambridge Department of Zoology, the MRC Laboratory of Molecular Biology and Google Research. These data and their derivatives retain the [Creative Commons Attribution 4.0 International licence](https://creativecommons.org/licenses/by/4.0/) ([text](LICENSE.txt)). No endorsement is implied.

Shape of the World, 2026-12-30. We selected 1,200 traced cells by display group from the previous MaleCNS annotation table. The source was [body-annotations-male-cns-v1.0-minconf-0.5.feather](https://storage.googleapis.com/flyem-male-cns/v1.0/connectome-data/flat-connectome/body-annotations-male-cns-v1.0-minconf-0.5.feather), SHA-256 `2177e246113e4cfbf1e7772ec37c6da1955ff22e8063d0b1f833101f99a9a3b2`. The reproducible input is the [list of body IDs](../../../../../scripts/flybody/neurons.json). Each [skeleton](https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-precomputed/11180) is requested by ID.

The [conversion](../../../../../scripts/flybody/brain.mjs) crops the CNS, favours long branches, simplifies the centre lines and quantises coordinates. Colours and line widths aid visibility. The male brain sample is placed in a separate female model for illustration. It shows morphology only. Whole-brain counts in the accompanying text come from a [separate female study](https://doi.org/10.1038/s41586-024-07558-y).
