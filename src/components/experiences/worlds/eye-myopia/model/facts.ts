export interface MyopiaFact {
  id: string
  stat: string
  statEn?: string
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
    detailZh: 'Holden 等人 (2016) 荟萃分析估算，到 2050 年全球约有 47.58 亿人近视（占总人口 49.8%），其中高度近视（≤ -5.00 D）约 9.38 亿人（9.8%）。',
    detailEn: 'Holden et al. (2016) meta-analysis projects ~4.76 billion people (49.8%) with myopia worldwide by 2050, including ~938 million (9.8%) with high myopia (≤ -5.00 D).',
    sourceLabel: 'Holden et al., Ophthalmology 2016',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/26875007/',
  },
  {
    id: 'who-2019',
    stat: '26 亿',
    statEn: '2.6B',
    labelZh: 'WHO 统计全球近视估算人数',
    labelEn: 'Estimated global myopia (WHO)',
    detailZh: '世界卫生组织《世界视觉报告》(2019) 指出，全球约有 26 亿人存在近视，其中约 3.12 亿人未满 19 岁（2015 年估算）。',
    detailEn: 'The WHO World Report on Vision (2019) estimates about 2.6 billion people globally live with myopia, including 312 million under age 19 (2015 estimate).',
    sourceLabel: 'WHO World Report on Vision (2019)',
    sourceUrl: 'https://www.who.int/publications/i/item/9789241516570',
  },
  {
    id: 'outdoor-time',
    stat: '+40 min/d',
    labelZh: 'RCT 在校每日新增户外活动',
    labelEn: 'Extra daily school outdoor time (RCT)',
    detailZh: '广州 3 年随机对照试验（He et al., JAMA 2015）：在校每日增加 40 分钟户外活动，3 年累积近视发生率由 39.5% 降至 30.4%（注：综合公共卫生建议通常提倡每日总户外光照约 2 小时以上）。',
    detailEn: '3-year Guangzhou RCT (He et al., JAMA 2015): adding 40 min/day of outdoor time at school reduced 3-year cumulative myopia incidence from 39.5% to 30.4% (distinct from broader public-health guidance of ~2+ total h/day outdoors).',
    sourceLabel: 'He et al., JAMA 2015',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/26372583/',
  },
  {
    id: 'axial-diopter',
    stat: '≈ -2.63 D/mm',
    labelZh: '眼轴每拉长 1 mm 的屈光变化',
    labelEn: 'Refractive shift per +1 mm axial length',
    detailZh: '依据 Navarro (1985) 非球面模型眼 ABCD 近轴复核（L = 24.00 mm 为基准，+0.011 D），眼轴每延长 1 mm，屈光约向近视偏移 -2.63 D（Gullstrand 约为 -2.47 至 -2.55 D）。',
    detailEn: 'From Navarro (1985) ABCD paraxial verification (baseline L = 24.00 mm, +0.011 D), each +1 mm of axial elongation shifts refraction by ~ -2.63 D (Gullstrand ~ -2.47 to -2.55 D).',
    sourceLabel: 'Navarro et al., JOSA A 1985',
    sourceUrl: 'https://doi.org/10.1364/JOSAA.2.001273',
  },
]
