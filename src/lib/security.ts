import { CHINA_ASSET_HOST } from './asset-host'

/** Origin preference: search and answering may use the pages; training may not. */
export const contentUsage = 'search=y, ai-input=y, train-ai=n'

export const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  `script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://static.cloudflareinsights.com https://s3.tradingview.com ${CHINA_ASSET_HOST}`,
  `style-src 'self' 'unsafe-inline' ${CHINA_ASSET_HOST}`,
  `img-src 'self' data: blob: https://epic.gsfc.nasa.gov https://cdn.esahubble.org https://api.nga.gov https://a.basemaps.cartocdn.com https://annotations.allmaps.org https://iiif.digitalcommonwealth.org https://commons.wikimedia.org https://upload.wikimedia.org https://press.shapeof.world https://i0.hdslb.com https://i1.hdslb.com https://i2.hdslb.com https://i.ytimg.com ${CHINA_ASSET_HOST}`,
  `connect-src 'self' blob: https://libraryimage.nga.gov https://api.nga.gov https://a.basemaps.cartocdn.com https://annotations.allmaps.org https://iiif.digitalcommonwealth.org https://music-cdn.shapeof.world ${CHINA_ASSET_HOST}`,
  `media-src 'self' https://music-cdn.shapeof.world https://press.shapeof.world blob: ${CHINA_ASSET_HOST}`,
  `font-src 'self' data: ${CHINA_ASSET_HOST}`,
  "frame-src 'self' https://web.wwtassets.org https://earth.nullschool.net https://seanwong17.github.io https://www.tradingview-widget.com https://s.tradingview.com https://www.tradingview.com https://player.bilibili.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
].join('; ')
