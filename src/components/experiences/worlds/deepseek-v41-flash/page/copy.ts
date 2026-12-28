import type { Lang } from '../contract'
import { type Page, type Scene, page, view } from './state'

export type Line = (zh: string, en: string) => string
export type Deed = { kind: 'swap' | 'out' | 'back'; what: string } | null

/** Which side the reader comes down on, or neither. */
export const side = (lean: number) => lean > .75 ? 'a' : lean < .25 ? 'b' : null

/** The words beside the picture. They name what the reader did just now, so they are written from its numbers. */
export function tell(lang: Lang, line: Line, p: Page, before: Page | null, deed: Deed): { title: string; text: string } {
  const now = view(lang, p), meant = side(now.lean)
  const verb = page[lang].verbs[p.verb]?.trim() ?? ''
  const looked = now.units.map((u, i) => ({ u, w: u.kind === 'word' ? 0 : now.gaze[i] })).reduce((a, b) => b.w > a.w ? b : a).u.text.trim()
  switch (p.at) {
    case 'two': return {
      title: '',
      text: line('前半句只差一个词，AI 接着写的后半句却完全不同。跟着「苹果」进去看看。',
        'Change one word, and the AI writes a different ending. Follow “bank” inside and see why.'),
    }
    case 'same': return {
      title: line('进门时，两个「苹果」一模一样', 'At the door, both banks look the same'),
      text: line('AI 不认字，先把每个词换成编号。两个苹果都是 19416 号，叠在一起分毫不差。只看它自己，分不出是哪一个。',
        'Words go in as numbers. Both banks are number 6939, an exact match. The word alone gives nothing away.'),
    }
    case 'look': {
      const title = line('于是它回头，看前面的词', 'So it looks back at the words before')
      if (deed?.kind === 'out' && before) {
        const old = view(lang, before)
        if (!meant && !side(old.lean)) return { title, text: line('拿走「' + deed.what + '」，还是一半一半。这个词本来就帮不上忙。', 'With “' + deed.what + '” gone, it is still half and half. That word was no help anyway.') }
        if (Math.abs(old.lean - now.lean) < .1) return { title, text: line('拿走「' + deed.what + '」，意思几乎没变。它本来就没怎么看这个词。', 'With “' + deed.what + '” gone, the meaning hardly moves. It was barely looking there.') }
      }
      if (p.verb < 0) return { title, text: line('最要紧的词没了，它就拿不准了，两种都有可能。放回去，或者换一个。', 'Without its best clue it can’t decide. Either bank is possible. Put a word back in.') }
      if (!meant) return { title, text: line('水果和手机都能「' + verb.replace('的', '') + '」。它看过了，还是拿不准，两边各猜一半。', '“' + verb + '” fits either kind of bank. It looked, and it still can’t tell. Half and half.') }
      if (deed?.kind === 'swap' || deed?.kind === 'back') return { title, text: meant === 'a'
        ? line('现在它盯着「' + looked + '」，苹果就是水果。', 'Now it stares at “' + looked + '”, so the bank is beside a river.')
        : line('只换了一个词。它盯住「' + looked + '」，同一个苹果就成了手机。', 'Just one new word. It stares at “' + looked + '”, and the same bank is full of money.') }
      return { title, text: meant === 'a'
        ? line('线越粗，看得越重。它盯着「' + looked + '」，就知道这是水果。换掉这个词试试。', 'The thicker the line, the harder it looks. “' + looked + '” tells it there’s a river. Now change that word.')
        : line('线越粗，看得越重。它盯着「' + looked + '」，就知道这是手机。换掉这个词试试。', 'The thicker the line, the harder it looks. “' + looked + '” tells it there’s money here. Now change that word.') }
    }
    case 'ask': {
      const title = line('384 位专家，只请 6 位', '384 experts, and it calls just six')
      const old = before && before.verb !== p.verb ? view(lang, before).experts : null
      if (!old) return { title, text: line('专家帮它算下一个词。除了 1 位常驻，其余的都歇着，所以省力。换个词，看看谁会来。',
        'They work out the next word. One more is always on duty. The rest take a break, which saves effort. Now swap the word.') }
      const fresh = now.experts.filter(i => !old.includes(i)).length
      return { title, text: fresh === 6
        ? line('换成「' + verb + '」，来的 6 位全换了人。空心的是刚才那几位。', 'With “' + verb + '”, all six are different people. The hollow ones were here a moment ago.')
        : line('换成「' + verb + '」，6 位里换了 ' + fresh + ' 位。空心的是刚才走的。', 'With “' + verb + '”, ' + fresh + ' of the six are new. The hollow ones just left.') }
    }
    case 'write': {
      const title = line('写一个词，再从头看一遍', 'Write one word, then look back again')
      if (p.shown) return { title: line('同一个「苹果」，看了前面才知道是哪个', 'The same bank, told apart by the words before it'),
        text: line('这句写完了。换个词，它会写出另一种结局。', 'This one is finished. Swap the word and it writes a different ending.') }
      if (p.tail.length) return { title, text: line('「' + now.units[now.units.length - 1].text + '」接上去，就成了前面的词。它从头再看一遍，接着挑下一个。',
        '“' + now.units[now.units.length - 1].text.trim() + '” now belongs to the words before. It looks back over them all and picks again.') }
      return { title, text: line('它给每个能接的词打分，条越长，越可能。点一个接上。', 'It scores every word that could follow. A longer bar means more likely. Pick one.') }
    }
  }
}

/** What the picture is made of, in a few words. The card says the rest. */
export const source: Record<Scene, readonly [zh: string, en: string]> = {
  two: ['后半句由教学用的小模型写成', 'Endings by a tiny teaching model'],
  same: ['编号取自 DeepSeek 的官方词表', 'DeepSeek’s own numbers'],
  look: ['教学用的小模型算出来的', 'From a tiny teaching model'],
  ask: ['人数是真的，请谁由小模型决定', 'Real count, tiny model’s picks'],
  write: ['教学用的小模型写的', 'Written by a tiny teaching model'],
}
