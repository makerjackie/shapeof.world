# flybody · material credits

The fly uses geometry and articulated joint frames from [TuragaLab/flybody, revision d015e9bfe441bd90ae431bac24c55cb74bdbce26](https://github.com/TuragaLab/flybody/tree/d015e9bfe441bd90ae431bac24c55cb74bdbce26/flybody/fruitfly/assets). HHMI Janelia Research Campus and Google DeepMind. The upstream [Apache License 2.0](LICENSE) applies to the body, including the modified meshes in the opening images.

Shape of the World, 2026-12-30. We converted MJCF transforms and OBJ geometry into a millimetre coordinate system, welded and simplified vertices, baked ambient occlusion, quantised the meshes, and packed them with meshoptimizer. At runtime the paired appendages are mirrored, with original materials, additional bristles, corneal facets and kinematic animation. Separately licensed policies, motion recordings and Figshare datasets are excluded.

The head contains [simplified MaleCNS skeletons](neural/SOURCES.md) from another specimen. Their alignment, colour and scale are illustrative. No material from the FlyWire public data release is included.

[Scientific references and modelling details](../../../../src/components/experiences/worlds/flybody/SOURCES.md) · [Rebuild scripts](../../../../scripts/flybody/). The small mesh and skeleton files live with the renderer. These third-party materials retain their upstream licences. No endorsement is implied.
