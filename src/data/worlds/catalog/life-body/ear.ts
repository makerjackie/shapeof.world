import type { WorldExperience } from '../../types'

export default {
  id: 'ear',
  publication: 'public',
  audioPolicy: 'world-owned-with-site-mute',
  title: '耳朵里的浪',
  poster: '/assets/posters/ear.webp',
  posterMobile: '/assets/posters/mobile/ear.webp',
  posterDesktop: '/assets/posters/desktop/ear.webp',
  posterPosition: '50% 50%',
  graphic: true,
  posterTitle: '耳朵里的浪',
  posterHook: '摊开耳蜗，看一个音能走多远。',
  posterSource: '本站耳蜗模型的行波，三个音同时响起时的画面',
  question: '声音进了耳朵，去了哪儿？',
  hook: '跟着一声轻响走到鼓膜背后，推一推三块小骨。摊开耳蜗，听听少了一处浪的旋律。',
  payoff:
    '鼓膜带动三块听小骨，把振动传进耳蜗的液体。高音在入口附近掀起最高的浪，低音要走得更深。毛细胞让振动变成神经信号，噪声可能永久损伤其中一些细胞。',
  topicLabel: '听觉',
  translations: {
    en: {
      title: 'Waves inside your ear',
      posterTitle: 'Waves inside your ear',
      posterHook: 'Unroll the cochlea and see how far a note travels.',
      posterSource: 'Three simultaneous notes in our simulation of the cochlea.',
      question: 'Where does sound go inside your ear?',
      hook: 'Follow a sound behind the eardrum and move three tiny bones. Unroll the cochlea and hear what happens when part of a tune goes missing.',
      payoff:
        'Three bones carry vibrations from the eardrum into the fluid of the cochlea. Waves from high notes peak near the entrance. Low notes peak deeper inside. Hair cells help turn motion into nerve signals. Noise can damage those cells permanently.',
      topicLabel: 'Hearing',
    },
  },
  primaryCategoryId: 'life-body',
  runtime: 'scene-3d',
  difficulty: 'intro',
  lane: 'flow',
  renderer: 'ear',
  experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' },
  duration: 145,
  evidence: 'modeled',
  accent: '#ffbc6b',
  related: ['eye', 'human-atlas'],
  sources: [
    {
      label: '美国国家耳聋及其他交流障碍研究所，听觉是怎么来的',
      labelEn: 'NIDCD, How do we hear?',
      url: 'https://www.nidcd.nih.gov/health/how-do-we-hear',
      note: '从耳道到耳蜗的传声路径，以及高低音在基底膜上的分布。',
      noteEn: 'The path from the canal to the cochlea and the places that respond to different pitches.',
    },
    {
      label: '鼓膜究竟能动多小',
      labelEn: 'How exceptional is the ear?',
      url: 'https://doi.org/10.1007/s10162-025-00988-z',
      note: '听阈附近约一皮米，是从测量向下推算的数量级。',
      noteEn: 'Near the threshold of hearing, eardrum motion is estimated to be on the order of a picometre.',
    },
    {
      label: 'Elliott 与 Ni，耳蜗的力学模型',
      labelEn: 'Elliott and Ni, an elemental model of cochlear mechanics',
      url: 'https://doi.org/10.1016/j.heares.2017.10.013',
      note: '沿用一维液体耦合与被动振子，另按人耳频率位置关系校准局部共振。',
      noteEn: 'A passive transmission line with local resonances calibrated to the human frequency map.',
    },
    {
      label: '格林伍德频率位置关系',
      labelEn: 'The Greenwood frequency–position function',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2432090/',
      note: '采用文中柯蒂器的位置公式。行波显示相对振幅，不能用来测试听力。',
      noteEn: 'Uses the organ of Corti map. The wave shows relative motion and cannot test your hearing.',
    },
    {
      label: '静纤毛尖端的小门',
      labelEn: 'The gates at the tips of stereocilia',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6496331/',
      note: '图 1 中的细丝连接相邻两排。离子通道在细丝的下端，靠近较短那根的顶端。',
      noteEn:
        'Figure 1 shows a tip link spanning two rows. The channel sits at the lower end of the link, near the tip of the shorter hair.',
    },
    {
      label: '世界卫生组织，怎样安全聆听',
      labelEn: 'World Health Organization, safe listening',
      url: 'https://www.who.int/news-room/questions-and-answers/item/deafness-and-hearing-loss-safe-listening',
      note: '看一周的平均声级和累计聆听时间。越响，建议的时间越短。',
      noteEn: 'Consider average sound level and total time each week. Louder sounds call for shorter listening times.',
    },
    {
      label: '美国国家耳聋及其他交流障碍研究所，噪声性听力损失',
      labelEn: 'NIDCD, noise-induced hearing loss',
      url: 'https://www.nidcd.nih.gov/health/noise-induced-hearing-loss',
      note: '人耳中死亡的听觉毛细胞无法再生。场景展示一种可能的损伤，不能预测个人听力。',
      noteEn:
        'Human hearing hair cells do not grow back after they die. The example cannot predict individual hearing loss.',
    },
    {
      label: 'Brinkmann 等，HUTUBS 人体扫描，2019',
      labelEn: 'Brinkmann et al., HUTUBS human head scan, 2019',
      url: 'https://doi.org/10.14279/depositonce-8487',
      note: '柏林工业大学，CC BY 4.0。取 pp19 的右耳和周围皮肤，裁切、减面、重接耳道并重新着色。',
      noteEn:
        'TU Berlin, CC BY 4.0. Right ear and surrounding skin from pp19, cropped, simplified, joined to a new ear canal and shaded.',
    },
    {
      label: 'Sieber 等，OpenEar v2 听小骨，2019',
      labelEn: 'Sieber et al., OpenEar v2 ossicles, 2019',
      url: 'https://zenodo.org/records/1473724',
      note: 'CC BY 4.0。取样本 ZETA 的三块听小骨，调整朝向、比例与关节接触面，细分并着色。',
      noteEn:
        'CC BY 4.0. Three bones from specimen ZETA, reoriented, rescaled, refined at the joints, subdivided and shaded.',
    },
    {
      label: '两组扫描的署名许可',
      labelEn: 'Attribution licence for both scans',
      url: 'https://creativecommons.org/licenses/by/4.0/',
      note: '改编的右耳与听小骨保留 CC BY 4.0 许可。',
      noteEn: 'The adapted ear and ossicles retain their CC BY 4.0 licence.',
    },
  ],
  fieldNotes: [
    {
      label: '空气怎么走',
      labelEn: 'What moves in the air',
      body: '耳道里的金点来回动，密的地方向前传。为了在短短的耳道里看清疏密，波长缩到百分之一，振动放慢 400 倍。鼓膜的透光和反光帮助看清锤骨柄，位移放大 5 亿倍，振动放慢 500 倍。',
      bodyEn:
        'The gold dots move back and forth as each compression travels down the canal. We shorten the wavelength by a factor of 100 and slow the motion by a factor of 400. Backlighting reveals the handle of the hammer. We magnify the eardrum’s motion 500 million times and play it at 1/500 speed.',
    },
    {
      label: '小骨怎样传力',
      labelEn: 'How the bones pass on a push',
      body: '米粒和听小骨用同一把尺画出，动作放大了。拿掉小骨时，演示的是空气直接遇到水的理想情况。装回后，金点跟着力走。约 17 倍指鼓膜有效面积与镫骨底板面积之比。',
      bodyEn:
        'The grain of rice and the bones share a scale. Their motion is exaggerated. Removing the bones shows an idealised boundary between air and water. With the bones back, gold dots trace the push. The eardrum’s working area is about 17 times the area of the stirrup’s footplate.',
    },
    {
      label: '为什么浪会停在不同地方',
      labelEn: 'Why the peaks fall in different places',
      body: '豌豆和耳蜗同比例。基底膜从入口往里越来越宽，也越来越容易弯。金色越亮，振幅越大。摊开时膜宽放大 8 倍，每个音的峰高单独调到 2 毫米。单音每秒振动一回，和弦与旋律的振动放慢 800 倍，换音的节奏照旧。',
      bodyEn:
        'The pea and the cochlea share a scale. The membrane gets wider and bends more easily farther in. Brighter gold means larger vibrations. Unrolled, the membrane appears eight times wider. We scale each note’s peak to 2 mm. Single notes vibrate once a second. Chords and tunes vibrate 800 times more slowly while the rhythm stays the same.',
    },
    {
      label: '毛束上的光点',
      labelEn: 'Two kinds of light',
      body: '近看时，细丝和通道都放大了，光点是流进毛细胞的离子。退远看，沿神经跑的是信号。拂过相邻毛束时，音高差特意拉大，方便听出手指的位置。',
      bodyEn:
        'Up close, the links and channels are enlarged. Points of light show ions entering the cell. Farther out, the lights along the nerve show signals. We spread out the pitches so you can hear where your finger is.',
    },
    {
      label: '少了哪些声音',
      labelEn: 'What goes missing',
      body: '分贝数只表示场景中的噪声。暗处表示噪声听损常见的频段。第二遍用滤波器削弱同一段旋律里相应的声音。每个人的听力不同，这段对比不能用来测听力。',
      bodyEn:
        'The decibel reading describes the scene. The dark patch shows a range often affected by noise. On the second pass a filter softens those frequencies in the same tune. Hearing varies from person to person. This comparison cannot test your hearing.',
    },
  ],
  provenance: { origin: 'human-led' },
  presentation: 'full-bleed',
  transferBudgetMb: 3,
  fallback: 'poster',
} satisfies WorldExperience
