import { createFileRoute } from '@tanstack/react-router'
import { CabinetPage } from '~/components/cabinet/CabinetPage'

export const Route = createFileRoute('/cabinet')({
  loader: ({ context }) => context.locale,
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData === 'zh' ? '多宝格 · 世界的形状' : 'Curio cabinet · Shape of the World' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  component: CabinetPage,
})
