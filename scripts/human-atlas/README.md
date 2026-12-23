# Building the anatomy

`v3/` builds what the page reads now, `pack.mjs` built the older `v2/`. Neither output
folder is in git; both go to the asset bucket. What changes on the way is in the world's
`SOURCE.md` and in `public/assets/human-atlas/ATTRIBUTION.md`.

## v3

Needs Node, and Python with numpy, scipy, scikit-image, matplotlib and pillow. Put the sources
into a folder and name it in `HUMAN_ATLAS_DATA`:

    hra/female.glb  hra/male.glb     Human Reference Atlas, united female and male v1.10
    hra/female.csv  hra/male.csv     their node names and ontology ids, one pair per line
    bones/visible_human_3d_models/   BoneHub, Visible Human bones (CT/Mesh/01_Male and 02_Female, STL)
    cache/                           empty; every step writes here

Then, from an empty working folder:

    node v3/make-cache.mjs           read the sources
    node v3/atlas-cache.mjs          read the published male body
    python3 v3/align.py              match bones of both people
    python3 v3/fit.py                … one by one
    python3 v3/pose.py               turn her bones from lying to standing
    python3 v3/warp.py               bend his soft tissue to her bones, skin and organs
    python3 v3/lungs.py              fit the lungs into his chest
    python3 v3/fix.py                skin over bone, brain in skull
    python3 v3/dress.py              clothes, hair, brows
    python3 v3/assemble.py           both bodies with name, system and origin of every piece
    python3 v3/flow.py               way of the blood from the heart
    python3 v3/chapters.py           the close-ups
    node v3/pack.mjs public/assets/human-atlas/v3
    node v3/thumbs.mjs public/assets/human-atlas/v3/thumbs
    node v3/sides.mjs public/assets/human-atlas/v3   is anything called left lying on the right?

## v2

    node scripts/human-atlas/pack.mjs public/assets/human-atlas/models public/assets/human-atlas/v2
