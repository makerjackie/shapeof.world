/** What the page says, by what is happening. Chinese is the key for the English dictionary. */
import type { Scene } from './film'
import type { Outcome } from './gene'

export type Say = { title: string; text: string }
/** `{n}` counts as doctors do, without the first one; `{was}` and `{now}` are amino acids, `{word}` the new three letters. */
export const outcomes: Record<Outcome, Say> = {
  none: { title: '再换别的字母试试', text: '这是基因开头的九个字组，管着链子上最先接的九颗。点一下字母，它就变成另一个。' },
  same: { title: '换了，等于没换', text: '{word} 说的还是{was}。同一种氨基酸常有好几种写法，造出来的链子一模一样。' },
  start: { title: '没有开头，开不了工', text: 'ATG 是“从这里开始”。它变了，就造不出正常的 β 链。两份都这样，血红蛋白不够，红细胞又小又淡。' },
  stub: { title: '到这儿就停了', text: '{word} 的意思是“停”。链子只接了 {got} 颗就松开。两份都这样，血红蛋白不够，红细胞又小又淡。' },
  sickle: { title: '就是这一个', text: '第 6 个氨基酸，{was}变成了{now}。链子照样接完，只是表面多了一小块怕水、发粘的地方。' },
  c: { title: '也有人是这样', text: '第 6 个从{was}变成{now}，叫血红蛋白 C。两份都变的人，红细胞会硬一些，一般只是轻微贫血。' },
  makassar: { title: '变了，却没见它害人', text: '第 6 个从{was}变成{now}，叫血红蛋白 G-Makassar。有记录的人都没因此生病。科学家还在小鼠身上试过，把致病的那个字母改成它。' },
  unsure: { title: '变成了另一种氨基酸', text: '第 {n} 个从{was}变成{now}。会有多大影响，光看这一个字母说不准，所以细胞先照圆的画。' },
}
/** Beside the cell: before the exchange, after it, and after it was undone. */
export const swap = {
  before: { title: '先看它原来的样子', text: '这个红细胞刚交出氧气，还是圆的。点一下发亮的 A，换成 T，再长一个细胞看看。' },
  after: { title: '弯成了镰刀', text: '30 亿个字母，只差这一个。细胞一交出氧气，里面就长出硬纤维，把它撑弯。再点一下，换回来。' },
  back: { title: '换回来，又圆了', text: '照 A 长出来的细胞，交出氧气以后还是圆圆的，软软的。' },
} satisfies Record<string, Say>
/** Along the shot. */
export const shot: Record<Scene, Say> = {
  copy: { title: '先抄一份带走', text: '红细胞还没长大、细胞核还在的时候，这段 DNA 被抄成一条 RNA。换掉的字母也照抄，只是 T 写成 U。' },
  gate: { title: '抄本出门，原稿留下', text: '它从细胞核壁上的小孔穿出去。' },
  read: { title: '三个字母，接一颗', text: '核糖体读到 GUG，接上缬氨酸，就是黄色这颗。原来的 GAG 会接上谷氨酸。' },
  fold: { title: '四条链，凑成一个血红蛋白', text: '它负责运氧气。整个分子照样折好，只是有两条链把黄色那颗露在外面，怕水，爱粘。' },
  fibre: { title: '一个粘一个，长成硬纤维', text: '没带氧的时候，黄色那颗正好卡进邻居身上的小坑。十四股拧成一根，从里面把细胞撑弯。' },
}
export const loose: Say = { title: '换回 A，就散开了', text: '原来那颗氨基酸不粘。血红蛋白挤得再满，也各走各的，细胞一直软软的。' }
export const blood = {
  leave: { title: '纤维顶着细胞的皮', text: '从里面退出来看，它就是那把镰刀。' },
  rich: { title: '装上氧，它又圆了', text: '红细胞每转一圈，都要把氧气交给身体。往左拖，把氧气拿走。' },
  low: { title: '弯了，挤不过去了', text: '硬细胞卡在细血管口，后面断了氧，会很疼。这就是镰状细胞病，全世界约 774 万人带着它生活。' },
  again: { title: '氧气回来，多数又圆了', text: '可是这样一圈圈弯下去，有的细胞就再也圆不回来了。' },
  none: { title: '圆的，软的', text: '最细的血管比红细胞还窄。它一弯腰，就挤过去了。' },
  one: { title: '只变一份，细胞还是圆的', text: '基因一份来自爸爸，一份来自妈妈。这里只有一份变了，氧气一样少，纤维却连不长。多数人一辈子没有感觉。' },
  two: { title: '两份都变，才会得病', text: '爸爸妈妈各带一份，自己多半没事。他们的每个孩子，有四分之一的可能两份都变。' },
  ill0: { title: '疟原虫住进来了', text: '它钻进红细胞，在里面长大。疟疾一年夺走约 60 万人，多数是非洲的小孩。' },
  ill1: { title: '错的这一份，救过很多人', text: '疟原虫在这种细胞里长不好。带一份的孩子，得重症疟疾的可能大约少九成。所以几千年下来，这个字母在疟疾多的地方留住了。' },
  ill2: { title: '两份都变，得了疟疾更危险', text: '好处只属于带一份的人。两份都变，已经是病，再得疟疾更难熬。' },
} satisfies Record<string, Say>
