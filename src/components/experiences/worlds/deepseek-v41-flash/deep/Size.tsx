import { useEffect } from 'react'
import { Card } from '~/components/experiences/world-kit'
import type { Lang } from '../topic'
import { HAN } from './vocab'

const FILES = 'https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/'
const CONFIG = FILES + 'config.json', CARD = FILES + 'README.md', REPORT = 'https://arxiv.org/abs/2609.19969'

/** The numbers of the real model, all in one place, and what on these four sheets is not from it. */
export function Size({ lang, line, onClose }: { lang: Lang; line: (zh: string, en: string) => string; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  const rows: (readonly [string, string])[] = [
    [line('层数', 'Layers'), line('40，前 20 层编码，后 20 层解码', '40: a 20-layer encoder, then a 20-layer decoder')],
    [line('每层的专家', 'Experts in a layer'), line('384 位里请 6 位，另有 1 位常驻', '6 of 384, plus 1 always on')],
    [line('回头看', 'Looking back'), line('每层 64 路同时看', '64 heads in every layer')],
    [line('看哪里', 'Where it looks'), line('最近 128 个词，加上最多 512 处', 'The last 128 words, plus 512 spots at most')],
    [line('一次能装下', 'Holds at once'), line('1,048,576 个词', '1,048,576 words')],
    [line('认识的词', 'Vocabulary'), line('129,280 个，其中 ' + HAN.toLocaleString('en-US') + ' 个是中文', '129,280, of which ' + HAN.toLocaleString('en-US') + ' are Chinese')],
    [line('主干里的数', 'Numbers inside'), line('5520 亿。读一个词用约 80 亿，写一个词用约 160 亿', '552 billion. About 8 billion are used to read a word, 16 billion to write one')],
    [line('训练时读过', 'Read in training'), line('45 万亿个词，连图片在内', '45 trillion words, pictures included')],
  ]
  return <Card kicker={line('真模型的尺寸', 'The real model')} title="DeepSeek-V4.1-Flash" closeLabel={line('关闭', 'Close')} onClose={onClose}>
    <dl className="dsu-size">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    <p>{line('这里说的「词」是模型的最小单位：一个字、一个词、半个词或一个符号。开头两层只看最近 128 个。', 'A “word” here is the smallest piece the model handles: a word, part of one, or a sign. The first two layers only look at the last 128.')}</p>
    <p><b>{line('哪些不是真模型的', 'What is not from the real model')}</b><br />{line(
      '每层看谁多一点、请到谁，是教学小模型算的。它从前面那几步的结果出发，往下 40 层用的是固定的随机数，没有学过东西。它只认识三十来个词，分数也只打给这些词。长文章里挑中哪些地方，是随机画的。',
      'Where each layer looks and whom it calls come from a teaching model. It starts from the result of the earlier steps and goes down 40 layers on fixed random numbers that have learnt nothing. It knows some thirty words and scores only those. The spots picked in a long text are placed by chance.')}</p>
    <p><a href={CONFIG} target="_blank" rel="noreferrer">{line('官方配置', 'Official configuration')}</a>{lang === 'zh' ? '　' : ' · '}<a href={CARD} target="_blank" rel="noreferrer">{line('模型卡', 'Model card')}</a>{lang === 'zh' ? '　' : ' · '}<a href={REPORT} target="_blank" rel="noreferrer">{line('技术报告', 'Technical report')}</a></p>
  </Card>
}
