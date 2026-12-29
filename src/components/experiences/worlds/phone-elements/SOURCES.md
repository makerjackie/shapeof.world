# What counts as rock

Checked 2026-12-29. [Nassar et al., USGS](https://www.usgs.gov/publications/rock-metal-ratio-a-foundational-metric-understanding-mine-wastes) count both ore and waste rock moved to produce a unit of refined material. The study covers 2018 production. Its global ratios vary widely between metals and individual mines.

The [materials table](SOURCE.md#one-phone) and [calculation](numbers.ts) use Bookhagen, Krämer, Bastian and Hagelüken, [*Metalle in Smartphones und deren Recycling*, BGR/DERA, Commodity TopNews 77, May 2026, p. 2](https://download.bgr.de/zsn/205808/205808_01.pdf#page=2). They dismantled two best-selling 2024 models. The rounded average is 169 g, including a 46.8 g battery. Battery composition is estimated separately.

- [Table 2, p. 6](https://download.bgr.de/zsn/205808/205808_01.pdf#page=6) lists 6.3 mg gold, 0.4 mg palladium and 5.5 mg indium per phone excluding the battery. These per-device values govern the inventory. The text on p. 3 gives 0.7 mg palladium and Table 3 on p. 7 gives 5 ppm, so the report is inconsistent. We do not average those values.
- [The display section, p. 9](https://download.bgr.de/zsn/205808/205808_01.pdf#page=9) gives about 0.7 mg indium in the screen and 5 mg on the circuit board. It quotes 5.7 mg in all, slightly above Table 2. Only the screen portion appears in the touch experiment.
- [The comparison on p. 7](https://download.bgr.de/zsn/205808/205808_01.pdf#page=7) gives 52 g gold per tonne of battery-free phones and 3 g per tonne of ore. That is about 17 times the concentration. One gram of gold corresponds to about 159 phones or 330 kg of ore before losses.

| Quantity | Reproduction |
| --- | --- |
| Rock attributed to gold | 6.3 mg of gold × 3,046,349 kg of rock per kg of gold ≈ 19.2 kg of rock. |
| Total | Sum the mass of each of the 16 entries in `ROCK` times its ratio from [Nassar et al., Table S4](https://doi.org/10.1021/acs.est.1c07875). The result is about 40.7 kg, or roughly 40 kg in the story. |
| Gold share | About 47% of that sum. The [mass and ratio tests](phone-elements.test.ts) also read all 383 radii out of the packed model and check each of the seven groups. |

The opening puts the phone at the front so its outline is easy to see. The quarry is an illustration. The total is specific to this inventory and excludes materials outside the calculation. [Sources and licences](SOURCE.md) include the model limits and the original first-frame renders.
