import type { Path } from '../types'

export default {
  id: 'earth-moon-scale',
  slug: 'earth-moon-scale',
  publication: 'public',
  title: '地月之间，要带多少东西？',
  titleEn: 'What does it take to reach the Moon?',
  description: '先看土星五号飞向月球时扔掉了多少吨。再把地球和月球缩回真实比例，猜一束光要飞多久才能到。',
  descriptionEn: 'Watch Saturn V shed tonnes on its way to the Moon. Then put Earth and the Moon to scale and guess how long light takes to cross the gap.',
  worldIds: ['moon-voyage', 'solar-system'],
  stopLabels: [
    { zh: '火箭的质量', en: 'Rocket mass' },
    { zh: '地月的距离', en: 'Earth–Moon distance' },
  ],
  order: 9,
} satisfies Path
