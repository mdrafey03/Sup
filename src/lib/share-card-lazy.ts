/**
 * html-to-image is only needed when a card is actually sent, so it loads on demand
 * instead of with the first page. Screens that can send call `preloadShareCard` when
 * they appear, so the tap itself does not wait for the download.
 */
const load = () => import('./share-card')

export const preloadShareCard = () => void load().catch(() => {})

export async function shareCardImage(node: HTMLElement, name: string, background?: string) {
  return (await load()).shareCardImage(node, name, background)
}
