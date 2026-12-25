/** What the page says, by what is happening. Chinese is the key for the English dictionary. */
import type { Outcome } from './gene'

type Say = { title: string; text: string }
/** `{n}` counts as doctors do, without the first one; `{was}` and `{now}` are amino acids, `{word}` the new three letters. */
export const outcomes: Record<Outcome, Say> = {
  none: { title: '随便换一个字母', text: '这是基因开头的九个字组，管着链子上最先接的九颗。点一下字母，它就变成另一个。' },
  same: { title: '换了，等于没换', text: '{word} 说的还是{was}。同一种氨基酸常有好几种写法，造出来的链子一模一样。' },
  start: { title: '没有开头，开不了工', text: 'ATG 是“从这里开始”。它变了，机器多半不会在这里动手，这一份基因就造不出正常的 β 链。' },
  stub: { title: '到这儿就停了', text: '{word} 的意思是“停”。链子只接了 {got} 颗就松开，一小截，没有用。' },
  sickle: { title: '就是这一个', text: '第 6 个氨基酸，{was}变成了{now}。链子照样接完，照样折好，只是表面多了一小块怕水、发粘的地方。' },
  c: { title: '也有人是这样', text: '第 6 个从{was}变成{now}，叫血红蛋白 C。两份都变的人，红细胞会硬一些，一般只是轻微贫血。' },
  makassar: { title: '变了，却没见它害人', text: '第 6 个从{was}变成{now}，叫血红蛋白 G-Makassar。有记录的人都没因此生病。科学家还在小鼠身上试过，把致病的那个字母改成它。' },
  unsure: { title: '变成了另一种氨基酸', text: '第 {n} 个从{was}变成{now}。链子接得完，对身体有多大影响，光看这一个字母说不准。' },
}
export const blood = {
  round: { title: '圆的，软的', text: '最细的血管比红细胞还窄。它一弯腰，就挤过去了。' },
  one: { title: '只变一份，细胞还是圆的', text: '从爸爸妈妈那里各得一份基因，这里只有一份变了。两种血红蛋白掺在一起，平时连不成长纤维，多数人一辈子没有感觉。' },
  two: { title: '挤不过去了', text: '氧气一少，粘的地方一个搭一个，连成硬纤维，把红细胞撑成镰刀。它卡在细血管口，后面就断了氧，会很疼。这就是镰状细胞病。' },
  rich: { title: '氧气足，就看不出来', text: '血红蛋白装着氧的时候，粘的地方搭不上。可是血每转一圈都要交出一些氧，细胞就这样一遍遍变形，有的再也变不回来。' },
  ill0: { title: '疟原虫住进来了', text: '它钻进红细胞，在里面长大。疟疾一年夺走约 60 万人，多数是非洲的小孩。' },
  ill1: { title: '错的这一份，救过很多人', text: '疟原虫在这种细胞里长不好。带一份的孩子，得重症疟疾的可能大约少九成。所以几千年下来，这个字母在疟疾多的地方留住了。' },
  ill2: { title: '两份都变，得了疟疾更危险', text: '好处只属于带一份的人。两份都变，已经是病，再得疟疾更难熬。' },
} satisfies Record<string, Say>
export const inside = {
  loose: { title: '一个红细胞里，约两亿七千万个', text: '全是血红蛋白，一个挨着一个，各走各的。每个由四条链凑成，暗红的小片抓氧。' },
  some: { title: '粘的和不粘的，混在一起', text: '黄色是变了的那一颗。身边多半是不粘的，长纤维连不起来。' },
  fibre: { title: '十四股，拧成一根', text: '黄色就是变了的那一颗，正好卡进邻居身上的一个小坑。一个搭一个，越接越长，顶住细胞的皮，细胞只好跟着变形。' },
} satisfies Record<string, Say>
/** Said on the way from the ribosome to the blood. */
export const legs: Say[] = [
  { title: '自己折成一团', text: '接完就松手。没有谁来捏，长链自己折成了形。' },
  { title: '四条凑成一个', text: '两条这样的 β 链，加上两条 α 链，就是一个血红蛋白。' },
  { title: '装进红细胞', text: '一个红细胞里，约有两亿七千万个，挤得满满的。' },
]
