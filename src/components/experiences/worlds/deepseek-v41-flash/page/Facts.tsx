import { MagnifyingGlassPlus } from '@phosphor-icons/react'
import { useEffect } from 'react'
import { Action, Card } from '~/components/experiences/world-kit'
import type { Lang } from '../contract'
import { sentences } from '../reader/corpus'

const SNAPSHOT = 'https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/tree/314113f8a7dadb388215396ba5fbee2c610a04d6'
const REPORT = 'https://arxiv.org/abs/2609.19969'
const lessons = { zh: new Set(sentences('zh').map(s => [...s.who, s.verb, ...s.tail].join())).size, en: new Set(sentences('en').map(s => [...s.who, s.verb, ...s.tail].join())).size }

/** What comes from DeepSeek and what this page worked out by itself. */
export function Facts({ lang, line, onClose, onDeep }: { lang: Lang; line: (zh: string, en: string) => string; onClose: () => void; onDeep: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  return <Card kicker={line('这一页的依据', 'Where this comes from')} title={line('哪些是真的，哪些是小模型算的', 'What is real, what is the tiny model')} closeLabel={line('关闭', 'Close')} onClose={onClose}>
    <p><b>{line('来自 DeepSeek 的公开资料', 'From DeepSeek’s published files')}</b><br />{line(
      '「苹果」的编号 19416。共 40 层，每层 384 位专家里选 6 位，另有 1 位共用。写一个词，再接着算下一个。',
      'The number 6939 for “bank”. 40 layers, each with 384 experts, six chosen and one shared. It writes one piece at a time.')}</p>
    <p><b>{line('来自教学用的小模型', 'From the tiny teaching model')}</b><br />{line(
      `线的粗细、偏向哪边、请到谁、接什么词，都是你的设备现算的。它只有两万多个数，学过我们写的 ${lessons.zh} 句短话。真模型的主干约有 5520 亿个数，没有在这里运行，这些结果不代表它会怎么答。`,
      `Line widths, the leaning, who gets called and what comes next are worked out on your device. It has some 22,000 numbers and learned from ${lessons.en} short sentences of ours. The real model’s backbone has about 552 billion numbers and is not running here. These results are not its answers.`)}</p>
    <p>{line('「专家」是一小块计算，不是人。坐在哪里没有含义。', 'An “expert” is a small block of arithmetic, not a person. Where they sit means nothing.')}</p>
    <p><a href={SNAPSHOT} target="_blank" rel="noreferrer">{line('官方模型文件', 'Official model files')}</a>{lang === 'zh' ? '　' : ' · '}<a href={REPORT} target="_blank" rel="noreferrer">{line('技术报告', 'Technical report')}</a></p>
    <Action outline icon={MagnifyingGlassPlus} onClick={onDeep}>{line('再往里看', 'Look deeper')}</Action>
  </Card>
}
