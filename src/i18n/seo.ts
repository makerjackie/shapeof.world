import { useEffect } from 'react'

import { languageCanonicalUrl, localizedPublicUrl, publicUrlWithoutLocale } from '~/lib/share-url'

import { useI18n, type Locale } from './index'

export function languageDiscoveryLinks(rawUrl: string, locale: Locale) {
  const xDefault = publicUrlWithoutLocale(rawUrl)
  return [
    { rel: 'canonical' as const, href: languageCanonicalUrl(xDefault, locale) },
    { rel: 'alternate' as const, hrefLang: 'en' as const, href: localizedPublicUrl(xDefault, 'en') },
    { rel: 'alternate' as const, hrefLang: 'zh-Hans' as const, href: localizedPublicUrl(xDefault, 'zh') },
    { rel: 'alternate' as const, hrefLang: 'x-default' as const, href: xDefault },
  ]
}

export type LocalizedSeoRoute = 'home' | 'worlds' | 'about' | 'cabinet' | 'changelog' | 'routes' | 'sources' | 'failures' | 'making' | 'logo'

type SeoCopy = {
  title: string
  description: string
}

const routeSeo: Record<LocalizedSeoRoute, Record<Locale, SeoCopy>> = {
  home: {
    zh: {
      title: '世界的形状 — 看见世界如何运行',
      description: '能亲手玩的 3D 科普：钻进黑洞、剖开心脏、飞进台风眼、走进清明上河图。免费，手机和电脑打开就能玩。',
    },
    en: {
      title: 'Shape of the World — See how the world works',
      description: 'Interactive 3D science you can play with: fall toward a black hole, open a beating heart, fly into the eye of a typhoon. Free, on any phone or computer.',
    },
  },
  worlds: {
    zh: {
      title: '全部互动世界 — 世界的形状',
      description: '黑洞、星系、名画、钱的流向、数学与 AI——上百个可以亲手玩的互动世界。',
    },
    en: {
      title: 'All Interactive Worlds — Shape of the World',
      description: 'Black holes, galaxies, paintings, where money goes, mathematics and AI: interactive worlds you can play with your own hands.',
    },
  },
  cabinet: {
    zh: {
      title: '我的小箱子 · 世界的形状',
      description: '亲手养出的雪花、打开锁的黄铜钥匙，都能带回窗边的小箱子。拿起来对着光看，或点一点空格子里的影子，去找下一样。箱子只保存在这台设备上。',
    },
    en: {
      title: 'My cabinet · Shape of the World',
      description: 'Keep the snowflake you grew and the brass key you turned. Hold each piece up to the light or follow a shadow to another world. Your cabinet stays on this device.',
    },
  },
  changelog: {
    zh: {
      title: '更新日志 — 世界的形状',
      description: '世界的形状新增了哪些互动世界、重做了哪些舞台，以及最近的产品变化。',
    },
    en: {
      title: 'Changelog — Shape of the World',
      description: 'Which interactive worlds joined Shape of the World, which stages were rebuilt, and what changed recently.',
    },
  },
  routes: {
    zh: {
      title: '系列探索 — 世界的形状',
      description: '把几个世界按顺序串起来，从一个问题走到下一个：太阳系、画里的世界、自然地理。',
    },
    en: {
      title: 'Series — Shape of the World',
      description: 'A few worlds, in order, from one question to the next: the solar system, inside paintings, physical geography.',
    },
  },
  about: {
    zh: {
      title: '关于我们 — 世界的形状',
      description: '世界的形状为什么存在：创作缘起与创作者。',
    },
    en: {
      title: 'About Us — Shape of the World',
      description: 'Why Shape of the World exists, and who makes it.',
    },
  },
  sources: {
    zh: {
      title: '资料来源 — 世界的形状',
      description: '每个互动世界背后的论文、数据集与官方文档：完整来源账本，可搜索、可按主题与证据等级筛选。',
    },
    en: {
      title: 'Sources — Shape of the World',
      description: 'The papers, datasets, and official documentation behind every interactive world—a full ledger you can search and filter by theme or evidence level.',
    },
  },
  failures: {
    zh: {
      title: '失败主题纪念馆 — 世界的形状',
      description: '保存没有通过人工视觉验收的互动世界，以及它们的初始原型模型与创作时间。',
    },
    en: {
      title: 'Museum of Failed Worlds — Shape of the World',
      description: 'An archive of interactive worlds that did not pass visual review, with their initial prototype model and creation date.',
    },
  },
  making: {
    zh: {
      title: '制作中的世界 — 世界的形状',
      description: '尚未进入公开目录的互动世界与早期尝试，可以直接打开体验。',
    },
    en: {
      title: 'Worlds in the Making — Shape of the World',
      description: 'Explore interactive worlds and early experiments outside the public catalogue.',
    },
  },
  logo: {
    zh: {
      title: 'Logo — 世界的形状',
      description: '世界的形状 Logo、中英锁名、深色与浅色版本，以及 PNG 与 zip 下载。',
    },
    en: {
      title: 'Logo — Shape of the World',
      description: 'The Shape of the World mark, Chinese and English lockups, dark and paper versions, and PNG and zip downloads.',
    },
  },
}

export function getLocalizedSeo(route: LocalizedSeoRoute, locale: Locale): SeoCopy {
  return routeSeo[route][locale]
}

function localeFromUnknown(value: unknown): Locale | undefined {
  if (value === 'zh' || value === 'en') return value
  if (value && typeof value === 'object' && 'locale' in value) {
    const locale = value.locale
    if (locale === 'zh' || locale === 'en') return locale
  }
  return undefined
}

export function localeFromRouteMatches(
  matches: ReadonlyArray<{
    id?: unknown
    routeId?: unknown
    loaderData?: unknown
    search?: unknown
    context?: unknown
  }>,
): Locale {
  for (const match of matches) {
    if (
      match.search
      && typeof match.search === 'object'
      && 'lang' in match.search
      && (match.search.lang === 'zh' || match.search.lang === 'en')
    ) {
      return match.search.lang
    }
  }
  for (const match of matches) {
    const fromContext = localeFromUnknown(match.context)
    if (fromContext) return fromContext
  }
  for (const match of matches) {
    const fromLoader = localeFromUnknown(match.loaderData)
    if (fromLoader) return fromLoader
  }
  return 'en'
}

function updateMeta(selector: string, content: string) {
  document.head.querySelector<HTMLMetaElement>(selector)?.setAttribute('content', content)
}

export function useLocalizedMetadata(copy: SeoCopy) {
  useEffect(() => {
    document.title = copy.title
    updateMeta('meta[name="description"]', copy.description)
    updateMeta('meta[name="twitter:title"]', copy.title)
    updateMeta('meta[name="twitter:description"]', copy.description)
    updateMeta('meta[property="og:title"]', copy.title)
    updateMeta('meta[property="og:description"]', copy.description)
  }, [copy.description, copy.title])
}

export function useLocalizedRouteSeo(route: LocalizedSeoRoute) {
  const { locale } = useI18n()
  useLocalizedMetadata(getLocalizedSeo(route, locale))
}
