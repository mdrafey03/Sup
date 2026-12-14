import { useEffect, useState } from 'react'
import { storage } from '@/store/hub'
import { newId } from './factory'
import { renameFor, resizePhoto } from './photo-resize'
import type { PhotoRef } from './types'

const MAX_PHOTO_BYTES = 25 * 1024 * 1024

export class PhotoError extends Error {}

/**
 * Scaled to at most 2000 px on the long side before it is stored (see photo-resize),
 * so it saves, syncs and opens on the other devices quickly. Photos saved before this
 * keep their full-size originals; nothing already stored is changed.
 */
export async function savePhoto(file: File): Promise<PhotoRef> {
  if (!file.type.startsWith('image/')) throw new PhotoError('Please choose an image file.')
  if (file.size > MAX_PHOTO_BYTES) throw new PhotoError('Please choose an image under 25 MB.')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new PhotoError(
      'This browser cannot display that image format. Please use a JPG, PNG or WEBP.',
    )
  }
  let blob: Blob
  try {
    blob = await resizePhoto(file, bitmap)
  } finally {
    bitmap.close()
  }
  const type = blob.type || file.type
  const name = blob === file ? file.name : renameFor(file.name, type)
  const ref: PhotoRef = { id: newId(), name, type, size: blob.size }
  await storage.putPhoto(ref.id, blob)
  return ref
}
export const deletePhoto = (ref: PhotoRef | undefined) =>
  ref ? storage.deletePhoto(ref.id) : Promise.resolve()

export function usePhotoUrl(id: string | undefined) {
  const [loaded, setLoaded] = useState<{ id: string; url: string } | null>(null)

  useEffect(() => {
    if (!id) return
    let objectUrl: string | null = null
    let cancelled = false
    void storage.getPhoto(id).then((blob) => {
      if (cancelled || !blob) return
      objectUrl = URL.createObjectURL(blob)
      setLoaded({ id, url: objectUrl })
    })
    return () => {
      cancelled = true
      if (!objectUrl) return
      URL.revokeObjectURL(objectUrl)
      // Forget it too, or returning to this photo would briefly show the dead URL.
      const revoked = objectUrl
      setLoaded((current) => (current?.url === revoked ? null : current))
    }
  }, [id])

  return id && loaded?.id === id ? loaded.url : null
}
