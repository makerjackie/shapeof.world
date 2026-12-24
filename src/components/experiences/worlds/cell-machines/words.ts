/** What the page says, by what is happening. Chinese is the key for the English dictionary. */
import type { Outcome } from './code'

export const outcomes: Record<Outcome, { title: string; text: string }> = {
  same: { title: '一样，什么都没变', text: '六十四种字组里，三种是“停”，剩下的只对应二十种氨基酸，所以常有好几个说的是同一颗。这里第三个字母怎么改，接上的都是精氨酸。' },
  ill: { title: '换了一颗，真有人这样', text: '有些家族天生就带着这种改动。这颗本来帮脚抓牢路面，换掉以后，走几步就掉。最长的神经最先吃亏，腿会慢慢发僵。' },
  unknown: { title: '换了一颗', text: '这一颗正好管着脚抓路。换成这一种会怎样，我们没有查到病人的记录，不敢乱说。' },
  stub: { title: '读到“停”，造了一半', text: '这三个字母的意思是“到此为止”。链子提前松开，剩下一截没用的废料，细胞会把它拆掉。' },
}
