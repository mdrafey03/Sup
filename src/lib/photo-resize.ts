/**
 * Phone photos arrive at 12–50 megapixels and 3–25 MB. Saved like that, every one is
 * slow to store, slow to encrypt and upload, and slow to download on the other devices.
 * So a photo is scaled down once, in the browser, before it is saved: a long edge of
 * 2000 px still fills any screen and the report PDF, at a small fraction of the bytes.
 */

/** Longest side kept, in pixels. */
export const MAX_EDGE = 2000
/** WebP/JPEG quality: visually lossless for photos at this size. */
export const QUALITY = 0.82
/** Already small enough that re-encoding would gain little and could cost quality. */
export const SMALL_ENOUGH_BYTES = 400 * 1024

/** The size to draw at: the long edge capped at `maxEdge`, the aspect ratio kept, never enlarged. */
export function fitWithin(width: number, height: number, maxEdge = MAX_EDGE) {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 }
  const scale = Math.min(1, maxEdge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/**
 * Whether to re-encode at all. Animated GIFs would lose their animation, and an image
 * that is already small and within size is kept exactly as it is.
 */
export function shouldResize(type: string, bytes: number, width: number, height: number, maxEdge = MAX_EDGE) {
  if (type === 'image/gif' || type === 'image/svg+xml') return false
  return Math.max(width, height) > maxEdge || bytes > SMALL_ENOUGH_BYTES
}

/** The re-encoded copy is kept only if it is actually smaller. */
export const keepSmaller = (original: Blob, resized: Blob | null) =>
  resized && resized.size > 0 && resized.size < original.size ? resized : original

export const extensionFor = (type: string) =>
  type === 'image/webp' ? 'webp' : type === 'image/jpeg' ? 'jpg' : type === 'image/png' ? 'png' : null

/** "IMG_1234.HEIC" saved as WebP becomes "IMG_1234.webp", so downloads open correctly. */
export function renameFor(name: string, type: string) {
  const ext = extensionFor(type)
  if (!ext) return name
  const base = name.replace(/\.[A-Za-z0-9]{1,5}$/, '') || 'photo'
  return `${base}.${ext}`
}

type Canvas = OffscreenCanvas | HTMLCanvasElement

function makeCanvas(width: number, height: number): Canvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function encode(canvas: Canvas, type: string): Promise<Blob | null> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality: QUALITY }).catch(() => null)
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY))
}

/**
 * Decodes the photo (turned upright from its EXIF orientation) and re-encodes it at
 * most MAX_EDGE px on the long side, as WebP where the browser can write it, else JPEG.
 * Anything that goes wrong falls back to the original file, so a photo is never lost.
 */
export async function resizePhoto(file: Blob, bitmap: ImageBitmap): Promise<Blob> {
  if (!shouldResize(file.type, file.size, bitmap.width, bitmap.height)) return file
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height)
    const canvas = makeCanvas(width, height)
    const context = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
    if (!context) return file
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)
    let out = await encode(canvas, 'image/webp')
    // Safari before 17 silently writes PNG when asked for WebP.
    if (!out || out.type !== 'image/webp') {
      // JPEG has no transparency: put a white backdrop under any see-through pixels.
      context.globalCompositeOperation = 'destination-over'
      context.fillStyle = '#fff'
      context.fillRect(0, 0, width, height)
      out = await encode(canvas, 'image/jpeg')
    }
    return keepSmaller(file, out)
  } catch {
    return file
  }
}
