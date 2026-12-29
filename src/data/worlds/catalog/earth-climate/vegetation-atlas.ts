import type { WorldExperience } from '../../types'

export default {
  id: 'vegetation-atlas',
  publication: 'public',
  title: '植被之间',
  posterTitle: '爬一座山，树会换几批？',
  posterHook: '从长白山脚的大森林一路爬到山顶，看树一批批换掉，越来越矮，直到一棵也没有。',
  posterSource: '长白山北坡植被垂直带',
  question: '爬一座山，树会换几批？',
  hook: '从长白山脚的大森林一路爬到山顶，看树一批批换掉，越来越矮，直到一棵也没有。',
  payoff: '每往上 100 米，气温降约 0.6 度。气候再暖两度，山顶的苔原只剩两成。',
  topicLabel: '山地植被垂直带',
  poster: '/assets/posters/vegetation-atlas.webp',
  posterDesktop: '/assets/posters/desktop/vegetation-atlas.webp',
  posterMobile: '/assets/posters/mobile/vegetation-atlas.webp',
  posterPosition: '50% 50%',
  translations: {
    en: {
      title: 'Between the Trees',
      posterTitle: 'How many forests does one mountain hold?',
      posterHook: 'Climb Changbai Mountain from deep forest to the summit and watch the trees change, shrink and finally stop.',
      posterSource: 'Vegetation belts of Changbai Mountain',
      question: 'How many forests does one mountain hold?',
      hook: 'Climb Changbai Mountain from deep forest to the summit and watch the trees change, shrink and finally stop.',
      payoff: 'Every 100 metres up is about 0.6 °C colder. Warm the climate by two degrees and only a fifth of the summit tundra is left.',
      topicLabel: 'Mountain vegetation belts'
    }
  },
  primaryCategoryId: 'earth-climate',
  runtime: 'scene-3d',
  difficulty: 'intro',
  lane: 'flow',
  renderer: 'vegetation-atlas',
  duration: 240,
  evidence: 'modeled',
  accent: '#c23f2b',
  related: [],
  sources: [
    {
      label: 'Chen 等 2025·长白山植被带、气温与岳桦上移',
      labelEn: 'Chen et al. 2025 · Belts, temperature and birch on Changbai',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12061449/'
    },
    {
      label: 'Du 等 2018·160 年来长白山树线上移',
      labelEn: 'Du et al. 2018 · 160 years of treeline shift on Changbai',
      url: 'https://doi.org/10.1111/gcb.13963'
    },
    {
      label: 'Paulsen 与 Körner 2014·全球树线与温度',
      labelEn: 'Paulsen and Körner 2014 · Treelines and temperature worldwide',
      url: 'https://doi.org/10.1007/s00035-014-0124-0'
    },
    {
      label: '气象知识 2023·长白山顶常年西风',
      labelEn: 'Meteorological Knowledge 2023 · West wind on the Changbai summit',
      url: 'http://www.qxzs.org.cn/lsqk/2023/2023_6/2021_1_wz/202401/t20240103_5988073.html'
    },
    {
      label: 'Jump 等 2009·高度与纬度的换算',
      labelEn: 'Jump et al. 2009 · Altitude for latitude',
      url: 'https://doi.org/10.1016/j.tree.2009.06.007'
    },
    {
      label: 'IPCC 第六次评估报告·山地',
      labelEn: 'IPCC AR6 · Mountains',
      url: 'https://www.ipcc.ch/report/ar6/wg2/downloads/report/IPCC_AR6_WGII_CCP5.pdf'
    },
    {
      label: 'Terrain Tiles 开放高程数据',
      labelEn: 'Terrain Tiles open elevation data',
      url: 'https://registry.opendata.aws/terrain-tiles/'
    }
  ],
  fieldNotes: [
    {
      label: '哪些是真的，哪些是示意',
      labelEn: 'What is real, what is a sketch',
      body: '各带的高度、气温和苔原面积来自论文和实测地形。水平距离压短了，山脊的走向是编的，八种树代表了更多的树。岳桦往东歪，是按山顶常年的西风画的。雪是初夏背阴处的残雪，长白山没有终年不化的雪线。',
      bodyEn: 'The heights of the belts, the temperatures and the area of tundra come from papers and measured terrain. Distances are shortened, the spurs are invented, and eight kinds of tree stand for many more. The birches lean east because the wind at the top blows from the west all year. The snow is what is left in the shade in early summer: this mountain has no permanent snowline.'
    },
    {
      label: '苔原面积怎么算',
      labelEn: 'How the tundra is counted',
      body: '气温每升 1 度，能长树的线升高约 167 米。再从实测地形里数出这条线以上还剩多少陆地。它假设树占满每一处够暖的地方，没有算土壤、陡坡和大风，真的变化会慢很多，也不会这么整齐。',
      bodyEn: 'Each degree lifts the line where trees can live by about 167 m. What is left above it is counted on measured terrain. This assumes trees fill every spot that is warm enough and leaves out soil, cliffs and wind. The real change is slower and far less tidy.'
    }
  ],
  experiencePolicy: {
    entryMode: 'direct',
    shellMode: 'minimal'
  },
  provenance: {
    origin: 'ai-prototype',
    initialModel: 'gpt-6'
  },
  presentation: 'full-bleed',
  transferBudgetMb: 2,
  fallback: 'poster'
} satisfies WorldExperience
