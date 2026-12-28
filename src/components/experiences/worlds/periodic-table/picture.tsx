import { diagramThumbnails } from './diagram-thumbnails'
import { displayImageFor } from './display-images'
import type { Element } from './element-model'
import { specimenImageVariants } from './image-variants'
import { prints } from './looks'
import { elementPhotos } from './photo-data'

export const photoOf = (e: Element) => elementPhotos[e.symbol]
/** Made in a laboratory a few atoms at a time: there is nothing to stand on the shelf. */
export const isEmpty = (e: Element) => photoOf(e).kind === 'diagram'
export const isPrint = (e: Element) => prints.has(e.symbol)
export const pictureSrc = (e: Element, size: 'small' | 'large') =>
  size === 'small' ? diagramThumbnails[e.symbol]?.src ?? specimenImageVariants[e.symbol].thumbnail.src
    : specimenImageVariants[e.symbol]?.preview.src ?? photoOf(e).src

/** One specimen. An empty case holds only its stand; a photograph of a place or a trace is framed as a print. */
export function Piece({ e, size = 'small', alt = '', lead = false }: { e: Element; size?: 'small' | 'large'; alt?: string; lead?: boolean }) {
  if (isEmpty(e)) return <span className="pm-stand" role={alt ? 'img' : undefined} aria-label={alt || undefined}/>
  const px = size === 'small' ? 160 : 640
  return <img className="pm-piece" src={pictureSrc(e, size)} alt={alt} width={px} height={px} draggable={false} decoding="async"
    loading={size === 'small' ? 'lazy' : 'eager'} fetchPriority={lead ? 'high' : undefined}
    data-print={isPrint(e) || undefined} data-image-source={displayImageFor(e.symbol) ? 'ai' : 'photo'}/>
}
