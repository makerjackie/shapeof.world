export interface MyopiaFact {
  id: string
  stat: string
  labelZh: string
  labelEn: string
  detailZh: string
  detailEn: string
  sourceLabel: string
  sourceUrl: string
}

export const MYOPIA_FACTS: MyopiaFact[] = [
  {
    id: 'holden-2050',
    stat: '49.8%',
    labelZh: '2050 年全球近视预测比例',
    labelEn: 'Projected global myopia by 2050',
    detailZh: 'Holden 等人 (2016) 荟萃分析估算，到 2050 年全球约有 47.58 亿人近视（占总人口 49.8%），其中高度近视约 9.38 亿人（9.8%）。',
    detailEn: 'Holden et al. (2016) meta-analysis projects ~4.76 billion people (49.8%) with myopia worldwide by 2050, including ~938 million (9.8%) with high myopia.',
    sourceLabel: 'Holden et al., Ophthalmology 2016',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/26875007/',
  },
  {
    id: 'who-2019',
    stat: '26 亿',
    labelZh: 'WHO 统计全球近视估算人数',
    labelEn: 'Estimated global myopia (WHO)',
    detailZh: '世界卫生组织《世界视觉报告》(2019) 指出，全球约有 26 亿人存在近视，其中约 3.12 亿人未满 19 岁。',
    detailEn: 'The WHO World Report on Vision (2019) estimates about 2.6 billion people globally live with myopia, including 312 million under age 19.',
    sourceLabel: 'WHO World Report on Vision (2019)',
    sourceUrl: 'https://www.who.int/publications/i/item/9789241516570',
  },
  {
    id: 'outdoor-time',
    stat: '≥ 2 h / d',
    labelZh: '儿童户外自然光照推荐时长',
    labelEn: 'Daily outdoor daylight guidance',
    detailZh: '多项随机对照试验表明，增加儿童白天户外活动时间可显著降低近视新发风险；具体方案请咨询专业眼科医师。',
    detailEn: 'Multiple randomized trials show increased daytime outdoor exposure reduces myopia onset risk in children; consult an eye-care clinician for individual guidance.',
    sourceLabel: 'He et al., JAMA 2015',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/26372583/',
  },
  {
    id: 'axial-diopter',
    stat: '≈ -2.7 D / mm',
    labelZh: '眼轴每拉长 1 mm 的屈光变化',
    labelEn: 'Refractive shift per +1 mm axial length',
    detailZh: '依据 Navarro (1985) 与 Gullstrand 精确模型眼计算，眼轴相对正视基准每延长 1 mm，焦点显著前移，产生约 -2.5 至 -3.0 D 近视偏移。',
    detailEn: 'From Navarro (1985) and Gullstrand exact schematic eyes, each +1 mm of axial elongation shifts the focal plane anteriorly by roughly -2.5 to -3.0 D.',
    sourceLabel: 'Navarro et al., JOSA A 1985',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/4032089/',
  },
]
