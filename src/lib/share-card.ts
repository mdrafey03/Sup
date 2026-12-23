import { toBlob } from 'html-to-image'

/** Draws a card element into a sharp PNG (2× for phone screens). */
export async function cardImage(node: HTMLElement, name: string, background = '#120c0b') {
  // No cacheBust: it appends "?time" to every image URL, which breaks the blob: URLs
  // stored photos are shown from (the photo then fails and the whole export with it).
  const blob = await toBlob(node, { pixelRatio: 2, backgroundColor: background })
  if (!blob) throw new Error('The card could not be turned into an image.')
  return new File([blob], `${name}.png`, { type: 'image/png' })
}

/**
 * Shares the card as an image. On phones this opens the share sheet (pick WhatsApp and
 * the trainer's chat), with the text attached. Where images can't be shared (most
 * desktops) the picture downloads instead, ready to drop into the chat.
 */
export async function shareCardImage(node: HTMLElement, name: string, background?: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = await cardImage(node, name, background)
  const nav: Navigator = navigator
  if (typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
    try {
      // The picture alone: no caption, so the chat shows just the card.
      await nav.share({ files: [file] })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      throw error
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
