/** What is said in each view. English is in the dictionary. */
import type { Region } from './cortex'

export type Words = { title: string; text: string }
export const thinkWords: Words = { title: '他在脑子里写字', text: '他摔伤了脊髓，手动不了，可大脑还会发出写字的命令。电脑从 192 个电极听到的放电里，算出笔尖每一刻往哪儿走。画出这个字母的那套算法，从来没见过它。' }
export const regionWords: Record<Exclude<Region, 'none'>, string> = {
  move: '这一条管动作，从脚到脸排成一排', feel: '这里管触觉', see: '这里管看东西', hear: '这里管听声音', speak: '这里和说话有关', plan: '这里管打算、做决定', space: '这里管东西在哪儿', meaning: '这里管认东西、记意思', balance: '小脑，让动作又稳又准', alive: '脑干，管呼吸和心跳',
}
export const wordWords = (repeats: number, heard: number, done: boolean): Words =>
  heard <= 8 ? { title: '只剩几个电极，认不出了', text: '每个电极只听得见身边几个神经细胞。人太少，拼不出笔往哪儿走。' }
    : heard < 60 ? { title: '电极少了，字开始散', text: '拔掉一多半还能凑合认，再少就只剩一团。所以大家都在往里放更多电极。' }
      : repeats === 1 ? { title: '只听一遍，字歪歪扭扭', text: '神经细胞放电本来就忽多忽少。每个字母他只写了一遍，电脑就得在杂音里猜笔画。' }
        : repeats < 9 ? { title: '多听几遍，字就站稳了', text: '每一遍的杂音都不一样，笔画却是一样的。加在一起，杂音就互相抵掉。' }
          : { title: done ? '这就是他的笔迹' : '用他的笔迹写个词', text: '每个字母，他都在脑子里写过 27 遍。这些笔画是从真实的放电里算出来的，没有人描过。' }
export const diveWords = (deep: number, resting: boolean): Words =>
  deep < 0.2 ? { title: '从整颗大脑开始', text: '金线就贴在管手的那一小段上。往里走。' }
    : deep < 0.46 ? { title: '两片电极，各 4 毫米见方', text: '一共 192 个金点。每个金点底下，都有一根针扎进大脑。' }
      : deep < 0.8 ? { title: '每根针 1.5 毫米长', text: '针扎在皮层里，那是大脑外面薄薄的一层，几毫米厚，神经细胞就住在这里。' }
        : resting ? { title: '他歇着，它们也安静了', text: '让他什么都别做，这根针一秒只听到十来下。你听到的是真实的速度。' }
          : { title: '他一想写字，它们就响', text: '针尖只听得见身边几个神经细胞。细胞放一次电，就「噼」一声。他想写字的时候，这根针一秒能听到五十多下。' }
export type Drawn = 'empty' | 'drawing' | 'done'
export const drawWords = (state: Drawn, repeats: number, heard: number): Words =>
  state !== 'done' ? { title: '你写一笔，看它们怎么响', text: '用手指或鼠标写，写什么都行。这里的放电是模拟的：这些电极对他的笔怎么反应，就照样对你的笔反应。' }
    : heard < 30 ? { title: '电极太少，读不回来了', text: '白线是你写的，金线是电脑从放电里读回来的。多开几个电极试试。' }
      : repeats === 1 ? { title: '只听一遍，读回来是这样', text: '白线是你写的，金线是电脑从放电里读回来的。它看不见你写了什么，只能数放电。' }
        : { title: '电脑从放电里读回来了', text: '白线是你写的，金线是电脑读回来的。它看不见你写了什么，只能数放电。' }
export const talkWords = (at: number, end: number): Words =>
  at < 9.2 ? { title: '“你想对年轻时的自己说什么？”', text: '有人这样问他，他就在脑子里一个字母一个字母地写。放电是那一天的真实记录，快慢也是真的。' }
    : at < end - 2.7 ? { title: '他正在写回答', text: '电脑每认出一个字母，它就出现在这里，和当时一样快。字形用的是他平时的笔迹。' }
      : { title: '“耐心点，会好起来的。”', text: '他写的是 be patient, it will get better。电脑当场认成了这一行，几处错字原样留着。' }
export type Page = Words & { source?: string; url?: string }
export const mindPages: Page[] = [
  { title: '它能读心吗？', text: '不能。电极只贴在管手的那一小块上，听到的是「手要往哪儿动」。他在想谁、想吃什么，它一个字也听不到。他不想写，笔就不动。' },
  { title: '那个“写字”是真的在写吗？', text: '是他在使劲写，只是手没有动。伤的是脊髓，命令传不到手上。受伤好几年以后，大脑里管写字的那一块还照样工作。', source: 'Willett 等，2021', url: 'https://doi.org/10.1038/s41586-021-03506-2' },
  { title: '平时也是这样画出来的吗？', text: '不用画。打字的时候，电脑直接认出是哪个字母，一分钟约 90 个。这里把 27 遍加起来，倒着算出笔尖的路，是为了让你看见放电里真的藏着笔画。', source: 'Willett 等，2021', url: 'https://doi.org/10.1038/s41586-021-03506-2' },
]
