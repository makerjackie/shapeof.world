# 夜间露天咖啡座

## The painting

Vincent van Gogh, *Terrace of a Café at Night (Place du Forum)*, Arles, about 16 September 1888. Oil on canvas, 80.7 × 65.3 cm. Kröller-Müller Museum, Otterlo, KM 108.565: https://www.krollermuller.nl/en/collection/vincent-van-gogh-terrace-of-a-caf-at-night-place-du-forum-km-108-565 . The painting is in the public domain.
`art/painting.webp` is the Yorck Project reproduction from Wikimedia Commons (public domain), resized to 900 px wide: https://commons.wikimedia.org/wiki/File:Vincent_Willem_van_Gogh_-_Cafe_Terrace_at_Night_(Yorck).jpg

## What the words rest on

Letter 678 to his sister Willemien, Arles, 9 and about 14 September 1888, https://vangoghletters.org/vg/letters/let678/letter.html (read through the Internet Archive copy of 6 December 2023):

- "The gables of the houses on a street that leads away under the blue sky studded with stars are dark blue or violet, with a green tree. Now there's a painting of night without black. With nothing but beautiful blue, violet and green, and in these surroundings the lighted square is coloured pale sulphur, lemon green."
- "it's the only way of getting away from the conventional black night with a poor, pallid and whitish light".

The Chinese is our translation of the museum's English. "Without black" is his claim about the picture; the end of the street looks close to black in reproductions, and the page says so.

Yellow and blue next to each other make each other look stronger (simultaneous contrast); the museum's page describes the same yellow against blue (seen in a search summary, not on the page itself). Taking the yellow out on screen gives everything that has yellow in it, the greens too, a blue instead; `withoutYellow` in `model.ts` and the shader use the same sum, and a test keeps blue pixels untouched. How dull the sky then looks depends on the viewer and the screen.

## The street

Owner-supplied source: `cafe-terrace.html`. SHA-256: `0fcd57f72480054a0b0c2eab1a834af49748e2e046a6d5ccdce24f15fc4547a7`.
The supplied attribution identifies MakerJackie and GPT-6 Astra Pro. Initial model uses registered id `gpt-6`; AI is provenance, not the artwork author. No third-party runtime libraries or remotely hosted scene assets are used.

A native scoped WebGL world with the supplied geometry. On 2026-12-29 its own header, dock, dialogs, map and music were removed; the shared controls of the site lead through it now. The street, the interior, the lane and the rooftops are an imagined extension of the painting, not an archaeological reconstruction.

Project-controlled source remains proprietary under the root LICENSE; this import does not grant rights in third-party material.

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `cafe-terrace`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
