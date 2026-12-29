import type { WorldExperience } from '../../types'
export default {
  id: 'ink-landscape',
  publication: 'public',
  title: '山有多远，水说了算',
  posterTitle: '一支笔、一碟墨，怎么画出远近？', posterHook: '多蘸水，山就退远；少蘸水，山就到眼前。最后自己画一张。',
  posterSource: '在宣纸上实时洇开的水墨', question: '一支笔、一碟墨，怎么画出远近？',
  hook: '多蘸水，山就退远；少蘸水，山就到眼前。最后自己画一张。',
  payoff: '横着划一道就是一座山。换一换笔里的水，看懂水墨画的远近和留白，再盖上章，存成自己的画。', topicLabel: '水墨山水',
  poster: '/assets/posters/ink-landscape.webp', posterDesktop: '/assets/posters/desktop/ink-landscape.webp', posterMobile: '/assets/posters/mobile/ink-landscape.webp',
  posterPosition: '50% 50%',
  translations: { en: {
    title: 'Water Makes the Distance', posterTitle: 'One brush, one dish of ink. How do you paint distance?',
    posterHook: 'Load the brush with water and the mountain drifts away. Let it run dry and the mountain is right in front of you. Then paint your own.', posterSource: 'Ink that spreads on paper in real time',
    question: 'One brush, one dish of ink. How do you paint distance?', hook: 'Load the brush with water and the mountain drifts away. Let it run dry and the mountain is right in front of you. Then paint your own.',
    payoff: 'One swipe across the paper is a mountain. Change the water in the brush to see how ink painters made distance and mist, then stamp your seal and keep the picture.', topicLabel: 'Ink landscape',
  } },
  primaryCategoryId: 'works', runtime: 'particle-2d', difficulty: 'intro', lane: 'flow', renderer: 'ink-landscape', duration: 180,
  evidence: 'modeled', accent: '#a5321f', related: ['starry-night'],
  sources: [
    { label: '郭熙《林泉高致》（维基文库全文）', labelEn: 'Guo Xi, The Lofty Message of Forests and Streams (full Chinese text, Wikisource)', url: 'https://zh.wikisource.org/wiki/%E6%9E%97%E6%B3%89%E9%AB%98%E8%87%B4%E9%9B%86' },
    { label: '大都会艺术博物馆 · 米友仁《云山图》', labelEn: 'The Metropolitan Museum of Art · Mi Youren, Cloudy Mountains', url: 'https://www.metmuseum.org/art/collection/search/40007' },
    { label: '旧金山亚洲艺术博物馆 · 中国画的笔法', labelEn: 'Asian Art Museum · Brushstrokes: Styles and Techniques of Chinese Painting', url: 'https://education.asianart.org/wp-content/uploads/sites/6/2019/09/Brushstrokes.pdf' },
    { label: 'Curtis 等 · 计算机生成的水彩（1997）', labelEn: 'Curtis et al. · Computer-Generated Watercolor (1997)', url: 'https://grail.cs.washington.edu/projects/watercolor/paper_small.pdf' },
  ],
  fieldNotes: [
    { label: '哪些是算出来的', labelEn: 'What is worked out and what is drawn for you', body: '墨的洇开是实时算的：水在纸纤维里扩散、蒸发，墨跟着水走，水干了留下。这是简化模型，快慢为了好看清而调过。山脊跟着手走，山石的皴、松针和小船由程序按古画的笔法补上，不复原某一幅古画。《云山图》是大都会艺术博物馆公开的公有领域图片。', bodyEn: 'The spreading ink is worked out live: water creeps through the fibres and evaporates, ink rides along and stays where the paper dries. The model is simplified and its pace is tuned so you can see it happen. The ridge follows your hand; the texture strokes, pine needles and boat are added by the program in the manner of old paintings and do not copy any one of them. Cloudy Mountains is a public-domain image from The Metropolitan Museum of Art.' },
  ],
  provenance: { origin: 'ai-prototype', initialModel: 'gpt-6' },
  experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' }, presentation: 'full-bleed', transferBudgetMb: 1, fallback: 'poster',
} satisfies WorldExperience
