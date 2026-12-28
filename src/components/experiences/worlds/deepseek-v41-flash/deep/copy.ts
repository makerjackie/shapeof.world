import { told, newcomers, verbs, type Depth, type Under } from './state'
import type { Lang } from '../topic'

export type Line = (zh: string, en: string) => string

export const chapterNames = {
  stack: ['四十层', '40 layers'], far: ['回头看', 'Look back'], path: ['请专家', 'Experts'], pick: ['挑个词', 'Pick'],
} as const satisfies Record<Depth, readonly [string, string]>

/** The words beside each drawing. `before` is the verb that was in the sentence a moment ago. */
export function tell(lang: Lang, line: Line, p: Under, before: number | null): { title: string; text: string } {
  const now = told(lang, p.verb), next = now.next.text
  switch (p.at) {
    case 'stack': return {
      title: line('这张纸下面，还有 40 层', 'Under this page, 40 more layers'),
      text: p.layer === 40
        ? line('穿过 40 层，下一个词才写出来：「' + next + '」。要再写一个，就从头再走一遍。', 'Forty layers down, the next word is out: “' + next + '”. For the word after that, it starts again at the top.')
        : line('每写一个词，都要从最上面走到最下面。每层都回头看一遍，再请 6 位专家。上下拖着翻翻看。', 'To write one word, it goes all the way down. Every layer looks back again and calls six experts. Drag up and down to leaf through.'),
    }
    case 'far': return {
      title: line('写得再长，细看的也只有几百处', 'However long the text, it studies a few hundred spots'),
      text: p.long > 19.9
        ? line('1,024 张纸，每张 1,024 个词，它全装得下。可写下一个词，一层最多细看红的这 640 处。', '1,024 sheets of 1,024 words, and it can hold them all. Yet for the next word a layer studies 640 spots at most, the red ones.')
        : line('最近的 128 个词全看。更早的，一层最多挑 512 处。红的就是它细看的。把文章拉长试试。', 'It looks at all of the last 128 words. From everything before, a layer picks 512 spots at most. Red is what it studies. Now make the text longer.'),
    }
    case 'path': {
      const title = line('每一层，都有自己的 384 位专家', 'Every layer has 384 experts of its own')
      if (before === null || before === p.verb) return { title, text: line('一张是一层，一个点是一位。总共 15,400 位，写这一个词只请了 280 位。换个词，看红线换条路走。', 'One sheet is a layer, one dot an expert. Of 15,400 in all, 280 help with this word. Swap the word and watch the red thread take another route.') }
      const old = told(lang, before), fresh = newcomers(old.floors, now.floors), verb = verbs(lang)[p.verb], same = old.next.id === now.next.id
      return { title, text: line('换成「' + verb + '」，请来的人里换了 ' + fresh + ' 位。' + (same ? '走的路变了，写出来的还是「' + next + '」。' : '走到底，写出来的词也变了：「' + next + '」。'),
        'With “' + verb + '”, ' + fresh + ' of the experts are new. ' + (same ? 'A different route, and still it writes “' + next + '”.' : 'And the word at the end has changed too: “' + next + '”.')) }
    }
    case 'pick': return {
      title: line('它认识的词，全在这一页', 'Every word it knows, on one page'),
      text: p.picked
        ? line('它给每个词都打了分，挑一个写上去。红点越大，分越高。这次是「' + next + '」，' + now.next.id + ' 号。', 'It scores every one of them and writes one down. The bigger the red dot, the higher the score. This time it is “' + next + '”, number ' + now.next.id.toLocaleString('en-US') + '.')
        : line('一共 129,280 个，一小笔就是一个。超过一半是拉丁字母拼的，中文占四分之一多。拖着放大镜，随便看看。', '129,280 of them, one small stroke each. More than half are spelt in Latin letters, over a quarter are Chinese. Drag the glass and read a few.'),
    }
  }
}

export const source: Record<Depth, readonly [zh: string, en: string]> = {
  stack: ['层数是真的，请谁由小模型决定', 'Real layers, tiny model’s picks'],
  far: ['数量是真的，挑中哪里是示意', 'Real limits, spots drawn by chance'],
  path: ['人数是真的，请谁由小模型决定', 'Real count, tiny model’s picks'],
  pick: ['词和编号来自官方词表', 'DeepSeek’s own list'],
}
export const scored = ['词表是官方的，分数由小模型打', 'Official list, tiny model’s scores'] as const
