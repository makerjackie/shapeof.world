# 飞进《星月夜》

## The painting

Vincent van Gogh, *The Starry Night*, Saint-Rémy, June 1889. Oil on canvas, 73.7 × 92.1 cm. The Museum of Modern Art, New York, 472.1941: https://www.moma.org/collection/works/79802 . The painting is in the public domain.

`art/sky.webp`, `art/land.webp` and `art/cypress.webp` are cut from the 3840 px version of the Google Art Project photograph on Wikimedia Commons (Public Domain Mark 1.0): https://commons.wikimedia.org/wiki/File:Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg . Made 2026-12-29:

- resized to 1920 × 1520, cut into cypress, land and sky along hand-drawn outlines refined with GrabCut;
- the sky behind the cypress and the hills, and the ground behind the cypress, are filled in from what is next to them. These parts are ours, not Van Gogh's;
- `art/flow.webp` holds the direction of the paint: the structure tensor of the photograph, smoothed. Its top half is the line of the paint, stored as a doubled angle so that it has no seams; in the cores of the smaller stars, where the photograph shows only a dab, the ring is completed by us. Its bottom half is which way along that line the paint travels (left to right in the stream, one way round each star and whirl). A photograph does not show which way the brush went, so that half is our choice.

The sky on screen is painted again with about thirty thousand strokes, more on a large screen and fewer on a phone, that take their colour and direction from these files. They are not a copy of the real strokes one by one. The canvas is still: the drift, the depth of the sky and the flight are added. On tall and wide screens the sky goes on a little past the canvas, mirrored, until the painting hangs on the wall. In the steps "它其实一动不动" and "退回来" the sky is the photograph itself.

## What the words rest on

- Letter 777 to Theo, between about 31 May and about 6 June 1889: "This morning I saw the countryside from my window a long time before sunrise with nothing but the morning star, which looked very big." https://vangoghletters.org/vg/letters/let777/letter.html (read through the Internet Archive copy of 6 December 2023)
- The village is not visible from the window: MoMA, collection text for the painting (link above). Seen in a search summary only; the page itself could not be opened, so check it before relying on the wording.
- Brain imaging: P. P. Thakral, L. R. Moo, S. D. Slotnick, "A neural mechanism for aesthetic experience", *NeuroReport* 23 (2012) 310–313, https://doi.org/10.1097/WNR.0b013e328351759f . The reported sense of motion in Van Gogh paintings went with activity in the motion area MT+; how pleasant they were did not. Read in abstract only.

## The imagined village (`village/`)

Owner-supplied source: `starry-night-v7-source.zip`. SHA-256: `97b3e7022b9c15d5579e0ba665f7e12b1d16649aaca50f2240994ab521bceb82`.
The supplied attribution identifies MakerJackie and GPT-6 Astra Pro. Initial model uses registered id `gpt-6`; AI is provenance, not the artwork author. No third-party runtime libraries or remotely hosted scene assets are used.

A native scoped WebGL world, loaded only when the visitor asks for it from the last step. Changes on 2026-12-29: it opens on the whole view, the flight backs out of the sky instead of turning towards the bare hills, the raised bricks on the walls are gone and the surfaces carry broader brushwork. The comparison picture and the colours of its moon and stars come from `public/assets/worlds/starry-night/reference.webp`; see the note there.

Project-controlled source remains proprietary under the root LICENSE; this import does not grant rights in third-party material.
