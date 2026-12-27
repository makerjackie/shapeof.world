import type { Path } from '../types'

export default {
  id: 'one-bite',
  slug: 'one-bite',
  publication: 'draft',
  title: '从一口面到呼出的一口气',
  titleEn: 'From a bite to a breath',
  description: '看后牙怎样磨碎食物，跟一颗碳走进肌细胞，再看右心怎样把血送往肺。',
  descriptionEn: 'Watch molars crush a bite. Track one carbon into a muscle cell, then see how the right heart pumps blood to the lungs.',
  worldIds: ['teeth', 'digestion', 'heartbeat'],
  stopLabels: [
    { zh: '磨碎食物', en: 'Chew a bite' },
    { zh: '追一颗碳', en: 'Track one carbon' },
    { zh: '把血送到肺', en: 'Pump blood to the lungs' },
  ],
  order: 6,
} satisfies Path
