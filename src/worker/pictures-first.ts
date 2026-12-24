/**
 * The opening picture is what a visitor waits for on the home page; the scripts
 * only add to it. Without this, thirty script preloads sit ahead of the picture
 * in the queue on a slow connection.
 */
export function picturesFirst(response: Response): Response {
  if (!response.headers.get('content-type')?.includes('text/html')) return response
  return new HTMLRewriter()
    .on('link[rel="modulepreload"]', { element(link) { link.setAttribute('fetchpriority', 'low') } })
    .transform(response)
}
