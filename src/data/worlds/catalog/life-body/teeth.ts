import type { WorldExperience } from '../../types'

export default {
  id: 'teeth',
  publication: 'public',
  audioPolicy: 'world-owned-with-site-mute',
  title: '拆开一口牙',
  poster: '/assets/posters/teeth.webp',
  posterMobile: '/assets/posters/mobile/teeth.webp',
  posterDesktop: '/assets/posters/desktop/teeth.webp',
  posterPosition: '50% 49%',
  graphic: true,
  posterTitle: '拆开一口牙',
  posterHook: '从一条窝沟钻进牙髓，拉远看 28 颗牙怎样一起咬合。',
  posterSource: '牙体解剖与影像测量 · 原创实时三维示意',
  question: '表面只有一个小洞，牙齿里面发生了什么？',
  hook: '沿一颗磨牙的窝沟剖开牙釉质、牙本质和牙髓。拖动龋坏进程，拆看填料、修复冠和种植体，再把整口牙慢慢合上。',
  payoff:
    '牙冠上的小洞下面，病变可能已经在牙本质里铺开。补牙、根管治疗、牙冠和种植修复涉及的结构不同。模型简化了形态、过程和相对运动，诊疗要由牙医评估。',
  topicLabel: '牙齿与咬合',
  translations: {
    en: {
      title: 'Inside a Tooth',
      posterTitle: 'Inside a Tooth',
      posterHook: 'Follow a groove into the pulp, then pull back to see how 28 teeth fit together.',
      posterSource: 'Dental anatomy and imaging studies · Original real-time 3D model',
      question: 'What can a tiny hole hide inside a tooth?',
      hook: 'Cut through a molar to see enamel, dentin and pulp. Scrub through decay, lift a filling, a crown and an implant apart, then close a full bite.',
      payoff:
        'Decay can spread into dentin beneath a tiny opening. Fillings, root canal treatment, crowns and implants involve different structures. Anatomy, time and jaw motion are simplified. A dentist must assess treatment needs.',
      topicLabel: 'Teeth and bite',
    },
  },
  primaryCategoryId: 'life-body',
  runtime: 'scene-3d',
  difficulty: 'intro',
  lane: 'structure',
  renderer: 'teeth',
  experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' },
  duration: 210,
  evidence: 'modeled',
  accent: '#f6c581',
  related: ['digestion', 'eye', 'human-atlas'],
  sources: [
    {
      label: '美国牙医协会 · 牙齿解剖',
      labelEn: 'ADA · Tooth anatomy',
      url: 'https://www.mouthhealthy.org/all-topics-a-z/tooth',
    },
    {
      label: '下颌第一磨牙 · 教学尺寸图表',
      labelEn: 'Wheeler measurements · Mandibular first molar',
      url: 'https://mhcc.pressbooks.pub/app/uploads/sites/33/2021/09/4.15-Drawing-mandibular-1st-molar.pdf#page=4',
    },
    {
      label: '磨牙髓室与根分叉测量',
      labelEn: 'Azim et al. · Pulp chamber measurements',
      url: 'https://pubmed.ncbi.nlm.nih.gov/25146010/',
    },
    {
      label: '恒磨牙根和根管变异',
      labelEn: 'Zhang et al. · Molar root and canal variation',
      url: 'https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0134919',
    },
    {
      label: '牙釉质厚度测量',
      labelEn: 'Enamel thickness measurements',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12794409/',
    },
    {
      label: '牙周膜与咀嚼力',
      labelEn: 'Periodontal ligament and chewing forces',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3791550/',
    },
    {
      label: '美国国立牙科和颅颌面研究所 · 龋坏过程',
      labelEn: 'NIDCR · The tooth decay process',
      url: 'https://www.nidcr.nih.gov/health-info/tooth-decay/more-info/tooth-decay-process',
    },
    {
      label: '窝沟龋的表面和内部',
      labelEn: 'Optical imaging of occlusal lesions',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5367963/',
    },
    {
      label: 'Ekstrand 等 · 窝沟龋横向扩展的切片观察',
      labelEn: 'Ekstrand et al. · Sections through occlusal lesions',
      url: 'https://pubmed.ncbi.nlm.nih.gov/9667149/',
      note: '已成洞的龋损可能在釉质下方向两侧延伸。这里展示一种形状，模型尺寸不用于推测个人情况。',
      noteEn: 'Some cavitated lesions extend laterally beneath enamel. The model shows one illustrative geometry, with no diagnostic interpretation.',
    },
    {
      label: '美国国立牙科和颅颌面研究所 · 充填',
      labelEn: 'NIDCR · Dental fillings',
      url: 'https://www.nidcr.nih.gov/health-info/dental-fillings',
    },
    {
      label: '美国牙髓病学会 · 根管治疗',
      labelEn: 'AAE · Root canal treatment',
      url: 'https://www.aae.org/patients/root-canal-treatment/what-is-a-root-canal/',
    },
    { label: '美国牙医协会 · 牙冠', labelEn: 'ADA · Crowns', url: 'https://www.mouthhealthy.org/all-topics-a-z/crowns' },
    {
      label: '美国食品药品监督管理局 · 种植体',
      labelEn: 'FDA · Dental implants',
      url: 'https://www.fda.gov/medical-devices/dental-devices/dental-implants-what-you-should-know',
    },
    { label: '咬合关系与牙位', labelEn: 'NCBI Bookshelf · Occlusion', url: 'https://www.ncbi.nlm.nih.gov/books/NBK570625/' },
  ],
  fieldNotes: [
    {
      label: '同一个洞口',
      labelEn: 'The same opening',
      body: '预测和剖切都固定龋坏阶段。两条实线量中央剖面洞口和下方 1.5 毫米处的缺损宽度，虚线是预测。读数取到 0.1 毫米，仅为模型设定。龋坏需要时间积累。',
      bodyEn: 'The decay stage stays fixed. Solid lines span the opening and a section 1.5 mm below it. The dashed line shows your estimate. Readings to 0.1 mm describe this model only. Decay develops over time.',
    },
    {
      label: '这颗牙的尺寸',
      labelEn: 'A reference molar',
      body: '下颌第一恒磨牙模型的牙冠近远中宽约 11 毫米，冠高 7.5 毫米，根长约 14 毫米。剖面略弯以追踪根管，神经、血管和牙周膜适当加粗。牙根及根管形态存在个体差异。',
      bodyEn:
        'The crown is about 11 mm wide and 7.5 mm tall. The longest root measures about 14 mm. A curved cut follows the canals. Nerves, vessels and the ligament are thickened. Root and canal anatomy varies.',
    },
    {
      label: '进程与修复',
      labelEn: 'Decay and restoration',
      body: '回拖是重看示意进程。四种治疗分别举例，临床上有时会组合使用。种植示例从缺牙开始，省略手术和愈合过程。诊断和治疗选择需由牙医检查评估。',
      bodyEn:
        'Sliding back replays an illustrative sequence. The four examples may be combined in practice. The implant example starts with a missing tooth and omits surgery and healing. Diagnosis and treatment require a dental examination.',
    },
    {
      label: '咬合与声音',
      labelEn: 'Bite and sound',
      body: '演示不含智齿的 28 颗恒牙，以下颌为固定参照展示相对运动。交互拟音由 OpenAI Sound 生成。',
      bodyEn:
        'This 28-tooth dentition omits wisdom teeth. The lower jaw stays fixed to show relative motion. OpenAI Sound generated the interaction sounds.',
    },
  ],
  provenance: { origin: 'ai-prototype', initialModel: 'gpt-6' },
  presentation: 'full-bleed',
  transferBudgetMb: 1,
  fallback: 'poster',
} satisfies WorldExperience
