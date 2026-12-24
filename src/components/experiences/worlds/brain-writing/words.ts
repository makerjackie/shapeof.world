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
export type Page = Words & { source?: string; url?: string }
export const mindPages: Page[] = [
  { title: '它能读心吗？', text: '不能。电极只贴在管手的那一小块上，听到的是「手要往哪儿动」。他在想谁、想吃什么，它一个字也听不到。他不想写，笔就不动。' },
  { title: '那个“写字”是真的在写吗？', text: '是他在使劲写，只是手没有动。伤的是脊髓，命令传不到手上。受伤好几年以后，大脑里管写字的那一块还照样工作。', source: 'Willett 等，2021', url: 'https://doi.org/10.1038/s41586-021-03506-2' },
  { title: '平时也是这样画出来的吗？', text: '不用画。打字的时候，电脑直接认出是哪个字母，一分钟约 90 个。这里把 27 遍加起来，倒着算出笔尖的路，是为了让你看见放电里真的藏着笔画。', source: 'Willett 等，2021', url: 'https://doi.org/10.1038/s41586-021-03506-2' },
]
