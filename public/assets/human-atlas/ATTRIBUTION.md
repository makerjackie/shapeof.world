# Anatomy data attribution

BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.

- License: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html (updated 2025-02-27)
- Dataset: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
- License terms: https://creativecommons.org/licenses/by/4.0/
- Source geometry: `isa_BP3D_4.0_obj_99.zip`, BodyParts3D 4.0.
- English names and relationships: IS-A and PART-OF concept, element, and inclusion tables from the same archive.
- Publication: Mitsuhashi et al. (2009), BodyParts3D: 3D structure database for anatomical concepts. https://doi.org/10.1093/nar/gkn613

Adaptations: axes and units converted from millimeters/Z-up to meters/Y-up; translated to rest at the stage; geometry simplified using meshoptimizer with 0.2% relative error limit per structure; positions placed on a 0.01 mm grid and normals stored with 10 bits; packed into binary chunks; curated display system groupings and colors. The source contains 2,234 individual OBJ meshes; all remain represented. The combined hierarchy contains 3,432 named FMA concepts, which may reference multiple meshes. Original source identity is preserved in the manifest.

Source OBJ comments mention an older CC BY-SA 2.1 Japan license. The official current database license linked above supersedes that legacy text and explicitly permits redistribution and adaptation under CC BY 4.0.

BodyParts3D represents an adult male reference anatomy based on TARO MRI and anatomical illustration refinements. It is not a complete model of every possible human anatomical structure or variation. This interface is educational and is not a clinical tool.

## Second edition of the files (`v2/`)

Made from the files above by `scripts/human-atlas/pack.mjs`. Further changes: coincident vertices welded and normals left out; geometry simplified again (at most 0.1 mm for detailed files, 1 mm for the quick first file); some structures moved to the display system they belong to; plain shorts added by this project, and the skin under them left out. All 2,234 structures remain represented. BodyParts3D, © The Database Center for Life Science, CC BY 4.0.

## Third edition of the files (`v3/`)

Two bodies and seventeen close-ups, made by `scripts/human-atlas/v3/`. Sources:

- **BodyParts3D**, © The Database Center for Life Science, CC BY 4.0 (as above): the male body; and, bent to fit, her muscles, limb vessels, finger and toe bones, stomach, oesophagus, adrenal glands, pituitary, hyoid, nasal and rib cartilages; close-ups of gut, hand, foot, skull and male reproductive organs.
- **Human Reference Atlas / HuBMAP**, *3D Reference Organ Set for Female, united, v1.10* (Kristen Browne, Heidi Schlehlein) and *3D Reference Organ Set for Male, united, v1.10*. CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
  - https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.10/assets/3d-vh-f-united.glb
  - https://cdn.humanatlas.io/digital-objects/ref-organ/united-male/v1.10/assets/3d-vh-m-united.glb
  - Metadata: https://lod.humanatlas.io/ref-organ/united-female/latest and https://lod.humanatlas.io/ref-organ/united-male/latest
  - Paper: https://doi.org/10.1038/s41592-024-02563-5
  - Used for: her skin, organs, brain, heart, teeth, spinal cord and breasts; his lungs; the zones of the prostate; most close-ups.
- **BoneHub, Visible Human 3D models** (Seyed Hamidreza Alavi, Malte Asseln and co-workers), revision 9cdfccfc, CC BY 4.0. https://doi.org/10.57967/hf/10464, https://huggingface.co/datasets/BoneHub/visible-human-3d-models. Used for her bones and for both pelvises. See also Andreassen et al. (2023), Three Dimensional Lower Extremity Musculoskeletal Geometry of the Visible Human Female and Male, https://doi.org/10.1038/s41597-022-01905-2.

Changes: coordinates brought to metres, y up, facing the viewer; coincident vertices welded, normals left out, geometry simplified (at most 1 mm in the quick files, 0.14 mm in the detailed ones, 0.3 mm in the brain); her bones turned from lying to standing and the right arm mirrored from the left; her brain scaled to 94.8 %; her skin moved by up to 11.8 mm at 4.7 % of its points; male soft tissue bent to her bones, skin and organs, and the belly wall moved forward around her bowel; his lungs replaced and fitted; prostate zones scaled by 1.09; openings closed for cutting; several pieces moved to another system, or given another name or side than in the source; colours, clothes, her hair and brows are ours. The origin of every piece is stored in the files and can be shown on the page.

The people behind the Visible Human data left their bodies to science. These models are for learning. They do not stand for every body and are not a clinical tool.

## Historical assets (not included in the current release)

Earlier repository revisions included female reference anatomy: Kristen Browne and Heidi Schlehlein, Human Reference Atlas / HuBMAP, *3D Reference Organ Set for Female v1.5* (2023). CC BY 4.0. Geometry adapted for this viewer.

- Source DOI: https://doi.org/10.48539/HBM352.BTSQ.586
- Dataset: https://lod.humanatlas.io/ref-organ/united-female/v1.5
- Original GLB: https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.5/assets/3d-vh-f-united.glb
- License: https://creativecommons.org/licenses/by/4.0/

Adaptations: translated native meter/Y-up coordinates onto the stage, coincident vertices welded and source normals averaged, geometry simplified with a 0.2% per-structure relative error bound, and normals quantized. Colors and display systems are curated for this interface. All 888 source meshes are represented, with 1,073 source nodes available as selectable individual or compound concepts.

This is a reference assembly with whole-body surface and selected organs, including female reproductive anatomy. Its skeleton and muscle coverage is partial. It is not a complete model of every human structure or a single-person scan. Eight placenta/umbilical structures are classified under Pregnancy reference and hidden by default.
