import type { Path } from '../types'

export default {
  id: 'storm-to-garage',
  slug: 'storm-to-garage',
  publication: 'draft',
  experimental: true,
  title: '一场暴雨，从风眼到车库',
  titleEn: 'A storm from eye to garage',
  description: '街上的落叶清走了，水为什么还不退？去河边调一次潮位，带着同一场雨回小区，再飞进台风眼，看看风最强的地方在哪儿。',
  descriptionEn: 'The grate is clear. Why is the street still flooded? Change the tide, replay the rain at a garage, then fly into a typhoon to find its strongest winds.',
  worldIds: ['city-cutaway', 'inside-a-neighborhood', 'typhoon-eye'],
  stopLabels: [
    { zh: '街道与排口', en: 'Street and outfall' },
    { zh: '车库坡道', en: 'Garage ramp' },
    { zh: '风眼与眼墙', en: 'Eye and eyewall' },
  ],
  order: 32,
} satisfies Path
