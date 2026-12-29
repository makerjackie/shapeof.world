import type { WorldExperience } from '../../types'

export default {
  id: 'cafe-terrace',
  publication: 'public',
  title: '夜间露天咖啡座',
  posterTitle: '把黄色抽掉，夜空还会这么蓝吗？',
  posterHook: '把画里的黄色抽掉，夜空的蓝当场就灰了。他画夜里，为什么不用黑色？',
  posterSource: '克勒勒-米勒博物馆 · 夜间露天咖啡座',
  question: '把黄色抽掉，夜空还会这么蓝吗？',
  hook: '把画里的黄色抽掉，夜空的蓝当场就灰了。他画夜里，为什么不用黑色？',
  payoff: '天空的颜色没变，变的是旁边的颜色。黄把蓝衬得更蓝，夜就亮了。',
  topicLabel: '绘画与空间',
  poster: '/assets/posters/cafe-terrace.webp',
  posterDesktop: '/assets/posters/desktop/cafe-terrace.webp',
  posterMobile: '/assets/posters/mobile/cafe-terrace.webp',
  posterPosition: '50% 50%',
  translations: {
    en: {
      title: 'Café Terrace at Night',
      posterTitle: 'Take away the yellow. Is the night still this blue?',
      posterHook: 'Take the yellow out of the picture and the blue of the sky goes dull at once. Why did he paint the night without black?',
      posterSource: 'Kröller-Müller Museum · Terrace of a Café at Night',
      question: 'Take away the yellow. Is the night still this blue?',
      hook: 'Take the yellow out of the picture and the blue of the sky goes dull at once. Why did he paint the night without black?',
      payoff: 'The sky has not changed, only the colour beside it. Yellow makes the blue look bluer, and the night lights up.',
      topicLabel: 'Painting and space'
    }
  },
  primaryCategoryId: 'works',
  runtime: 'scene-3d',
  difficulty: 'intro',
  lane: 'flow',
  renderer: 'cafe-terrace',
  duration: 240,
  evidence: 'modeled',
  accent: '#dfc477',
  related: ['starry-night'],
  sources: [
    {
      label: '梵高书信 678，写给妹妹威廉明娜，1888 年 9 月 9 日和约 14 日（梵高博物馆）',
      labelEn: 'Van Gogh, letter 678 to his sister Willemien, 9 and about 14 September 1888 (Van Gogh Museum)',
      url: 'https://vangoghletters.org/vg/letters/let678/letter.html'
    },
    {
      label: '原画图片：维基共享资源（Yorck Project）',
      labelEn: 'Picture of the painting: Wikimedia Commons (Yorck Project)',
      url: 'https://commons.wikimedia.org/wiki/File:Vincent_Willem_van_Gogh_-_Cafe_Terrace_at_Night_(Yorck).jpg',
      note: '梵高，1888 年。公有领域。原作藏于荷兰奥特洛的克勒勒-米勒博物馆。',
      noteEn: 'Vincent van Gogh, 1888. Public domain. The original is in the Kröller-Müller Museum, Otterlo, the Netherlands.'
    },
    {
      label: '克勒勒-米勒博物馆 · 夜间露天咖啡座',
      labelEn: 'Kröller-Müller Museum · Terrace of a Café at Night',
      url: 'https://www.krollermuller.nl/en/collection/vincent-van-gogh-terrace-of-a-caf-at-night-place-du-forum-km-108-565'
    }
  ],
  fieldNotes: [
    {
      label: '艺术化边界',
      labelEn: 'Interpretation',
      body: '绘画只给出一个视角。三维街道里的室内、小巷和屋顶是创作补充，不是原作扫描，也不是历史复原。抽掉黄色时，只改画面里偏黄的地方，天空的蓝一点不动。',
      bodyEn: 'A painting shows one viewpoint. The interior, the lane and the rooftops in the 3D street are invented; it is not a scan or a historical reconstruction. When the yellow is taken out, only the warm parts of the picture change. The blue of the sky is left alone.'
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
