import type { WorldExperience } from '../../types'

export default {
  id: 'lightning',
  publication: 'making',
  audioPolicy: 'world-owned-with-site-mute',
  title: '闪电怎么找到地面',
  posterTitle: '闪电怎么找到地面',
  posterHook: '树梢也会向天上伸出一缕光。',
  posterSource: '介质击穿模型 · 实时生长',
  question: '闪电真的是从天上劈下来的吗？',
  hook: '雷云下，几缕微光正从树梢和屋顶往上探。把时间拖慢，看看哪一缕会接上。',
  payoff: '在常见的负地闪里，先导带着负电向下伸。接通后，最明亮的回击向上跑回云里。',
  topicLabel: '闪电',
  translations: {
    en: {
      title: 'How lightning finds the ground',
      posterTitle: 'How lightning finds the ground',
      posterHook: 'A tree can reach for the sky with a thread of light.',
      posterSource: 'A dielectric breakdown model computed live',
      question: 'Does lightning really strike down?',
      hook: 'Faint threads of light reach up from a tree and a roof. Slow time down and see which one connects.',
      payoff:
        'In a typical negative cloud-to-ground flash, the leader carries negative charge down. Once the two paths connect, the bright return stroke races up into the cloud.',
      topicLabel: 'lightning',
    },
  },
  primaryCategoryId: 'earth-climate',
  provenance: { origin: 'ai-prototype', initialModel: 'gpt-6' },
  runtime: 'scene-3d',
  difficulty: 'intro',
  lane: 'time',
  renderer: 'lightning',
  experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' },
  duration: 90,
  evidence: 'modeled',
  accent: '#d7c6ff',
  related: ['typhoon-eye', 'rainbow'],
  sources: [
    {
      label: '美国国家气象局 · 负地闪',
      labelEn: 'NOAA National Weather Service · Negative flashes',
      url: 'https://www.weather.gov/safety/lightning-science-negative-charged-flash',
      note: '先导向下，回击向上。',
      noteEn: 'The leader travels down and the return stroke travels up.',
    },
    {
      label: '拉科夫和尤曼《闪电》表 1.1',
      labelEn: 'Rakov and Uman · Lightning, Table 1.1',
      url: 'https://assets.cambridge.org/97805210/35415/excerpt/9780521035415_excerpt.pdf',
      note: '先导的步长、间隔和回击的速度、温度、半径。',
      noteEn: 'Step lengths and intervals, return stroke speeds, temperature and radius.',
    },
    {
      label: 'Tran 和 Rakov · 拍下闪电接地的瞬间',
      labelEn: 'Tran and Rakov · The attachment process',
      url: 'https://doi.org/10.1038/s41598-017-14842-7',
      note: '高速摄影记录到接上和没接上的上行先导。',
      noteEn: 'High-speed images show both connected and unconnected upward leaders.',
    },
    {
      label: 'Niemeyer 等 · 介质击穿模型',
      labelEn: 'Niemeyer et al. · Dielectric breakdown model',
      url: 'https://doi.org/10.1103/PhysRevLett.52.1033',
      note: '每多长一段，就重新算周围的电场。',
      noteEn: 'The field is updated after each advance.',
    },
  ],
  fieldNotes: [
    {
      label: '哪一种闪电',
      labelEn: 'Which kind of lightning?',
      body: '多数闪电留在云里，有的从高塔向上发展。这里看的是最常见的落地情形，向下发展的负地闪。',
      bodyEn:
        'Most lightning stays in clouds. Some starts from tall towers. Here we follow the most common kind that reaches the ground, a downward negative flash.',
    },
    {
      label: '村子放大了',
      labelEn: 'A closer view of the village',
      body: '这座村子是虚构的。图中压缩了高空的距离，加粗了通道。二维电场决定各方向生长的机会，不能用来预测真实落点或划定安全范围。',
      bodyEn:
        'The village is fictional. Distances aloft are compressed and channels widened. A two-dimensional field weights the possible paths. This cannot predict real strikes or identify safe spots.',
    },
  ],
  presentation: 'full-bleed',
  transferBudgetMb: 4,
  fallback: 'text',
} satisfies WorldExperience
