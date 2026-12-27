import type { WorldExperience } from '../../types'

export default {
  id: 'supermarket',
  publication: 'public',
  title: '一座大型超市是如何运作的？',
  poster: '/assets/posters/supermarket.webp',
  posterMobile: '/assets/posters/mobile/supermarket.webp',
  posterDesktop: '/assets/posters/desktop/supermarket.webp',
  posterTitle: '一座大型超市是如何运作的？',
  posterHook: '跟着一盒鲜奶走一趟，再接手这家超市。',
  posterSource: '冷链规范、门店物流与收银排队研究',
  posterPosition: '50% 50%',
  question: '冷库里还有牛奶，为什么货架却空了？',
  hook: '倒着追一盒鲜奶，穿过卖场、冷库和卸货口。再给同一批顾客开两次店，试试怎样少排队、少缺货。',
  payoff: '从冷库到货架也要花时间。把货送得更勤、收银台开得更多，都有成本。客流和账目来自教学模拟。',
  topicLabel: '超市与物流',
  translations: {
    en: {
      title: 'How does a supermarket work?',
      posterTitle: 'How does a supermarket work?',
      posterHook: 'Follow one milk carton, then run the store.',
      posterSource: 'Cold-chain guidance, retail logistics and checkout research',
      question: 'How can the shelf be empty when there’s still milk in the cold room?',
      hook: 'Trace a carton back to the loading dock. Then open the store twice for the same shoppers and see how to shorten lines and prevent stockouts.',
      payoff:
        'Milk takes time to get from storage to the shelf. More trips and more open lanes both cost money. Demand and accounts are simulated.',
      topicLabel: 'Retail logistics',
    },
  },
  primaryCategoryId: 'economy-society',
  runtime: 'scene-3d',
  difficulty: 'intro',
  lane: 'flow',
  renderer: 'supermarket',
  experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' },
  audioPolicy: 'world-owned-with-site-mute',
  duration: 270,
  evidence: 'modeled',
  accent: '#ffce69',
  related: ['tshirt-world', 'follow-the-money'],
  sources: [
    {
      label: 'GB 31605—2020《食品冷链物流卫生规范》',
      labelEn: 'GB 31605-2020 · Chinese cold-chain food logistics standard',
      url: 'https://www.baiyinqu.gov.cn/upfiles/file/20210524/1621848741328870.pdf',
      note: '第 3.5、4 和 6 节，参照标签要求、交接查验、温度记录与分批贮存原则。',
      noteEn: 'Sections 3.5, 4 and 6 cover label conditions, handoff checks, temperature records and separate lots.',
    },
    {
      label: '福建省农业农村厅 · 乳品冷藏',
      labelEn: 'Fujian Department of Agriculture and Rural Affairs · Refrigeration of milk',
      url: 'https://nynct.fj.gov.cn/ztzl/kpxj/ggwssjl/202603/t20260327_7116217.htm',
      note: '本例巴氏奶按 2–6 °C 的标签建模。示例测温 4 °C，不适用于所有乳品。',
      noteEn:
        'The example pasteurized milk label specifies 2–6 °C. The reading of 4 °C is illustrative and product-specific.',
    },
    {
      label: 'Reiner 等 · 超市乳品的店内物流',
      labelEn: 'Reiner, Teller & Kotzab · In-store logistics for dairy products',
      url: 'https://onlinelibrary.wiley.com/doi/10.1111/poms.12003',
      note: '参考从收货到上架的流程，以及布局、周转和可售库存之间的关系。未使用企业原始数据。',
      noteEn:
        'Informs the path from dock to shelf and the links between layout and availability. No retailer data are imported.',
    },
    {
      label: 'Antczak 等 · 超市收银排队仿真',
      labelEn: 'Antczak, Weron & Zabawa · Supermarket checkout simulation',
      url: 'https://worms.pwr.edu.pl/RePEc/ahh/wpaper/WORMS_20_16.pdf',
      note: '参照分时客流、购物量和结账服务的建模方法，本文的系数与队长上限为自设。',
      noteEn:
        'Reference for time-varying demand, baskets and service. The coefficients and line capacity here are teaching assumptions.',
    },
    {
      label: '苏州市市场监督管理局 · 商超临期食品试行指引',
      labelEn: 'Suzhou market regulator · Pilot guidance for food near expiry',
      url: 'https://www.suzhou.gov.cn/szsrmzf/bmwj/202304/1617500edc474e47a92def492656fc5b.shtml',
      note: '附件二用作清点、轮转和闭店撤货的地方操作示例。',
      noteEn: 'Annex 2 provides a local example of stock checks, rotation and closing withdrawals.',
    },
  ],
  fieldNotes: [
    {
      label: '同一批顾客',
      labelEn: 'The same shoppers',
      body: '840 人的到店时刻与购物单预先固定。调整方案会从开店重算，留在相同的时刻观察。货架、冷库、在途、购物篮、售出和报损逐笔核对。',
      bodyEn:
        'Arrival times and lists are fixed for 840 shoppers. Each change replays the day up to the same time. Transfers among cold storage, carts, the shelf, baskets, sales and losses are accounted for individually.',
    },
    {
      label: '原创缩景与经营假设',
      labelEn: 'Original miniature and teaching assumptions',
      body: '店铺、包装、人物、场景声音均为原创。倒放时纸盒放大 4 倍。只对一种鲜奶逐件计库存。金额是简化经营结余，未计房租、税费等。',
      bodyEn:
        'The store, packaging, figures and Foley are original. The carton is enlarged 4× on rewind. Only one milk product has unit-level inventory. The simplified balance excludes rent, taxes and other overhead.',
    },
  ],
  provenance: { origin: 'ai-prototype', initialModel: 'gpt-6' },
  presentation: 'full-bleed',
  transferBudgetMb: 3,
  fallback: 'poster',
} satisfies WorldExperience
