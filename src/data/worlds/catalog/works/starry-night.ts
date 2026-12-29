import type { WorldExperience } from '../../types'

export default {
  id: 'starry-night',
  publication: 'public',
  title: '星月夜·走进笔触',
  posterTitle: '《星月夜》的颜料早就干了，天为什么还在转？',
  posterHook: '伸手划过夜空，笔触就跟着你的方向流；松开，又慢慢流回梵高的旋涡。',
  posterSource: '纽约现代艺术博物馆 · 梵高《星月夜》',
  question: '《星月夜》的颜料早就干了，天为什么还在转？',
  hook: '伸手划过夜空，笔触就跟着你的方向流；松开，又慢慢流回梵高的旋涡。',
  payoff: '把每一笔放平，风就停了。原来画里的动，是笔触的方向给的。',
  topicLabel: '绘画与空间',
  poster: '/assets/posters/starry-night.webp',
  posterDesktop: '/assets/posters/desktop/starry-night.webp',
  posterMobile: '/assets/posters/mobile/starry-night.webp',
  posterPosition: '50% 50%',
  translations: {
    en: {
      title: 'Inside The Starry Night',
      posterTitle: 'The paint dried long ago. Why does the sky still turn?',
      posterHook: 'Sweep a hand across the sky and the strokes flow your way. Let go, and they drift back to Van Gogh’s whirl.',
      posterSource: 'MoMA · Vincent van Gogh, The Starry Night',
      question: 'The paint dried long ago. Why does the sky still turn?',
      hook: 'Sweep a hand across the sky and the strokes flow your way. Let go, and they drift back to Van Gogh’s whirl.',
      payoff: 'Lay every stroke flat and the wind drops. The movement in the painting comes from the direction of the strokes.',
      topicLabel: 'Painting and space'
    }
  },
  primaryCategoryId: 'works',
  runtime: 'scene-3d',
  difficulty: 'intro',
  lane: 'flow',
  renderer: 'starry-night',
  duration: 240,
  evidence: 'modeled',
  accent: '#dfc477',
  related: ['cafe-terrace'],
  sources: [
    {
      label: '梵高书信 777，写给提奥，约 1889 年 5 月 31 日至 6 月 6 日（梵高博物馆）',
      labelEn: 'Van Gogh, letter 777 to Theo, about 31 May to 6 June 1889 (Van Gogh Museum)',
      url: 'https://vangoghletters.org/vg/letters/let777/letter.html'
    },
    {
      label: '看梵高的画时，“在动”的感觉与大脑运动区 MT+ 的活动相关（Thakral 等，NeuroReport，2012）',
      labelEn: 'Seeing motion in Van Gogh’s paintings goes with activity in the motion area MT+ (Thakral et al., NeuroReport, 2012)',
      url: 'https://doi.org/10.1097/WNR.0b013e328351759f'
    },
    {
      label: '纽约现代艺术博物馆 · 梵高《星月夜》',
      labelEn: 'MoMA · Vincent van Gogh, The Starry Night',
      url: 'https://www.moma.org/collection/works/79802'
    },
    {
      label: '原画图片：维基共享资源（谷歌艺术计划）',
      labelEn: 'Picture of the painting: Wikimedia Commons (Google Art Project)',
      url: 'https://commons.wikimedia.org/wiki/File:Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg',
      note: '梵高，1889 年。公有领域。画面里的颜色、每一笔的方向、柏树和村子，都取自这张照片。原作藏于纽约现代艺术博物馆。',
      noteEn: 'Vincent van Gogh, 1889. Public domain. The colours, the direction of every stroke, the cypress and the village all come from this photograph. The original is in The Museum of Modern Art, New York.'
    }
  ],
  fieldNotes: [
    {
      label: '哪些是量出来的，哪些是加上去的',
      labelEn: 'What is measured and what is added',
      body: '每一笔的方向和颜色从原画照片里量出来，再用约三万笔重新画成天空，不是逐笔描摹梵高的真实笔触。画里的东西本来不动，流动、深浅和飞行都是加上去的。被柏树和山挡住的天空是补画的。',
      bodyEn: 'The direction and colour of the paint are measured from a photograph of the painting, and the sky is then painted again in about thirty thousand strokes. They are not a stroke-by-stroke copy. Nothing in the painting moves: the flow, the depth and the flight are added. The sky behind the cypress and the hills is filled in.',
    },
    {
      label: '想象中的村子',
      labelEn: 'The imagined village',
      body: '绘画只给出一个视角。最后可以走进的三维村子，房屋背面、街巷、河桥都是想象的，不是原作扫描，也不是历史复原。',
      bodyEn: 'A painting supplies one viewpoint. In the 3D village you can enter at the end, the backs of the houses, the lanes and the river bridge are invented. It is not a scan of the painting or a historical reconstruction.'
    }
  ],
  provenance: {
    origin: 'ai-prototype',
    initialModel: 'gpt-6'
  },
  experiencePolicy: {
    entryMode: 'direct',
    shellMode: 'minimal'
  },
  presentation: 'full-bleed',
  transferBudgetMb: 2,
  fallback: 'poster'
} satisfies WorldExperience
