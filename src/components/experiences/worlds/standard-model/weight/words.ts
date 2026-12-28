import type { Level } from './journey'

/** Chinese, then English. */
export type Words = readonly [zh: string, en: string]

export const opening = {
  title: ['你的体重，从哪儿来？', 'Where does your weight come from?'],
  text: ['站上来，60 公斤。这些重量，到底是什么东西的重量？', 'Sixty kilos on the scale. Sixty kilos of what, exactly?'],
} satisfies Record<string, Words>

export const levels: Record<Level, { title: Words; text: Words }> = {
  foot: { title: ['从脚背钻进去', 'In through the foot'], text: ['一路往里，看看重量藏在哪儿。', 'Keep going in, and see where the weight is hiding.'] },
  skin: { title: ['皮肤', 'Skin'], text: ['最外面这一层，你大约每个月就换一遍。', 'You replace this outer layer about once a month.'] },
  cell: { title: ['细胞', 'Cells'], text: ['你有大约三十万亿个。', 'You have about thirty trillion of them.'] },
  molecule: { title: ['分子', 'Molecules'], text: ['大多是水。一个氧，带着两个氢。', 'Mostly water. One oxygen, two hydrogens.'] },
  atom: { title: ['原子', 'An atom'], text: ['外面这团电子，几乎没有重量。原子要是有足球场那么大，有重量的那颗核只有一粒芝麻。', 'The cloud of electrons weighs next to nothing. If the atom were a football pitch, the part that has the weight would be a sesame seed.'] },
  nucleus: { title: ['原子核', 'The nucleus'], text: ['八个质子，八个中子。重量差不多全在这儿。', 'Eight protons, eight neutrons. Nearly all the weight is here.'] },
  proton: { title: ['一个质子', 'One proton'], text: ['到底了。三颗小夸克，和一团翻腾的能量。', 'The bottom. Three small quarks, in a storm of energy.'] },
}
export const drawn: Words = ['示意：真的夸克小到量不出大小，也没有颜色。', 'A drawing. Real quarks are too small to measure and have no colour to see.']

export const take = {
  title: ['拿走里面的能量，还剩多重？', 'Take the energy out. How much is left?'],
  text: ['按住这团光，别松手。', 'Press and hold the light. Don’t let go.'],
  button: ['按住，拿走能量', 'Hold to take the energy out'],
  again: ['还给它，再来一次', 'Give it back and try again'],
  afterTitle: ['只剩 0.67 公斤', 'Only 0.67 kg left'],
  afterText: ['夸克和电子自己加起来，就这么重。和旁边那瓶水差不多。', 'That is all the quarks and electrons weigh by themselves. About as much as the bottle of water.'],
  bottle: ['一瓶水', 'A bottle of water'],
  thought: ['这是设想，真身体做不到。', 'A thought experiment. No real body can do this.'],
} satisfies Record<string, Words>

export const full = {
  title: ['你的体重，几乎全是能量。', 'Your weight is almost all energy.'],
  text: ['夸克和胶子在你身上每个质子、中子里不停翻腾，翻腾出 59 公斤多。E = mc²，就踩在你脚下。', 'Quarks and gluons never stop churning inside your protons and neutrons. That adds up to more than 59 kilos. E = mc² is right there under your feet.'],
} satisfies Record<string, Words>

export const wall = {
  title: ['找到底，一共 17 种', 'Seventeen kinds, and that’s all so far'],
  text: ['没人见过基本粒子长什么样。墙上是它们留下的痕迹，点开一张。', 'Nobody has seen what an elementary particle looks like. These are the traces they leave. Pick one.'],
} satisfies Record<string, Words>
