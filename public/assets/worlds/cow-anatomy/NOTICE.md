# Fresh cuts atlas

Generated with the built-in ImageGen tool for this world. Illustrative food imagery, not photographs, measured anatomy or histology. Actual tissue patterns and restaurant cuts vary.

Grid: 4 columns by 3 rows; cells follow the atlas coordinates in cow-data.ts. The final cell is an empty plate. Runtime uses one local WebP atlas, 1448 x 1086 pixels, 509870 bytes, serving eleven small plate illustrations together (under the 1 MiB initial image budget). The 362-pixel cells are used at up to 295 CSS pixels. No higher-resolution detail images are preloaded.

Conversion: cwebp, quality 88, method 6; original dimensions and alpha preserved. Source retained in the private Codex generated-images directory. No exclusive copyright claim is made for AI-generated imagery.

## Generation prompt

Use case: scientific-educational. Asset type: ONE sprite atlas for an interactive Chaoshan beef hotpot food atlas. Create a single landscape 4:3 contact sheet, exactly FOUR equal columns by THREE equal rows, twelve equal SQUARE cells edge to edge with no gutters, borders, text, numbers or labels. Each cell has the identical uniform flat warm ivory background #f0e8d7 and a centered small round celadon-white porcelain plate viewed exactly overhead, plate occupying 85% of each cell, entirely inside cell. Premium editorial food photography, soft consistent natural light, appetizing realistic fresh RAW paper-thin meat slices arranged loosely in a fan of five slices, translucent irregular delicate edges, wet subtle highlights, no thick steaks, no garnishes, no utensils. Every plate separate. Cell contents left to right top to bottom: row1: thin pink beef tongue slices with very fine dense texture; delicately heavily marbled red neck beef slices; fine-grained shoulder beef slices with light marbling; shoulder beef slices with a SINGLE narrow pale connective tissue seam across each slice. Row2: pale ivory-yellow chest fat/connective tissue slices (no red lean meat); red fore shank slices with irregular pale branching connective tissue web; elongated red loin slices with delicate thin fat edge; red and white layered flank slices. Row3: lean red hindquarter slices; red hind shank slices with a prominent irregular branching connective tissue web; pale gray-beige omasum tripe leaf sheets with fine parallel layered folds, NOT honeycomb tripe; one empty matching porcelain plate. Maintain strict grid and identical plate size for CSS sprite extraction. No anatomy diagram, no clinical gore, no text anywhere. This is illustrative food imagery, not a claim of measured histology.

# The cow, its muscles and its skeleton

`plate-hide-v1.webp`, `plate-muscle-v1.webp`, `plate-bone-v1.webp` (2000 px wide) and the smaller `-s` versions (1100 px) are made from three lithographs by Hermann Dittrich (1868-1946) for W. Ellenberger and H. Baum, *Handbuch der Anatomie der Tiere fuer Kuenstler*, volume II, *Das Rind*, 3rd edition, Dieterich'sche Verlagsbuchhandlung, Leipzig (Wikimedia Commons gives 1889 and 1911-1925). They are not generated images. Scans: University of Wisconsin Digital Collections.

Licence: public domain. Wikimedia Commons marks all three files PD-Art (author's life plus 70 years) with the Creative Commons Public Domain Mark 1.0; checked 2026-12-29. No attribution is required, we give it anyway:

- https://commons.wikimedia.org/wiki/File:Das_Rind,_Tafel_1.jpg (the living animal)
- https://commons.wikimedia.org/wiki/File:Das_Rind,_Tafel_II.jpg (muscles)
- https://commons.wikimedia.org/wiki/File:Das_Rind,_Tafel_3.jpg (skeleton)

Changes: the three plates aligned to one another; paper tone, reference letters, leader lines and a library stamp removed; coloured by us (the originals are black on cream). On the muscle plate the head, horns, hooves and tail tip are taken from the first plate, so the head keeps its coat. The library stamp lay across the near hind foot on the skeleton plate; the small bones there were filled in from their surroundings and are not exact. No other bone was touched: the plate still shows the 7 neck vertebrae, 13 ribs and 6 lumbar vertebrae numbered on the original. The animal drawn is a dairy cow; the weights on the page are those of a fed beef steer.

# Map of the cuts

`src/components/experiences/worlds/cow-anatomy/regions.png` was drawn for this page over the muscle plate, after table 2 and figure A.19 of the Chaozhou standard DB4451/T 9-2024. The figure itself is not copied.

# Knife and scale

`knife-v1.webp` and `dial-v1.webp` were modelled and rendered for this page in Blender. The figures and the hand on the scale are drawn by the page.
