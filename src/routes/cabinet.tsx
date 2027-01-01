import { createFileRoute } from '@tanstack/react-router'
import { CabinetPage } from '~/components/cabinet/CabinetPage'
import { getLocalizedSeo, languageDiscoveryLinks, localeFromRouteMatches } from '~/i18n/seo'
import { localizedPublicUrl } from '~/lib/share-url'
import { seo } from '~/utils/seo'

export const Route = createFileRoute('/cabinet')({
  loader: ({ context }) => context.locale,
  head: ({ loaderData, matches }) => {
    const locale = loaderData ?? localeFromRouteMatches(matches)
    const pageUrl = 'https://shapeof.world/cabinet'
    return {
      meta: seo({
        ...getLocalizedSeo('cabinet', locale),
        image: 'https://shapeof.world/assets/oneworld-og.jpg',
        locale,
        url: localizedPublicUrl(pageUrl, locale),
      }),
      links: languageDiscoveryLinks(pageUrl, locale),
    }
  },
  component: CabinetPage,
})
