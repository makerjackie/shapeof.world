import type { Path } from '../types'

export default {
  id: 'light-and-tides',
  slug: 'light-and-tides',
  publication: 'public',
  title: '擦过黑洞的光和恒星',
  titleEn: 'Light and stars passing a black hole',
  description: '追一束绕过黑洞的光，看见盘背面。再选中恒星上的一团气体，改变最近距离，看它会回落还是飞走。',
  descriptionEn: 'Trace a ray of light around a black hole to the far side of the disk. Then follow a parcel of stellar gas and change how close the star passes to see if the gas returns or escapes.',
  worldIds: ['black-hole-flyby', 'tidal-disruption'],
  stopLabels: [
    { zh: '弯曲的光路', en: 'Bent light' },
    { zh: '潮汐与碎片', en: 'Tides and debris' },
  ],
  order: 10,
} satisfies Path
