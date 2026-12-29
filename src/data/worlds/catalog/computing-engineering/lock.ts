import type { WorldExperience } from '../../types'

export default {
  id: 'lock',
  publication: 'public',
  audioPolicy: 'world-owned-with-site-mute',
  title: '一把锁',
  poster: '/assets/posters/lock.webp',
  posterMobile: '/assets/posters/mobile/lock.webp',
  posterDesktop: '/assets/posters/desktop/lock.webp',
  posterPosition: '50% 50%',
  posterTitle: '一把锁',
  posterHook: '剖开一把黄铜锁，慢慢把钥匙推进去。',
  posterSource: '原创三维模型 · 黄铜弹子锁与钥匙',
  question: '它怎么认得出你的钥匙？',
  hook: '推一推钥匙，看五根弹子怎么跳。自己改改钥匙的牙，再试试一把钥匙能不能开三扇门。',
  payoff: '钥匙上高高低低的牙，就是一串密码。每个齿谷把一处接缝送到锁芯边上，五处都对上了，锁芯才能转。',
  topicLabel: '弹子锁',
  translations: {
    en: {
      title: 'A lock',
      posterTitle: 'A lock',
      posterHook: 'Look inside a brass lock as you slide the key home.',
      posterSource: 'Original 3D model of a brass pin tumbler lock and key',
      question: 'How does a lock know your key?',
      hook: 'Watch five pins rise and fall. Cut a new key, then see how one key can open three doors.',
      payoff:
        'The cuts on your key spell out a code. Each brings a joint to the rim of the plug. Only when all five line up can it turn.',
      topicLabel: 'Pin tumbler locks',
    },
  },
  primaryCategoryId: 'machines-mechanisms',
  runtime: 'scene-3d',
  difficulty: 'intro',
  lane: 'structure',
  renderer: 'lock',
  experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' },
  duration: 135,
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
    {
      label: '制造偏差与孔壁接触',
      labelEn: 'Manufacturing tolerances and contact',
      url: 'https://www.sciencedirect.com/topics/computer-science/binding-pin-stack',
    },
    {
      label: '线轴形弹子的剖面与受力',
      labelEn: 'Spool pins in section',
      url: 'https://patents.google.com/patent/US9181728B2/en',
    },
    {
      label: '锁具术语表 · 中间弹子',
      labelEn: 'Lock terminology · Master pin',
      url: 'https://www.cdse.edu/Portals/124/Documents/glossary/PY104-glossary.pdf#page=110',
    },
    {
      label: '密歇根大学凯尔西博物馆 · 木锁复原图与馆藏记录',
      labelEn: 'Kelsey Museum · Karanis door lock, fig. 30 and object 64',
      url: 'https://lsa.umich.edu/content/dam/kelsey-assets/kelsey-publications/pdfs/karanis-revealed.pdf#page=87',
    },
    {
      label: '早期木锁的年代与起源争议',
      labelEn: 'Early medieval locks and keys · Evidence for the earliest locks',
      url: 'https://etheses.whiterose.ac.uk/25951/2/MVA503%20PhD%20thesis%20deposit%20v%201.pdf#page=44',
    },
  ],
  fieldNotes: [
    {
      label: '齿谷托住弹子',
      labelEn: 'How the key carries the pins',
      body: '圆头贴着齿面，弹簧随之伸缩。暖黄铜和冷钢色用来分清上下两截。手动对齐时，画面替你托住弹子。拨片与锁舌只保留传动部分，省略了摩擦和回弹。',
      bodyEn:
        'Rounded pins follow the blade under spring pressure. Brass and steel colours distinguish the two parts. The model holds the pins you lift by hand. It simplifies the cam and bolt and omits friction and bounce.',
    },
    {
      label: '十万种里留下多少',
      labelEn: 'How many cuts work together?',
      body: '这把钥匙有五个齿位，每处十档。相邻两齿相差超过七档，齿谷的平底会被另一刀削掉一部分。逐一数完，十万种里去掉 20,334 种，留下 79,666 种。这里只算这一条限制。调高齿谷代表换坯，装配架也随之换弹子。',
      bodyEn:
        'Five cuts with ten depths each give 100,000 patterns. Neighbours more than seven levels apart lose part of a flat. That rules out 20,334, leaving 79,666 before other restrictions. A higher cut means a fresh blank. The rack shows the matching replacement pins.',
    },
    {
      label: '间隙放大了多少',
      labelEn: 'A closer look at the clearance',
      body: '模型把单侧间隙放大七倍。拖动切换的是几组不同的孔位偏差，实际偏差没有统一数值。部分便宜锁配合较松，价格不能单独说明安全性。细腰弹子仍有两头挡着，锁芯动了一点也不等于能开。',
      bodyEn:
        'The model magnifies the radial clearance sevenfold. Drag to compare different examples of misalignment. Some cheaper locks fit more loosely, but price alone cannot tell you how secure a lock is. A spool pin can allow slight movement while its ends still block the plug.',
    },
    {
      label: '多出来的两把钥匙',
      labelEn: 'Two keys no one issued',
      body: '这三把锁各有两根弹子分成三截，每根都能在两个高度对齐。两处各选一种，合起来有四种齿形能开这扇门。住户和管理员只拿走了其中两种。',
      bodyEn:
        'Here, two pin stacks in each lock have three parts. Each can line up in two places. Two choices at each position give four working key patterns, but the resident and manager hold only two of them.',
    },
    {
      label: '埃及木锁有多老',
      labelEn: 'How old is the Egyptian lock?',
      body: '模型依据密歇根大学馆藏 KM 10238。木锁壳于 1929 年出土于埃及卡拉尼斯，年代为公元三至四世纪。木销经过现代修复，木钥匙为复制品。钥匙从侧面插入，木齿从下方托起销肩，另一只手才能把闩抽走。画面把两手的动作合在一起。',
      bodyEn:
        'The University of Michigan dates the wooden case, KM 10238, to the third or fourth century CE. Excavated at Karanis in Egypt in 1929, it has restored pins and a replica key. The key slides in from the side and lifts the pegs from below. One gesture also slides the bolt, a job for the other hand.',
    },
    {
      label: '四千年的说法从哪来',
      labelEn: 'Where did the 4,000 years come from?',
      body: '1799 年，德农把卡纳克神庙当时的木锁同他见到的古代浮雕联系起来。他没有留下那幅浮雕的图稿，今天也找不到可核实的对应图像。两河流域起源说的证据也很有限。还不能确定这种锁何时何地最早出现。',
      bodyEn:
        'In 1799 Vivant Denon linked the wooden locks at Karnak to a relief he described but never drew. No matching scene is known today. Evidence for an earlier origin in Mesopotamia is also scant. The date and place of invention remain uncertain.',
    },
  ],
  provenance: { origin: 'ai-prototype', initialModel: 'gpt-6' },
  presentation: 'full-bleed',
  transferBudgetMb: 4,
  fallback: 'poster',
} satisfies WorldExperience
