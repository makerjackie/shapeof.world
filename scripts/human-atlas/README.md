# Packing the anatomy

    node scripts/human-atlas/pack.mjs public/assets/human-atlas/models public/assets/human-atlas/v2

Reads the published `models/` (decode.mjs) and writes `first.bin`, one file per
system and `concepts.bin`. The `v2/` folder is not in git; it goes to the asset
bucket. What changes on the way is in the world's `SOURCE.md`.
