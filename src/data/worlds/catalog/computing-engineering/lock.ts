import type { WorldExperience } from '../../types'

export default {
  id: 'lock',
  publication: 'making',
  audioPolicy: 'world-owned-with-site-mute',
  title: '一把锁',
  posterTitle: '一把锁',
  posterHook: '剖开一把黄铜锁，慢慢把钥匙推进去。',
  posterSource: '原创三维模型 · 五组弹子随齿面起落',
  question: '它怎么认得出你的钥匙？',
  hook: '一把钥匙推进去，五根小柱子上下跳。把外壳剖开，自己试试怎样才能转动锁芯。',
  payoff: '每根弹子分两截。钥匙的牙深浅不同，正好把五个接缝都送到锁芯边缘，锁芯才能转。',
  topicLabel: '弹子锁',
  translations: {
    en: {
      title: 'A lock',
      posterTitle: 'A lock',
      posterHook: 'Look inside a brass lock as you slide the key home.',
      posterSource: 'Original 3D model with five pins riding on the key',
      question: 'How does a lock know your key?',
      hook: 'Slide in a key and five pins rise and fall. Cut the lock open and see what it takes to turn the plug.',
      payoff: 'Each pin has two parts. The cuts in the key bring all five joints to the rim of the plug so it can turn.',
      topicLabel: 'Pin tumbler locks',
    },
  },
  primaryCategoryId: 'machines-mechanisms',
  runtime: 'scene-3d',
  difficulty: 'intro',
  lane: 'structure',
  renderer: 'lock',
  experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' },
  duration: 80,
  evidence: 'modeled',
  accent: '#ffc06c',
  related: ['watch-movement', 'sewing-machine'],
  sources: [
    {
      label: '美国国家标准局 · 弹子锁剖面',
      labelEn: 'National Bureau of Standards · Pin tumbler cylinders',
      url: 'https://www.govinfo.gov/content/pkg/GOVPUB-C13-7e8a2f7a8038a0b6fed8bfabad76eacd/pdf/GOVPUB-C13-7e8a2f7a8038a0b6fed8bfabad76eacd.pdf#page=44',
    },
    {
      label: '厂方维修手册 · 牙距和弹子长度',
      labelEn: 'Service manual · Spacing, depths and pin lengths',
      url: 'https://commercial.schlage.com/content/dam/allegion-us-2/web-files/schlage/technical-documents/Schlage_Primus_Service_Manual_108482.pdf#page=12',
    },
    {
      label: '黄铜锁体尺寸图',
      labelEn: 'Brass mortise cylinder dimensions',
      url: 'https://store.jlmwholesale.com/Documents/ILCOCYLINDERDATA.pdf#page=8',
    },
  ],
  fieldNotes: [
    {
      label: '哪些是示意',
      labelEn: 'What the model simplifies',
      body: '下弹子沿着钥匙齿面移动，弹簧随之伸缩。剖面只去掉前半边。手动抬起时，画面会替你托住弹子。锁舌和拨片简化了，忽略摩擦、回弹和制造偏差。',
      bodyEn:
        'The lower pins follow the key and the springs change length. The cut removes the near half. The model holds each pin where you leave it. The cam and bolt are simplified. Friction, bounce and manufacturing variations are omitted.',
    },
  ],
  provenance: { origin: 'ai-prototype', initialModel: 'gpt-6' },
  presentation: 'full-bleed',
  transferBudgetMb: 4,
  fallback: 'text',
} satisfies WorldExperience
